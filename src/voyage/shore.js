import {rigid} from './batches.js'
import * as T from 'three'
import {pi,tau,V,group,wood,cocoa,walnut,honey,ash,cream,chalk,gold,navy,red,teal} from '../rooms/kit.js'

const {sin,cos,hypot}=Math
const axisX=8.46,axisZ=6.67
export function shape(a,i,edge){
  const profile=1+.047*sin(5*a+i)+.028*cos(9*a-i)+.023*cos(3*a)
  // Keep the boat channel clear and the pier connected even on deep coves.
  if(!edge)return profile
  return 1+(profile-1+edge.x+edge.y*cos(edge.z*a+edge.w))*Math.min(1,2.45*(1-cos(a)))
}
const boundary=(x,z,i)=>hypot(x/axisX,z/axisZ)-shape(Math.atan2(x/axisX,z/axisZ),i)

// Both the solid shoreline and animated shallows use the same radial profile.
export function ocean(k,phase,memories,style){
  const colors=style?.sea??(memories
    ?k.night?[0x6590c9,0x364993,0x191d51,0xb2f6ff]:[0xb0f4ed,0x73c4e7,0x7185cc,0xfffbef]
    :k.night
    ?[0x328a9a,0x24628b,0x102e58,0xa3dded]
    :[0x86efd4,0x3bcbcb,0x249ccb,0xffffe8])
  const uniforms={time:{value:0},phase:{value:phase},edge:{value:style?.edge||new T.Vector4(0,0,0,0)}}
  colors.forEach((c,i)=>uniforms[['wet','reef','ocean','white'][i]]={value:new T.Color(c)})
  const water=new T.Mesh(new T.PlaneGeometry(180,180),new T.ShaderMaterial({
    uniforms,
    vertexShader:`
      varying vec2 ground;
      void main(){
        ground=vec2(position.x,-position.y);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 ground;
      uniform vec3 wet,reef,ocean,white;
      uniform vec4 edge;
      uniform float phase,time;
      float hash(vec2 n){
        vec3 h=fract(vec3(n.xyx)*vec3(.1031,.1030,.0973));
        h+=dot(h,h.yzx+33.33);
        return fract((h.x+h.y)*h.z);
      }
      void main(){
        vec2 q=ground/vec2(8.46,6.67);
        float a=atan(q.x,q.y);
        float s=length(q)-1.-.047*sin(5.*a+phase)-.028*cos(9.*a-phase)-.023*cos(3.*a);
        if(edge.z>0.){
          s-=edge.x+edge.y*cos(edge.z*a+edge.w);
          s=mix(length(q)-1.,s,min(1.,2.45*(1.-cos(a))));
        }
        float wave=.008*sin(a*17.+time)+.009*cos(8.*a-time*.8);
        float tide=s+wave+.005*sin(a*39.-time*.5);
        vec3 sea=mix(wet,reef,smoothstep(.17,.56,tide));
        sea=mix(sea,ocean,smoothstep(.47,1.18,s+.031*cos(a*12.+time*.4)));
        float line=abs(fract(tide*8.-time*.197)-.5);
        float broken=smoothstep(-.53,.58,sin(9.*a-time*.56)+sin(21.*a+time*.8));
        float foam=1.-smoothstep(.158,.186,tide);
        foam+=.64*broken*(1.-smoothstep(.01,.089,line))*(1.-smoothstep(.213,.529,tide));
        vec2 uv=vec2(ground.x+.136*time+.12*ground.y,ground.y)*vec2(.78,2.41);
        uv.x+=floor(uv.y)*.3456;
        float n=hash(floor(uv));
        vec2 d=abs(fract(uv)-vec2(.3+.4*hash(floor(uv)+11.),.216+.52*n));
        float glint=.5+.5*sin(time*1.21+n*50.);
        float sparks=(1.-smoothstep(.025,.079,d.y+(.11+n*.19)*d.x))*(1.-smoothstep(.077,.31,d.x));
        foam+=glint*step(.605,n)*sparks;
        gl_FragColor=vec4(mix(sea,white,clamp(foam,0.,1.)),1.);
        #include <colorspace_fragment>
      }`
  }))
  water.rotation.x=-pi/2
  water.position.y=-.537
  water.name='海湾与礁滩'
  k.scene.add(water)
  k.animate(water,t=>{uniforms.time.value=t})
}
function layer(k,phase,r,top,color,depth,bevel){
  const pts=[]
  for(let j=0;j<160;j++){
    const a=tau*j/160,radius=shape(a,phase)+r
    pts.push(new T.Vector2(axisX*radius*sin(a),-axisZ*radius*cos(a)))
  }
  const geom=new T.ExtrudeGeometry(new T.Shape(pts),{
    depth,steps:1,bevelEnabled:true,bevelSize:bevel,bevelThickness:bevel,bevelSegments:3
  })
  const m=k.mesh(k.scene,color,geom,0,top-depth-bevel,0)
  m.rotation.x=-pi/2
}
function beach(k,phase){
  const tones=[0x899d97,0xaaa894,0xd1bb96,0x769996]
  for(let j=0;j<108;j++){
    const a=j*tau/108,radial=shape(a,phase)+.058+k.rand()*.066
    const x=axisX*sin(a)*radial,z=axisZ*cos(a)*radial
    if(Math.abs(x)<1.5&&z>5)continue
    const big=j%7===2||j%7===3
    if(big){
      const c=tones[j%4],size=.172+.285*k.rand()
      k.oval(k.scene,c,x,-.283,z,size,size*.872,size*.914,7).rotation.y=a
      k.shade(k.scene,x,-.311,z,size*3.4,size*2.95,.268)
    }else{
      const shell=k.oval(k.scene,j%5?chalk:0xf9875b,x,-.307,z,.094,.054,.066,9)
      shell.rotation.y=a*.745
    }
  }
}
function pin(k,p,x,z){
  k.tube(p,cocoa,x,.096,z,.147,1.23,.156,12)
  k.tube(p,honey,x,.717,z,.143,.056)
  k.ring(p,cream,x,.465,z,.145,.029,true)
  k.ring(p,cream,x,.522,z,.145,.024,true)
}
export function wharf(k){
  const p=group(k.scene,0,0,0)
  p.name='候船栈桥'
  for(let j=0;j<11;j++){
    const z=6.061+j*.367
    k.box(p,[0xbb793f,0xd7924e,0xc18046][j%3],0,.047,z,2.06,.207,.348,.034)
    for(const d of [-1,1])k.tube(p,walnut,.779*d,.153,z,.031,.015,.031,8)
  }
  for(const s of [-1,1]){
    k.box(p,walnut,s*.926,-.137,7.889,.181,.219,4.164)
    for(const z of [6.234,8.013,9.816])pin(k,p,s*1.02,z)
    k.bend(p,cream,.039,[s*1.02,.513,6.234],[s*1.02,.328,7.122],[s*1.02,.513,8.013])
    if(s===-1)k.bend(p,cream,.039,[s*1.02,.513,8.013],[s*1.02,.318,8.909],[s*1.02,.513,9.816])
  }
  const lifebuoy=group(p,-.647,.348,9.085)
  lifebuoy.rotation.x=-1.114
  k.ring(lifebuoy,red,0,0,0,.303,.087)
  for(let i=0;i<4;i++){
    const a=i*pi/2
    k.oval(lifebuoy,chalk,.306*sin(a),.306*cos(a),0,.112,.091,.091).rotation.z=-a
  }
}
function paths(k,plots,phase,memories){
  const center=V(0,0,1.31)
  const dirt=memories?0xf1d8bb:phase?0xe8b575:0xffd581
  const p=group(k.scene)
  for(const [j,q] of [...plots,[0,6.323]].entries()){
    const u=V(q[0],0,q[1]),line=u.clone().sub(center)
    const mid=center.clone().lerp(u,.5)
    const path=group(p,mid.x,.009+j*.002,mid.z,Math.atan2(line.x,line.z))
    const span=line.length()
    k.box(path,dirt,0,0,0,1.363,.013,span,0)
    for(let i=0;i<span*2;i++){
      const z=-span/2+i*.489
      for(const sign of [-1,1]){
        const x=sign*(.43+.071*k.rand())
        k.oval(path,dirt,x,.001,z,.228+.089*k.rand(),.014,.36,9)
      }
      k.oval(path,memories?0xffecd6:j%2?0xf8c879:0xffdfa2,(k.rand()-.5)*.515,.012,z,.251,.013,.116,9)
    }
  }
  const hub=group(p,0,.024,1.31)
  k.tube(hub,dirt,0,0,0,1.92,.035,1.92,56)
  k.ring(hub,memories?0xb07750:0xe2a655,0,.016,0,1.536,.039,true,56)
  if(memories)k.tube(hub,0x62639b,0,.016,0,1.451,.009,1.451,56)
  k.ring(hub,cream,0,.016,0,1.407,.02,true,56)
  for(let i=0;i<8;i++){
    const d=group(hub,0,.022,0,i*pi/4)
    const h=i%2?.735:1.173
    const s=new T.Shape();s.moveTo(-.149,0);s.lineTo(0,h);s.lineTo(.149,0);s.closePath()
    k.mesh(d,i%2?cream:memories?gold:0xd69448,new T.ShapeGeometry(s),0,.001,0).rotation.x=-pi/2
    if(memories)k.oval(d,cream,0,.009,-1.275,.05,.02,.05,8)
  }
  k.tube(hub,cream,0,.034,0,.248,.029)
  k.tube(hub,0xc78044,0,.05,0,.171,.021)
  return center
}

