import {strict as assert} from 'node:assert'
import {mkdirSync,writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {reserveLots,draftIsland,moveVenue,regionChanges,openWorld,regions,regionOf,localSlot,slots,biomes,kinds,stackable,projectRegion,mapGeometry,survey,stream} from '../Qworld/index.js'
// Enumerate each of the 2^9 patterns of vacant/occupied lots. Each
// shuffled request starts with an available target, then relaxes some
// constraints. Every resulting batch must therefore have a valid solution.
process.umask(0o077)
process.chdir(fileURLToPath(new URL('..',import.meta.url)))
const rng=stream(92837)
let patterns=0,batches=0,swapChecks=0,emptyChecks=0,unchanged=0
const shuffle=items=>{
 const out=items.slice()
 for(let i=out.length-1;i>0;i--){
  const j=Math.floor(rng()*(i+1))
  ;[out[i],out[j]]=[out[j],out[i]]
 }
 return out
}
const hosts=['keeper','reader','maker']
const draft=(index,occupied)=>draftIsland({
  name:'远游'+index,seed:1+index*97,biome:biomes[index%6],
  venues:occupied.map((slot,k)=>{
    const kind=kinds[(index+k)%9],name='场所'+(index+1)+'号'+(k+1)
    return {region:regionOf(slot),local:localSlot(slot),kind,name,host:hosts[k%3],action:'meet',color:'blue',
      ...(stackable.includes(kind)?{levels:index%2?2:3}:{})}
  })
},hosts)
for(let bits=0;bits<512;bits++){
 const occupied=slots.filter((s,i)=>bits&(1<<i))
 const empty=slots.filter(s=>!occupied.includes(s))
 const base=draft(bits,occupied),snapshot=JSON.stringify(base)
 for(let k=0;k<20;k++){
  const needs=shuffle(empty).map(s=>{
   const y=rng(),v=y<.3?{region:regionOf(s),local:localSlot(s)}:y<.72?{region:regionOf(s)}:{}
   if(y>.4)v.prefer=['left','center','right'][Math.floor(rng()*3)]
   return v
  })
  const plan=reserveLots(needs,occupied)
  assert.equal(plan.ok,true)
  assert.deepEqual(new Set(plan.slots),new Set(empty))
  for(const [i,s] of plan.slots.entries()){
    if(needs[i].region)assert.equal(needs[i].region,regionOf(s))
    if(needs[i].local)assert.equal(needs[i].local,localSlot(s))
  }
  batches++
 }
 for(const from of occupied){
   for(const to of slots){
    if(from===to)continue
    const busy=occupied.includes(to)
    if(busy)assert.throws(()=>moveVenue(base,from,to))
    const moved=moveVenue(base,from,to,{swap:busy})
    const delta=regionChanges(base,moved)
    for(const r of regions){
      const expected=r===regionOf(from)||r===regionOf(to)
      assert.equal(delta.some(d=>d.region===r),expected)
      if(!expected){
        assert.deepEqual(projectRegion(base,r),projectRegion(moved,r))
        unchanged++
      }
    }
    assert.deepEqual(moveVenue(moved,to,from,{swap:busy}),base)
    assert.equal(JSON.stringify(base),snapshot)
    if(busy)swapChecks++;else emptyChecks++
   }
 }
 patterns++
}
const islands=Array.from({length:12},(_,n)=>draft(n,slots))
const world=openWorld({format:1,islands},hosts)
let located=0
for(const isle of islands){
 for(const p of isle.plots){
   const r=regionOf(p.slot)
   const geo=survey(world.load(isle.id,r)),icon=mapGeometry(isle,r).homes.find(h=>h.slot===p.slot)
   const place=geo.layout.find(h=>h.plot.venueId===p.venueId)
   assert.equal(place.plot.name,p.name)
   assert.equal(icon.levels,p.levels||1)
   assert.equal(icon.kind,p.kind)
   assert.deepEqual(world.locate(p.venueId),{islandId:isle.id,region:r,slot:p.slot})
   located++
 }
}
assert.throws(()=>openWorld({format:1,islands:[...islands,draft(13,[])]},hosts))
const report={patterns,batches,swapChecks,emptyChecks,unchanged,located}
assert.equal(located,12*9)
mkdirSync('local',{recursive:true})
writeFileSync('local/qworld-capacity.json',JSON.stringify(report,null,2)+'\n')
console.log('通过 · '+patterns+' 种占地组合，'+batches+' 批选址，'+swapChecks+' 次交换，'+emptyChecks+' 次迁入空地，'+located+' 个场所的定位与投影')
