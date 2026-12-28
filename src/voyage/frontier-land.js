import * as T from 'three'
import {V,group,pi,tau,cream,chalk} from '../rooms/kit.js'
import {ocean,shape,wharf} from './shore.js'

const {sin,cos,atan2,hypot}=Math
// Ground, bluff, sand, trail, mosaic. Each bay has its own colour of shallows.
const palettes={
  coast:{
    edge:[4,.066],land:[0xa6da6a,0xd48c51,0xffde98,0xffdb90,0x1a9d8f],
    sea:[0x94f1d1,0x33cfc7,0x248bd1,0xfffee4]
  },
  forest:{
    edge:[3,.088],land:[0x78bb56,0x87664b,0xe5c787,0xe8b775,0x36734e],
    sea:[0x89dec1,0x38b79f,0x147b8f,0xe7ffeb]
  },
  blossom:{
    edge:[5,.097],land:[0xaddc8c,0xbb7856,0xffd6ad,0xffd6ae,0xd57473],
    sea:[0xffdfd3,0x85d7dd,0x838ad7,0xfff5f2]
  },
  autumn:{
    edge:[7,.063],land:[0xdcc15d,0xad5b38,0xffca83,0xf0a969,0xb24b27],
    sea:[0xa6ead4,0x58bec3,0x407ea9,0xfff1d0]
  },
  snow:{
    edge:[6,.091],land:[0xd4e6f7,0x7ca4c0,0xb1e2ee,0xa3c9d8,0x568caf],
    sea:[0xd6fbff,0x76c7e7,0x4575b9,0xffffff]
  },
  night:{
    edge:[5,.101],land:[0x6986a8,0x513d78,0x90a8dc,0x8883bc,0x54489b],
    sea:[0x7284c4,0x303d82,0x18154b,0x86efff]
  }
}
const slots=['left','center','right']
const venues=['cottage','library','cafe','studio','workshop','lighthouse','garden','stage','observatory']
export function validIsland(island){
  return island&&Number.isSafeInteger(island.seed)&&Object.hasOwn(palettes,island.biome)&&
    Array.isArray(island.plots)&&island.plots.length<=3&&island.plots.every((p,i)=>
      p&&slots.includes(p.slot)&&venues.includes(p.kind)&&typeof p.name==='string'&&p.name.trim()&&
      island.plots.findIndex(q=>q?.slot===p.slot)===i)
}

// Separate random streams keep the shoreline, paths and trees in place when a
// plot changes. Daylight and reduced motion never feed back into geography.
export function stream(seed){
  let n=(seed|0)^Math.trunc(seed/4294967296)
  return ()=>{
    n=(n+0x9e3779b9)|0
    let x=Math.imul(n^(n>>>16),0x21f0aaad)
    x=Math.imul(x^(x>>>15),0x735a2d97)
    return ((x^(x>>>15))>>>0)/4294967296
  }
}

export function survey(island){
  const {seed,biome,plots}=island,r=stream(seed)
  const {land,sea,edge:[lobes,depth]}=palettes[biome]
  const phase=tau*r(),edge=new T.Vector4(.052,depth,lobes,tau*r())
  const lots=slots.map((slot,i)=>{
    const d=i-1,x=d*4.27+(r()-.5)*.57,z=(d?.57:-2.885)+(r()-.5)*.61
    const yaw=-d*.375+(r()-.5)*.088
    return {slot,x,z,yaw}
  })
  const layout=plots.map(plot=>({...lots[slots.indexOf(plot.slot)],plot,id:'plot:'+plot.slot}))
  const vacant=lots.filter(l=>!plots.some(p=>p.slot===l.slot))
  return {seed,biome,phase,edge,land,sea,lots,layout,vacant}
}

// A continuous cross-section from grass to beach to submerged rock. The
// walking polygon and surf shader both use this same angular profile.
function terraces(k,{phase,edge,land}){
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
      const radius=shape(a,phase,edge)+r+shelf
      pos.push(8.46*radius*sin(a),y,6.67*radius*cos(a))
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
  const {land:[,,,trail,accent],lots,seed,biome}=plan,r=stream(seed+17)
  const pieces=[...lots,{x:0,z:6.22}]
  const p=group(k.scene)
  for(const [j,{x,z}] of pieces.entries()){
    const line=V(x,0,z).sub(center),side=V(line.z,0,-line.x).normalize()
    const bend=j===3?0:(r()-.5)*.78
    const gravel=r()>.5?cream:0xffe3b3
    const pos=[],idx=[]
    for(let i=0;i<=20;i++){
      const t=i*.05
      const mid=center.clone().addScaledVector(line,t).addScaledVector(side,bend*sin(t*pi))
      for(const sign of [-1,1]){
        const a=.557+r()*.089+.033*cos(t*13+j)
        const v=mid.clone().addScaledVector(side,sign*a)
        pos.push(v.x,.009+j*.001,v.z)
      }
      if(i){
        const a=i*2
        idx.push(a-2,a,a-1,a-1,a,a+1)
      }
      if(i>6&&i%2===0){
        const v=mid.addScaledVector(side,(i%4===0?1:-1)*(.136+r()*.129))
        k.oval(p,gravel,v.x,.014,v.z,.128+r()*.079,.013,.082+r()*.058,7).rotation.y=atan2(line.x,line.z)+r()*.24
      }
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
  const {phase,edge,biome}=plan,center=V(0,0,1.31)
  const sea=k.night&&biome!=='night'?[0x54a6ba,0x245883,0x142b56,0x9cdfec]:plan.sea
  ocean(k,phase,false,{sea,edge})
  terraces(k,plan);wharf(k);pathways(k,plan,center)
  const tidal=(x,z)=>hypot(x/8.46,z/6.67)-shape(atan2(x/8.46,z/6.67),phase,edge)
  return {
    center,tidal,
    inside:({x,z})=>tidal(x,z)<-.051||(Math.abs(x)<.82&&z>5.57&&z<9.632),
    height:({x,z})=>Math.abs(x)<1.14&&z>5.908?.151:.048
  }
}
