import * as T from 'three'
import {group,tau,cream,chalk,gold,honey,navy,walnut,ink} from '../rooms/kit.js'
import {rigid} from './batches.js'
import {shape} from '../../Qworld/terrain.js'
import {stream,survey,terrain} from './frontier-land.js'
import {greenery} from './frontier-flora.js'
import {clearings} from './frontier-clearings.js'
import {frontierDetails} from './frontier-details.js'
import {mountVenues} from './venues.js'

const {sin,cos}=Math

function strand(k,plan){
  const {seed,phase,edge,biome}=plan,r=stream(seed+25)
  const ice=biome==='snow'
  for(let j=0;j<107;j++){
    const a=(j+r()*.345)*tau/107,d=shape(a,phase,edge)+.06+r()*.041
    const x=8.46*d*sin(a),z=6.67*d*cos(a)
    if(z>4&&Math.abs(x)<1.63)continue
    const boulder=j%8<=1,s=boulder?.176+r()*.183:.059+r()*.042
    const tint=ice?j%2?0x91c7de:chalk:boulder?j%2?0xa59e83:0xb2aaa3:j%5?cream:0xf88b5b
    k.oval(k.scene,tint,x,-.296,z,s,s*(boulder?.91:.5),s*.811,7).rotation.y=a
    if(boulder)k.shade(k.scene,x,-.241,z,s*3.3,s*2.746,.275)
  }
  // Distant reefs frame wide views while leaving the boat passage open.
  for(let j=0;j<8;j++){
    const a=tau*(j+.18+r()*.38)/8,d=1.58+r()*.26
    if(cos(a)>.52&&sin(a)>-.57)continue
    const p=group(k.scene,d*8.46*sin(a),-.473,d*6.67*cos(a),a)
    const c=ice?0x84c8e4:biome==='night'?0x585181:0x687d83
    k.oval(p,k.mat(k.night?0x699cd0:0x97ece7,false),0,-.063,0,1.309,.028,.633,12)
    for(let i=-1;i<=1;i++){
      const s=i===0?.524+r()*.407:.297+r()*.235
      k.oval(p,c,i*.643,0,i*.133,s,.836*s,s*.547,7)
      if(ice)k.oval(p,chalk,i*.643,.622*s,i*.133,s*.702,.21*s,s*.436,7)
    }
  }
}

function family(k){
  const raft=group(k.scene)
  raft.name='湾里的小鸭'
  const waterline=k.mat(k.night?0xbdf3ff:chalk,false)
  for(let i=0;i<3;i++){
    const p=group(raft,-i*.916,0,i%2?.276:0,.187)
    const c=i?gold:chalk
    p.scale.setScalar(i?.574:1)
    k.oval(p,c,0,.089,0,.42,.259,.312,11)
    k.oval(p,c,.241,.339,0,.217,.231,.207,10)
    k.oval(p,i?0xff8d38:honey,.457,.29,0,.136,.061,.116,8)
    for(let d of [-1,1]){
      k.oval(p,ink,.316,.385,d*.171,.039,.051,.038,8)
      k.oval(p,i?0xffe377:cream,-.097,.161,d*.251,.218,.112,.094,8)
    }
    const ripple=group(p,0,.017,0)
    ripple.scale.x=1.379
    k.ring(ripple,waterline,0,0,0,.417,.017,true,21)
  }
  rigid(raft)
  k.animate(raft,t=>{
    raft.position.set(-3.846+.676*sin(t*.307),-.521+.012*cos(t*1.72),8.684+.288*sin(t*.53))
    raft.rotation.y=-.061+.136*sin(t*.72)
    raft.rotation.z=.032*sin(t*1.809)
  })
}

