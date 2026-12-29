import * as T from 'three'
import {V,group,tau,cream,chalk} from '../rooms/kit.js'
import {ocean,wharf} from './shore.js'
import {survey as layout,shorePoint,tidal as tide} from '../../Qworld/terrain.js'
export {stream,validIsland} from '../../Qworld/terrain.js'

const {sin,cos}=Math

// Only the water shader needs a Three vector. Everything else uses the same
// serializable survey as the small map and the independent package.
export function survey(island){
  const plan=layout(island),{x,y,z,w}=plan.edge
  plan.edge=new T.Vector4(x,y,z,w)
  return plan
}

// A continuous cross-section from grass to beach to submerged rock. The
// walking polygon and surf shader both use this same angular profile.
function terraces(k,plan){
  const {phase,land}=plan
  const [grass,cliff,sand]=land
  const layers=[
    [-.74,0,grass,1.06],[-.34,0,grass,1.025],[-.12,0,grass,.98],[-.052,0,grass,.96],
    [-.024,-.018,grass,.9],[-.004,-.077,grass,.83],[.002,-.13,cliff,1],
    [.005,-.225,cliff,.71],[.021,-.239,sand,.76],[.069,-.27,sand,1],
    [.114,-.303,sand,1],[.14,-.365,sand,.935],[.155,-.522,sand,.88],[.16,-.68,sand,.7]
  ]
  const n=160,pos=[0,0,0],rgb=[],idx=[]
  new T.Color(grass).multiplyScalar(1.03).toArray(rgb,0)
  for(const [row,[r,y,c,light]] of layers.entries()){
    for(let i=0;i<n;i++){
      const a=i*tau/n
      const shelf=row>8?(sin(7*a+phase)+.56*cos(13*a))*.013:0
      const point=shorePoint(plan,a,r+shelf)
      pos.push(point.x,y,point.z)
      const t=.042*sin(9*a+phase)+.026*sin(19*a+phase)+.023*cos(3*a+row*.75)
      new T.Color(c).multiplyScalar(light+t).toArray(rgb,rgb.length)
      const u=1+row*n+i,v=1+row*n+(i+1)%n
      if(!row)idx.push(0,u,v)
      else idx.push(u-n,u,v-n,v-n,u,v)
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
  geo.setIndex(idx);geo.computeVertexNormals()
  const bank=k.mesh(k.scene,new T.MeshStandardMaterial({vertexColors:true,roughness:.92}),geo,0,0,0)
  bank.name='环岛浅滩'
  bank.userData.moves=true // Preserve the custom vertex palette during kit.bake.
}

function pathways(k,plan,center){
  const {land:[,,,trail,accent],paths,biome}=plan
  const p=group(k.scene)
  for(const [j,{points,gravel}] of paths.entries()){
    const pos=[],idx=[]
    for(const [i,{left,right,stone}] of points.entries()){
      for(const v of [left,right])pos.push(v.x,.009+j*.001,v.z)
      if(i){
        const a=i*2
        idx.push(a-2,a,a-1,a-1,a,a+1)
      }
      if(stone)k.oval(p,gravel,stone.x,.014,stone.z,stone.rx,.013,stone.rz,7).rotation.y=stone.yaw
    }
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
    g.setIndex(idx);g.computeVertexNormals()
    k.mesh(p,trail,g,0,0,0)
  }
  const hub=group(p,center.x,.02,center.z)
  k.tube(hub,trail,0,0,0,1.53,.012,1.53,48)
  k.tube(hub,accent,0,.009,0,1.133,.006,1.133,48)
  k.ring(hub,cream,0,.011,0,1.031,.017,true,48)
  const count=biome==='snow'?6:biome==='night'?5:8
  for(let j=0;j<count;j++){
    const part=group(hub,0,0,0,j*tau/count)
    k.oval(part,j%2?cream:chalk,0,.016,.535,.119,.009,.338,10)
    k.oval(part,cream,0,.014,1.293,.05,.009,.054,6)
  }
  k.oval(hub,0xffc552,0,.018,0,.205,.016,.205)
}

export function terrain(k,plan){
  const {phase,edge,biome}=plan,center=V(plan.center.x,0,plan.center.z)
  const sea=k.night&&biome!=='night'?[0x54a6ba,0x245883,0x142b56,0x9cdfec]:plan.sea
  ocean(k,phase,false,{sea,edge})
  terraces(k,plan);wharf(k);pathways(k,plan,center)
  const tidal=(x,z)=>tide(plan,x,z)
  return {
    center,tidal,
    inside:({x,z})=>tidal(x,z)<-.051||(Math.abs(x)<.82&&z>5.57&&z<9.632),
    height:({x,z})=>Math.abs(x)<1.14&&z>5.908?.151:.048
  }
}
