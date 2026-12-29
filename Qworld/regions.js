// Slot tokens belong to the saved world. A renderer only sees local slots.
// Never infer a region from a user-supplied name, or use a slot as a venue ID.
export const regions=Object.freeze(['main','north','east'])
export const regionNames=Object.freeze({main:'主岸',north:'北岸',east:'东湾'})
export const localSlots=Object.freeze(['left','center','right'])
export function slotFor(region,local){
  if(!regions.includes(region)||!localSlots.includes(local))throw new RangeError('未知的片区或地块')
  return region==='main'?local:region+'-'+local
}
export const slots=Object.freeze(regions.flatMap(region=>localSlots.map(local=>slotFor(region,local))))
export function regionOf(slot){
  const i=slots.indexOf(slot)
  if(i<0)throw new RangeError('未知的地块')
  return regions[Math.floor(i/localSlots.length)]
}
export function localSlot(slot){
  const i=slots.indexOf(slot)
  if(i<0)throw new RangeError('未知的地块')
  return localSlots[i%localSlots.length]
}

export function occupiedRegions(island){
  const used=new Set(island.plots.map(p=>regionOf(p.slot)))
  return regions.filter(r=>r==='main'||used.has(r))
}

// The main shore keeps the exact legacy seed. Side shores use independent
// streams, so adding/moving a venue cannot redraw the other shorelines.
export function regionSeed(seed,region){
  const index=regions.indexOf(region)
  if(index===-1||!Number.isInteger(seed)||seed<1||seed>2147483647)throw new RangeError('无效的片区或地形种子')
  return 1+((seed-1+index*823782431)%2147483647)
}

export function projectRegion(island,region='main'){
  const {id,name,biome,seed,details}=island
  const plots=[]
  const occupied=new Set()
  for(const p of island.plots){
    if(regionOf(p.slot)!==region)continue
    if(occupied.has(p.slot))throw new RangeError('地块重复')
    occupied.add(p.slot)
    plots.push({...p,slot:localSlot(p.slot)})
  }
  // Return fresh data. Never give a renderer a writable reference to a saved
  // island, nor the fields of a second region it cannot interact with.
  return {id,name,biome,seed:regionSeed(seed,region),plots,...(details?{details:[...details]}:{})}
}