export function shore(k,phase,plots,memories=false){
  ocean(k,phase,memories)
  layer(k,phase,.138,-.317,0xffda92,.28,.149)
  layer(k,phase,-.006,-.074,0xb87643,.242,.081)
  layer(k,phase,-.012,0,memories?0x85cba7:phase?0xb3d562:0x8bd35d,.153,.104)
  beach(k,phase);wharf(k)
  const center=paths(k,plots,phase,memories)
  return {
    center,
    tidal:(x,z)=>boundary(x,z,phase),
    inside:({x,z})=>boundary(x,z,phase)<-.028||(Math.abs(x)<.834&&z>=5.71&&z<9.654),
    height:({x,z})=>Math.abs(x)<1.188&&z>=5.924?.151:.053
  }
}

// The pennant's wind displacement vanishes on the sewn mast edge.
export function flag(k,p,x,y,z,color=red,size=1,side=1){
  const g=group(p,x,y,z)
  g.scale.setScalar(size)
  k.tube(g,cocoa,0,.695,0,.038,1.39,.043,12)
  k.oval(g,gold,0,1.431,0,.08)
  const n=16,points=[],indices=[]
  for(let j=0;j<=n;j++){
    const f=j/n
    points.push(side*(.018+f*.968),1.31-.418*(1-f)-.216*f,0,side*(.018+f*.968),1.31-.216*f,0)
    if(j>0){const a=j*2;indices.push(a-2,a-1,a,a,a-1,a+1)}
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(points,3));geo.setIndex(indices)
  const cloth=k.mesh(g,new T.MeshStandardMaterial({color,side:T.DoubleSide}),geo,0,0,0)
  k.animate(cloth,t=>{
    const attr=geo.attributes.position
    for(let j=0;j<=n;j++)for(const row of [0,1]){
      const f=j/n,i=j*2+row
      attr.setZ(i,.179*Math.sin(7*f-4*t+x)*f)
      attr.setY(i,points[i*3+1]+.059*f*Math.sin(5*f-3*t))
    }
    attr.needsUpdate=true;geo.computeVertexNormals()
  })
  return g
}

