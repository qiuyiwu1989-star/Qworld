import {checkIsland,checkIslands} from './schema.js'
import {regions,regionOf,slotFor,slots,localSlots,occupiedRegions,projectRegion} from './regions.js'

export const formatVersion=1
function requireValid(ok,why){
  if(!ok)throw new TypeError(why)
}

const ordered=r=>['center','left','right'].map(s=>slotFor(r,s))
const bySlot=(a,b)=>slots.indexOf(a.slot)-slots.indexOf(b.slot)
function knownLots(occupied){
  requireValid(Array.isArray(occupied)&&occupied.length<=slots.length&&
    [...occupied].every(s=>slots.includes(s))&&new Set(occupied).size===occupied.length,'占地记录无效')
  return new Set(occupied)
}

// Reserve every explicit choice before considering softer preferences. The
// owner can pin a position with local. A model can only provide prefer.
export function reserveLots(requests,occupied=[]){
  requireValid(Array.isArray(requests)&&requests.length<=slots.length,'最多九个场所')
  const used=knownLots(occupied)
  const free=r=>ordered(r).filter(s=>!used.has(s))
  const assigned=[]
  for(const [i,v] of requests.entries()){
    requireValid(v&&Object.getPrototypeOf(v)===Object.prototype,'请检查场所')
    requireValid(v.region===undefined||regions.includes(v.region),'未知的片区')
    requireValid(v.prefer===undefined||localSlots.includes(v.prefer),'未知的地块')
    if(v.local===undefined)continue
    const region=v.region??'main',slot=slotFor(region,v.local)
    if(used.has(slot))return {ok:false,reason:'occupied',region,slot,available:free(region)}
    used.add(slot)
    assigned[i]=slot
  }
  // A shore-only request is more constrained than an unplaced one. Handle
  // it first even when the caller mentioned it last. Keep the output aligned
  // with request indices so the names, actions and hosts stay together.
  const remaining=[...requests.entries()].filter(([i])=>!assigned[i])
  remaining.sort(([,a],[,b])=>Number(!a.region)-Number(!b.region))
  for(const [i,v] of remaining){
    const candidates=v.region===undefined?regions:[v.region]
    const region=candidates.find(r=>free(r).length)
    if(!region)return {ok:false,reason:'full',region:v.region??null}
    const preferred=v.prefer&&slotFor(region,v.prefer)
    const slot=preferred&&!used.has(preferred)?preferred:free(region)[0]
    used.add(slot)
    assigned[i]=slot
  }
  return {ok:true,slots:assigned}
}

// Move both parties from the same snapshot, regardless of their array order.
// An explicit swap policy is required when the destination is occupied.
export function moveVenue(island,from,to,{swap=false}={}){
  requireValid(slots.includes(from)&&slots.includes(to),'未知的地块')
  const used=knownLots(island.plots.map(p=>p.slot))
  requireValid(used.has(from),'原地块没有场所')
  requireValid(from===to||!used.has(to)||swap===true,'目标已有场所，请明确是否互换')
  const next=structuredClone(island)
  for(const p of next.plots)p.slot=p.slot===from?to:p.slot===to?from:p.slot
  next.plots.sort(bySlot)
  return next
}

// idFactory belongs to the caller, never to a model or imported wish.
export function draftIsland(spec,hosts,idFactory=()=>globalThis.crypto.randomUUID()){
  requireValid(spec&&Object.getPrototypeOf(spec)===Object.prototype&&
    Object.keys(spec).every(k=>['name','seed','biome','details','venues'].includes(k)),'不允许的岛屿字段')
  const {name,seed,biome,details,venues}=spec
  requireValid(Array.isArray(venues)&&venues.length<=slots.length,'最多九个场所')
  for(const v of venues){
    requireValid(v&&typeof v==='object'&&Object.getPrototypeOf(v)===Object.prototype,'请检查场所')
    requireValid(Object.keys(v).every(k=>['region','local','kind','name','color','host','action','levels'].includes(k)),'不允许的场所字段')
  }
  const plan=reserveLots(venues)
  requireValid(plan.ok,plan.reason==='occupied'?'同一位置不能重复':'指定的片区已满，请选择另一处')
  const plots=venues.map(({region,local,...v},i)=>({...v,venueId:idFactory(),slot:plan.slots[i]}))
  plots.sort(bySlot)
  const island={name,seed,biome,id:idFactory(),plots,...(details!==undefined?{details:structuredClone(details)}:{})}
  checkIsland(island,requireValid,hosts)
  return island
}

