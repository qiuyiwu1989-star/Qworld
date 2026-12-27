import * as T from 'three'
import {stream,streamY} from './terrain.js'
import {V,rod,ball,post,disk,group,pebble,instances,brass,wood,ink,ivory,pi,sin,cos} from './model.js'

const vert=`
varying vec2 p;
varying vec2 vUV;
void main(){
  vec4 pos=modelMatrix*vec4(position,1.);
  p=pos.xz; vUV=uv;
  gl_Position = projectionMatrix * viewMatrix * pos;
}`
const frag=`
varying vec2 p;
varying vec2 vUV;
uniform vec3 cove;
uniform vec3 middle;
uniform vec3 deep;
uniform vec3 foam;
uniform float time;
uniform float activity;
float speck(vec2 x){return fract(52.982*fract(dot(x,vec2(.06711,.00584))));}
void main(){
  float t=time;
  vec3 water;
  float froth;
  #ifdef IS_STREAM
    float bank=1.-min(min(vUV.x,1.-vUV.x)*5.,min(vUV.y,1.-vUV.y)*2.);
    float ripple=sin(p.x*6.-t*1.1+p.y*4.)*.020;
    water=mix(middle,cove,smoothstep(.15,.99,bank+ripple));
    froth=smoothstep(.93,.975,bank+ripple);
  #else
    float a=atan(p.x,p.y);
    float s=length(p)-11.-.55*sin(5.*a)-.32*cos(9.*a);
    float terrace=(a+.443)/.211;
    s-=1.823*exp(-terrace*terrace);
    s-=.11*sin(12.*a)+.08*cos(17.*a);
    float curve=sin(10.*a+.7*t)*.083 + sin(22.*a-1.3*t)*.041;
    float tide=sin(s*3.6-t*1.2+curve+1.5*activity)*.068;
    float surf=s+curve+tide;
    float wave=abs(fract(.56*surf-.138*t)-.5);
    water=mix(cove,middle,smoothstep(1.18,3.9,surf));
    water=mix(water,deep,smoothstep(2.8,10.,surf));
    froth=1.-smoothstep(1.4,1.65,surf);
    froth+=.56*(1.-smoothstep(.017,.052,wave))*(1.-smoothstep(1.,3.66,surf));
  #endif

  // Little brushed strokes of light travel through a staggered grid.
  vec2 u=vec2(p.x+.19*p.y,p.y);
  vec2 f=u*vec2(.97,2.28);
  f.x+=floor(f.y)*.367+.10*sin(f.y*.91)+.091*t;
  float r=speck(floor(f));
  float g=.5+.5*sin(r*33.+t*.86);
  vec2 d=abs(fract(f)-vec2(.5,r*.64+.18));
  float line=1.-smoothstep(.015,.054,d.y+d.x*.033);
  float spark=(1.-smoothstep(.034,.23,d.x))*line*step(.616,r)*g;
  vec3 col=mix(water,foam,clamp(froth*.78+spark*.95,0.,1.));
  gl_FragColor=vec4(col,1.);
  #include <colorspace_fragment>
}`