function sail(k,p,d,h,w,c){
  const pts=[],idx=[]
  for(let i=0;i<=10;i++){
    const f=i/10,z=.172*sin(f*pi)
    pts.push(d*(.071+w*f),.827+f*.084,z,d*(.071+w*f),.938+(1-f)*h,0)
    if(i){const j=i*2;idx.push(j-2,j-1,j,j-1,j+1,j)}
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(pts,3))
  g.setIndex(idx);g.computeVertexNormals()
  const m=k.mesh(p,new T.MeshStandardMaterial({side:T.DoubleSide,color:c}),g,0,0,0)
  k.animate(m,t=>m.scale.z=1+.131*Math.cos(t*2.83))
}
export function dinghy(k){
  const g=group(k.scene)
  g.name='风铃号'
  k.oval(g,red,0,0,0,1.665,.55,.716,22)
  k.oval(g,chalk,0,.141,0,1.712,.476,.732,22)
  k.oval(g,wood,0,.25,0,1.599,.382,.677,22)
  k.oval(g,0xae7040,0,.3,0,1.414,.341,.538,22)
  k.tube(g,cocoa,.073,1.717,0,.051,2.782)
  k.rod(g,cream,[-1.454,.396,0],[.073,2.747,0],.015)
  k.rod(g,cream,[1.49,.399,0],[.073,2.856,0],.016)
  for(let j=-1;j<=1;j++)for(const d of [-1,1]){
    const z=d*(.74-.064*j*j)
    k.tube(g,navy,j*.673,.151,z,.095,.053).rotation.x=pi/2
    k.tube(g,gold,j*.673,.151,z+d*.012,.079,.061).rotation.x=pi/2
    k.tube(g,teal,j*.673,.151,z+d*.026,.042,.061).rotation.x=pi/2
  }
  const cloth=group(g,.073,0,0)
  sail(k,cloth,1,1.999,1.133,cream);sail(k,cloth,-1,1.518,.935,k.theme.pop)
  flag(k,g,.076,2.379,0,red,.627,-1)
  rigid(g)
  g.userData.moves=true
  return g
}