// A light, immutable index. No terrain, meshes, content, or behaviour is
// instantiated while opening a world. Projections can be discarded at will.
export function openWorld(data,hosts){
  requireValid(data&&Object.getPrototypeOf(data)===Object.prototype&&data.format===formatVersion&&
    Object.keys(data).length===2&&Object.hasOwn(data,'islands'),'世界格式无效')
  checkIslands(data.islands,requireValid,hosts)
  const islands=structuredClone(data.islands)
  const byId=new Map(islands.map(i=>[i.id,i]))
  const venues=new Map()
  for(const island of islands)for(const p of island.plots)if(p.venueId)
    venues.set(p.venueId,{islandId:island.id,region:regionOf(p.slot),slot:p.slot})
  return Object.freeze({
    list:()=>islands.map(({id,name,biome,plots})=>({id,name,biome,regions:occupiedRegions({plots}),count:plots.length})),
    locate:id=>venues.has(id)?{...venues.get(id)}:null,
    snapshot:()=>({format:formatVersion,islands:structuredClone(islands)}),
    load:(id,r='main')=>{
      const island=byId.get(id)
      requireValid(island&&occupiedRegions(island).includes(r),'找不到这片区域')
      return projectRegion(island,r)
    }
  })
}

// Only compare state already validated by checkIsland. For legacy data a
// location is never used to assert continuity with a newly identified venue.
export function regionChanges(before,after){
  const locate=(list,r)=>list?.plots.filter(p=>regionOf(p.slot)===r)||[]
  const global=!before||!after||before.id!==after.id||before.seed!==after.seed||
    before.biome!==after.biome||JSON.stringify(before.details||[])!==JSON.stringify(after.details||[])
  const results=[]
  for(const region of regions){
    const a=locate(before,region),b=locate(after,region)
    if(region!=='main'&&!a.length&&!b.length)continue
    const affected=[]
    let rebuild=global
    for(const pos of localSlots){
      const slot=slotFor(region,pos)
      const from=a.find(p=>p.slot===slot),to=b.find(p=>p.slot===slot)
      if(!from&&!to)continue
      const geometry=!from||!to||['venueId','kind','color','levels'].some(k=>from[k]!==to[k])
      const text=!from||!to||['action','name','host'].some(k=>from[k]!==to[k])
      if(geometry)rebuild=true
      if(geometry||text)affected.push(slot)
    }
    if(rebuild||affected.length||before?.name!==after?.name)
      results.push({region,rebuild,affected})
  }
  return results
}

// A private shelf can be summarised by its owner. No title, excerpt, note,
// key or file enters the engine here. Levels express a visual arrangement,
// not storage limits. A recommendation never mutates the world.
export function shelfPlan(count,levels=1){
  requireValid(Number.isSafeInteger(count)&&count>=0,'资料数量无效')
  requireValid([1,2,3].includes(levels),'楼层无效')
  const perShelf=24,perFloor=6
  const shelves=Math.ceil(count/perShelf)
  const suggestedLevels=Math.min(3,Math.max(levels,Math.ceil(shelves/perFloor)))
  const perBay=Math.max(perShelf,Math.ceil(count/(levels*perFloor)))
  const rows=[]
  for(let i=0;i<levels;i++){
    const start=i*perFloor*perBay
    const here=Math.max(0,Math.min(count-start,perFloor*perBay))
    const bays=Array.from({length:Math.ceil(here/perBay)},(_,n)=>Math.min(perBay,here-n*perBay))
    rows.push({level:i+1,count:here,bays})
  }
  return {count,levels,suggestedLevels,perBay,rows}
}
