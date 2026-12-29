// Deterministic geometry for a single projected shore. Distances use the same
// world units on the map, on foot and in the renderer. Y is vertical, +Z south.
import {localSlots} from './regions.js'
import {biomes,kinds,colors,stackable} from './schema.js'
const {sin,cos,atan2,hypot}=Math
const tau=Math.PI*2
// Values are local to the private registry. Never expose mutable global palettes.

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

// Preserve the original slot-based variation for legacy islands. Identified
// buildings carry their own deterministic detail seed across shores. This
// number only drives visual variation. Use venueId for object identity.
export function venueSeed(seed,plot){
  if(!plot.venueId)return (seed|0)^Math.trunc(seed/4294967296)^Math.imul(0x9e3779b1,plot.slot.charCodeAt(0))
  let n=0x811c9dc5
  for(let i=0;i<plot.venueId.length;i++)n=Math.imul(n^plot.venueId.charCodeAt(i),0x01000193)
  return n
}

// Base plaque height, pedestrian exclusion radius, Y of the first extra floor.
// Stacking never changes the footprint, the doorway or adjoining routes.
const dimensions={
  cottage:[3.59,1.848,1.7],library:[3.712,1.804,1.755],
  cafe:[3.587,1.717,1.456],studio:[3.74,1.816,1.6],
  workshop:[3.789,1.842],lighthouse:[4.811,1.691],observatory:[4.486,1.758],
  garden:[3.718,1.738],stage:[3.841,1.851]
}
const canStack=(kind,n)=>stackable.includes(kind)&&(n===2||n===3)
export function venueSpec(kind,levels=1){
  if(!kinds.includes(kind)||!Object.hasOwn(dimensions,kind))throw new RangeError('没有这种建筑')
  if(levels!==1&&!canStack(kind,levels))throw new RangeError('这种建筑不能按指定层数搭建')
  const [height,radius,sill]=dimensions[kind]
  const pitch=1.028,rise=(levels-1)*pitch
  const tiers=Array.from({length:levels-1},(_,i)=>({level:i+2,base:sill+i*pitch,height:pitch}))
  return {kind,levels,footing:kind==='garden'?1.527:1.475,radius,anchor:height+rise,rise,tiers}
}

// Only check what is needed to render a projected shore. Persistence verifies
// the full identity, host, actions and revision separately via checkIsland.
export function validIsland(island){
  if(!island||!Number.isSafeInteger(island.seed)||!biomes.includes(island.biome)||
    !Array.isArray(island.plots)||island.plots.length>localSlots.length)return false
  const seen=new Set(),ids=new Set()
  for(const p of island.plots){
    if(!p||!localSlots.includes(p.slot)||seen.has(p.slot)||!kinds.includes(p.kind)||
      typeof p.name!=='string'||!p.name.trim()||p.color!==undefined&&!colors.includes(p.color)||
      Object.hasOwn(p,'levels')&&!canStack(p.kind,p.levels))return false
    seen.add(p.slot)
    if(Object.hasOwn(p,'venueId')){
      if(typeof p.venueId!=='string'||!p.venueId.trim()||ids.has(p.venueId))return false
      ids.add(p.venueId)
    }
  }
  return true
}

// Keep the pier attached and the boat channel clear across the six shorelines.
export function shape(a,phase,edge){
  const profile=1+.047*sin(5*a+phase)+.028*cos(9*a-phase)+.023*cos(3*a)
  if(!edge)return profile
  return 1+(profile-1+edge.x+edge.y*cos(edge.z*a+edge.w))*Math.min(1,2.45*(1-cos(a)))
}
export function shorePoint({phase,edge},a,offset=0){
  const d=shape(a,phase,edge)+offset
  return {x:8.46*d*sin(a),z:6.67*d*cos(a)}
}
export function tidal({phase,edge},x,z){
  return hypot(x/8.46,z/6.67)-shape(atan2(x/8.46,z/6.67),phase,edge)
}

// Preserve the legacy road stream exactly, including its asymmetric edges and
// stone placements. The centreline alone is sufficient for a flat projection.
function pathways(seed,lots,center){
  const r=stream(seed+17)
  return [...lots,{slot:'dock',x:0,z:6.22}].map(({slot,x,z},j)=>{
    const dx=x-center.x,dz=z-center.z,n=hypot(dx,dz),sx=dz/n,sz=-dx/n
    const bend=slot==='dock'?0:(r()-.5)*.78,gravel=r()>.5?0xffebc5:0xffe3b3
    const points=[]
    for(let i=0;i<=20;i++){
      const t=i*.05,off=bend*sin(t*Math.PI)
      const px=center.x+dx*t+sx*off,pz=center.z+dz*t+sz*off
      const margin=()=>.557+r()*.089+.033*cos(t*13+j)
      const left=margin(),right=margin()
      const point={x:px,z:pz,width:left+right,
        left:{x:px-sx*left,z:pz-sz*left},right:{x:px+sx*right,z:pz+sz*right}}
      if(i>6&&i%2===0){
        const d=(i%4===0?1:-1)*(.136+r()*.129)
        point.stone={x:px+sx*d,z:pz+sz*d,rx:.128+r()*.079,rz:.082+r()*.058,yaw:atan2(dx,dz)+r()*.24}
      }
      points.push(point)
    }
    return {slot,gravel,points}
  })
}

export function survey(island){
  if(!validIsland(island))throw new RangeError('请先选择一个有效片区再生成布局')
  const {seed,biome,plots}=island,r=stream(seed)
  const {land,sea,edge:[lobes,depth]}=palettes[biome]
  const phase=tau*r(),edge={x:.052,y:depth,z:lobes,w:tau*r()}
  const lots=localSlots.map((slot,i)=>{
    const d=i-1,x=d*4.27+(r()-.5)*.57,z=(d?.57:-2.885)+(r()-.5)*.61
    const yaw=-d*.375+(r()-.5)*.088
    return {slot,x,z,yaw}
  })
  const layout=plots.map(plot=>({...lots[localSlots.indexOf(plot.slot)],plot:{...plot},
    id:'plot:'+plot.slot,spec:venueSpec(plot.kind,plot.levels)}))
  const vacant=lots.filter(l=>!plots.some(p=>p.slot===l.slot))
  const center={x:0,z:1.31}
  return {seed,biome,phase,edge,land:[...land],sea:[...sea],lots,layout,vacant,center,
    paths:pathways(seed,lots,center)}
}