function dockLights(k,plan,obstacles){
  for(const d of [-1,1]){
    const p=group(k.scene,1.398*d,0,4.923)
    k.shade(p,-.051,.018,0,.949,.773,.341)
    k.tube(p,walnut,0,.66,0,.064,1.31,.102,8)
    k.tube(p,navy,0,.182,0,.112,.365,.157,8)
    k.tube(p,navy,0,1.162,0,.226,.097,.105,8)
    k.oval(p,k.mat(k.night?0xffcf76:cream,false),0,1.435,0,.231,.285,.231,10)
    k.tube(p,plan.land[4],0,1.768,0,.072,.257,.322,8)
    k.oval(p,gold,0,1.947,0,.081,.091,.081,8)
    if(k.night)k.lamp(p,0,1.422,.147,1.616,3.374,1.43)
    obstacles.push([p.position.x,p.position.z,.369])
  }
}

// All snowflakes or petals share one draw call. Derive position from time,
// not frame count, so reduced motion produces a completely still image.
function drift(k,plan){
  const {biome,seed}=plan
  const snow=biome==='snow',fireflies=k.night&&!snow
  if(!snow&&!fireflies&&biome!=='blossom'&&biome!=='autumn')return
  const r=stream(seed+153),n=snow?103:39
  const samples=Array.from({length:n},()=>[r()*20-10,r()*17-8.5,r()*7,.034+r()*.046])
  const array=new Float32Array(n*12),idx=[]
  for(let i=0;i<n*4;i+=4)idx.push(i,i+1,i+2,i,i+2,i+3)
  const g=new T.BufferGeometry(),attr=new T.BufferAttribute(array,3)
  g.setAttribute('position',attr);g.setIndex(idx)
  const color=snow?chalk:fireflies?0xffde84:biome==='blossom'?0xffbed0:0xf47a31
  const field=k.mesh(k.scene,new T.MeshBasicMaterial({color,side:T.DoubleSide}),g,0,0,0)
  field.frustumCulled=false
  k.animate(field,t=>{
    for(let i=0;i<n;i++){
      const [a,b,c,radius]=samples[i]
      const x=a+.718*sin(c+t*.637),z=b+.372*cos(t*.705+i)
      const h=7-(c+t*(snow?.667:.713))%7
      const y=fireflies?1.01+.677*sin(.839*t+i):h
      const s=radius*(fireflies?.717+.272*cos(t*1.728+i):Math.min(1,h,7-h))
      const u=s*(snow||fireflies?.742:1.327),v=s*.816,w=u*sin(i+t*.432)
      attr.setXYZ(4*i,x-u,y+w,z)
      attr.setXYZ(4*i+1,x,y+v,z-v*.73)
      attr.setXYZ(4*i+2,x+u,y-w,z)
      attr.setXYZ(4*i+3,x,y-v,z+v*.73)
    }
    attr.needsUpdate=true
  })
}

export function frontier(k,obstacles){
  k.island=k.opts.island
  const plan=survey(k.island)
  for(const lamp of k.scene.children){
    if(!k.night&&plan.biome==='snow'){
      if(lamp.isHemisphereLight){lamp.color.set(0xb9dcff);lamp.groundColor.set(0xb9c2ed)}
      if(lamp.isDirectionalLight){lamp.color.set(0xfffaff);lamp.intensity*=.894}
    }
    if(k.night){
      if(lamp.isHemisphereLight)lamp.intensity*=1.184
      if(lamp.isPointLight){lamp.intensity=11.065;lamp.distance=11.53}
    }
  }
  const coast=terrain(k,plan)
  strand(k,plan)
  greenery(k,plan,coast,obstacles)
  clearings(k,plan,obstacles)
  dockLights(k,plan,obstacles)
  for(const {x,z,spec} of plan.layout){
    k.shade(k.scene,x-.48,.023,z-.228,5.61,4.632,.38,0x382237)
    obstacles.push([x,z,spec.radius])
  }
  family(k)
  drift(k,plan)
  frontierDetails(k,plan,coast)
  const {layout}=plan
  const places=layout.map(({id,plot})=>({id,title:plot.name}))
  return {coast,layout,places,mount:()=>mountVenues(k,layout,places)}
}