function yacht(root){
  const boat=group(root,3,-.48,14.38,-.47)
  const raw=new T.Group(),hull=group(raw)
  ball(hull,0xb54938,0,0,0,1.64,.55,.71)
  ball(hull,ivory,0,.21,0,1.65,.42,.73)
  ball(hull,wood,0,.31,0,1.57,.38,.69)
  ball(hull,0x945541,0,.34,0,1.33,.36,.54)
  post(hull,0x804635,0,1.7,0,.051,2.67)
  post(hull,wood,0,1.68,.03,.044,2.68)
  post(hull,brass,0,3.04,0,.069,.115)
  rod(hull,wood,[.02,.805,0],[1.42,.805,0],.037)
  rod(hull,ivory,[-1.45,.41,0],[0,2.66,0],.012)
  rod(hull,ivory,[1.48,.46,0],[0,2.92,0],.012)
  for(let i=-1;i<=1;i++)for(let s of [-1,1]){
    disk(hull,ink,i*.68,.24,s*(.718-i*i*.063),.101,.044)
    disk(hull,brass,i*.68,.24,s*(.729-i*i*.063),.083,.048)
    disk(hull,0x446476,i*.68,.24,s*(.736-i*i*.063),.052,.05)
  }
  const set=instances(raw,boat,{cast:false,receive:false});set({})
  // The canvas bows out from the mast. Both tacks are visible when orbiting.
  function sail(s,h,w,c,y0){
    const idx=[],pos=[],n=8
    for(let i=0;i<=n;i++){
      const u=i/n,x=s*(.074+u*w),z=.16*sin(u*pi)
      pos.push(x,y0+u*.038,z,x,y0+(1-u)*h+.038,0)
      if(i){let j=i*2;idx.push(j-2,j-1,j,j-1,j+1,j)}
    }
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
    g.setIndex(idx);g.computeVertexNormals()
    const m=new T.Mesh(g,new T.MeshStandardMaterial({color:c,side:T.DoubleSide,roughness:.8}))
    boat.add(m)
  }
  sail(1,1.96,1.16,0xfff5d4,.85)
  sail(-1,1.46,.95,0xffad32,.86)
  sail(-1,.31,.58,0xd95a3e,2.64)
  return boat
}
function shoal(root,dir,colour,phase){
  const raw=new T.Group(),fish=group(root)
  ball(raw,colour,0,0,0,.205,.036,.096)
  pebble(raw,colour,-.21,0,.027,.09,.021,.054).rotation.y=.43
  pebble(raw,colour,-.21,0,-.027,.09,.021,.054).rotation.y=-.43
  ball(raw,0xfff4c0,.03,.007,0,.055,.04,.092)
  const set=instances(raw,fish,{cast:false,receive:false});set({})
  return t=>{
    const u=phase+t*.52
    const p=fish.position
    p.x=dir*(3.02+1.19*sin(u))
    p.z=streamY(p.x)+.43*cos(u)
    p.y=.029
    const nextX=dir*(3.02+1.19*sin(u+.03))
    fish.rotation.y=Math.atan2(p.z-streamY(nextX)-.43*cos(u+.03),nextX-p.x)+.07*sin(t*6)
  }
}
export function waters(root){
  const uniform={
    time:{value:0},activity:{value:1},
    cove:{value:new T.Color()},middle:{value:new T.Color()},deep:{value:new T.Color()},foam:{value:new T.Color()}
  }
  const sea=new T.Mesh(new T.PlaneGeometry(220,220),new T.ShaderMaterial({uniforms:uniform,vertexShader:vert,fragmentShader:frag}))
  sea.rotation.x=-Math.PI/2;sea.position.y=-.65;sea.name='潮汐'
  root.add(sea)
  const pond=stream(root)
  pond.material.dispose();pond.name='薄荷溪'
  pond.material=new T.ShaderMaterial({uniforms:uniform,defines:{IS_STREAM:1},vertexShader:vert,fragmentShader:frag})
  const boat=yacht(root)
  const swim=[shoal(root,1,0xf57939,1),shoal(root,-1,0xee6829,3)]
  function update(state){
    const muted=state.weather!=='clear'
    const col=state.night?[0x30799c,0x1c546d,0x142d52,0x86c4ca]
      :muted?[0x86d7c7,0x5ebabb,0x417fa4,0xe1faff]
      :[0x96f0d6,0x46cad1,0x2f9ed0,0xfffced]
    ;['cove','middle','deep','foam'].forEach((k,i)=>uniform[k].value.set(col[i]))
    uniform.activity.value=state.weather==='rain'?1.5:1
  }
  function tick(t){
    uniform.time.value=t
    boat.position.y=-.49+.051*sin(t*1.6)
    boat.rotation.z=.046*sin(t*1.26);boat.rotation.x=.072*sin(t*.97)
    swim.forEach(f=>f(t))
  }
  const hull=new T.Box3(V(-1.57,-.59,-.64),V(1.57,.65,.64))
  const sail=new T.Box3(V(-1.12,.61,-.14),V(1.15,2.218,.17))
  const mast=new T.Box3(V(-.47,.64,-.19),V(.347,3.09,.17))
  const inverse=new T.Matrix4(),ray=new T.Ray()
  function pickBoat(raycaster){
    boat.updateWorldMatrix(true,false)
    inverse.copy(boat.matrixWorld).invert()
    ray.copy(raycaster.ray).applyMatrix4(inverse)
    return ray.intersectsBox(hull)||ray.intersectsBox(sail)||ray.intersectsBox(mast)
  }
  const boatAnchor=V(3,2.582,14.38)
  return {update,tick,pickBoat,boatAnchor}
}
