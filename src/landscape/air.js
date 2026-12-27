import * as T from 'three'
import {sin,cos,seed,V} from './model.js'

function flakes(parent){
  const count=264,positions=new Float32Array(count*3),R=seed(344)
  for(let i=0;i<count;i++){
    positions[i*3]=R()*36-18;positions[i*3+1]=R()*9;positions[i*3+2]=R()*35-17
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.BufferAttribute(positions,3))
  let material=new T.ShaderMaterial({
    uniforms:{t:{value:0},speed:{value:1},rain:{value:0}},
    transparent:true,depthWrite:false,
    vertexShader:`
      uniform float t,speed,rain;
      varying float fade;
      void main(){
        vec3 p=position;
        p.y=mod(p.y-t*speed,9.);
        p.x+=sin(t*1.8+p.z)*.32*(1.-rain)-.2*p.y;
        p.z+=cos(t*.9+p.x)*.2;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
        gl_PointSize=mix(3.,11.,rain)+position.y*.28;
        fade=clamp(min(p.y,9.-p.y),0.,1.)*mix(.86,.48,rain);
      }`,
    fragmentShader:`
      varying float fade;
      uniform float rain;
      void main(){
        vec2 q=gl_PointCoord-.5;
        q.x+=rain*q.y*.25;
        q.x*=mix(1.,6.8,rain);
        float a=1.-smoothstep(.15,.5,length(q));
        gl_FragColor=vec4(.89,.97,1.,a*fade);
      }`})
  const drops=new T.Points(geo,material)
  drops.visible=false;drops.frustumCulled=false
  parent.add(drops)
  return drops
}
function glow(parent,centers){
  const lamps=centers.map(h=>[h.x,h.y,h.z])
  const pos=[]
  for(let [x,y,z] of lamps)pos.push(x,y,z)
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  const mat=new T.ShaderMaterial({
    depthWrite:false,blending:T.AdditiveBlending,transparent:true,
    vertexShader:`
      void main(){
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        gl_PointSize=clamp(1280.*projectionMatrix[1][1],40.,165.);
      }`,
    fragmentShader:`
      void main(){
        float a=max(0.,1.-2.*length(gl_PointCoord-.5));
        gl_FragColor=vec4(.96,.56,.2,.6*a*a*a);
      }`})
  const particles=new T.Points(geo,mat)
  parent.add(particles);return particles
}

function moths(root){
  const geometry=new T.SphereGeometry(1,7,4)
  const material=new T.MeshBasicMaterial({color:0xffffff})
  const wings=new T.InstancedMesh(geometry,material,16)
  const object=new T.Object3D(),centers=[[-2.19,5.1],[2.8,4.4],[-2.29,8.63],[-.1,-3],[4.68,1.1],[1.49,8.82],[-5.51,-.46],[5.69,-.18]]
  root.add(wings)
  wings.frustumCulled=false
  function update(state){
    for(let i=0;i<8;i++){
      let c=new T.Color(state.night?0xffdf42:[0xfffbdb,0xffac3b,0xffa799][i%3])
      wings.setColorAt(i*2,c);wings.setColorAt(i*2+1,c)
    }
    wings.instanceColor.needsUpdate=true
    wings.visible=state.weather!=='rain'&&state.weather!=='snow'&&state.season!=='winter'
  }
  function tick(t,night){
    if(!wings.visible)return
    centers.forEach(([u,v],i)=>{
      const k=t*.838+i*1.264
      let x=u+.678*sin(k),z=v+.41*cos(k),y=.457+.294*sin(k*.943)+.091*cos(k*2.47)
      let a=sin(t*14.51+i*.93)*.86
      for(let w=0;w<2;w++){
        let s=w?1:-1
        object.position.set(x+s*(night?.01:.065*cos(a)),y+.568,z)
        object.rotation.set(0,.16,k*.134+s*a)
        if(night)object.scale.setScalar(.046+.012*sin(k*4))
        else object.scale.set(.081,.022,.107)
        object.updateMatrix();wings.setMatrixAt(i*2+w,object.matrix)
      }
    })
    wings.instanceMatrix.needsUpdate=true
  }
  return {update,tick}
}
export function atmosphere(root,renderer,houses){
  const sun=new T.DirectionalLight(0xfff1d4,2.47)
  const hemi=new T.HemisphereLight(0xfffbe8,0xffeddf,1.78)
  sun.position.set(-8,14,7.62);root.add(sun,hemi)
  sun.shadow.camera.layers.set(2)
  sun.castShadow=true
  sun.shadow.mapSize.set(1536,1536);sun.shadow.normalBias=.031;sun.shadow.bias=-.00041
  sun.shadow.radius=2.28
  Object.assign(sun.shadow.camera,{left:-15,right:15,top:15,bottom:-15,near:.1,far:42})
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.autoUpdate=false;sun.shadow.needsUpdate=true
  if(renderer?.shadowMap){
    renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;renderer.shadowMap.needsUpdate=true
  }
  const centers=houses.map(h=>h.door.clone().add(V(0,1.401,.21)))
  centers.push(V(-1.43,1.59,4.92),V(1.43,1.59,4.92),V(-1.422,1.114,9.66),V(1.422,1.114,9.66))
  const lamps=glow(root,centers)
  const spots=[V(0,3.2,1.2),V(0,2.46,6.66),V(0,3.35,-3.47)]
  const lights=spots.map(pt=>{
    const l=new T.PointLight(0xffb153,0,6)
    l.position.copy(pt);root.add(l);return l
  })
  const drops=flakes(root),wings=moths(root),wind=new T.Vector2(0,.026)
  function update(state){
    const {night,weather}=state,wet=weather!=='clear'
    hemi.color.set(night?0x8db8ff:wet?0xe1f0ff:0xf4fffe)
    hemi.groundColor.set(night?0x6874ae:0xffe5ca)
    hemi.intensity=night?1.04:wet?2.1:1.73
    sun.color.set(night?0xacd3ff:wet?0xfffdfd:0xfff2ce)
    sun.intensity=night?.87:wet?.96:2.19
    lamps.visible=night
    lights.forEach((l,i)=>l.intensity=night?(i===0?14:8):0)
    wind.y=weather==='rain'?.064:.025
    const rain=weather==='rain'
    drops.visible=rain||weather==='snow'
    drops.material.uniforms.rain.value=rain?1:0
    drops.material.uniforms.speed.value=rain?5.29:1.07
    wings.update(state)
  }
  function tick(t,state){
    if(drops.visible)drops.material.uniforms.t.value=t
    wind.x=t*1.964
    wings.tick(t,state.night)
  }
  return {tick,update,wind,sun}
}
