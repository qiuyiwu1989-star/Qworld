import {test} from 'node:test'
import assert from 'node:assert/strict'
import {draftIsland,reserveLots,moveVenue,openWorld,survey,mapGeometry,formatVersion,regionSeed,slots,slotFor,regionOf,regions,
  localSlot,localSlots,regionChanges,shelfPlan,projectRegion} from '../index.js'

const hosts=['reader','maker']
const room=(n,overrides={})=>({name:'屋'+n,kind:'library',host:'reader',action:'library',color:'blue',...overrides})
const data=(venues)=>({name:'星屿',biome:'night',seed:46700,venues,details:['lights']})
const world=(...islands)=>({format:formatVersion,islands})
const full=()=>draftIsland(data(slots.map((_,i)=>room(i))),hosts)
const load=x=>openWorld(x,hosts)

test('Q01 · 先保留指定地块，其余自动排布，重复和满区不隐式占位',()=>{
 const island=draftIsland(data([room(1),room(2,{region:'main',local:'center'}),room(3),room(4)]),hosts)
 assert.deepEqual(island.plots.map(p=>[p.slot,p.name]),[['left','屋1'],['center','屋2'],['right','屋3'],['north-center','屋4']])
 const bad=venues=>()=>draftIsland(data(venues),hosts)
 assert.throws(bad([room(1,{local:'center'}),room(2,{local:'center'})]),/重复/)
 assert.throws(bad([1,2,3,4].map(i=>room(i,{region:'main'}))),/已满/)
 assert.throws(bad(Array.from({length:10},(_,i)=>room(i))),/九/)
 assert.throws(bad([room(1,{region:'other'})]),/未知/)
 assert.throws(bad([room(1,{local:'east-center'})]),/未知/)
 assert.throws(bad([room(1,{venueId:'model'})]),/字段/)
 assert.throws(bad([room(1,{host:'not-a-host'})]),/伙伴/)
})

test('Q01 · 快照可离线往返，不接受未知存档版本、身份、字段和权限',()=>{
 const island=full(),source=world(island)
 const a=load(JSON.parse(JSON.stringify(source)))
 assert.deepEqual(a.snapshot(),source)
 const copy=a.snapshot(),v=copy.islands[0].plots[0]
 const identity=a.locate(v.venueId)
 v.name='改名';identity.slot='other'
 assert.notDeepEqual(a.snapshot(),copy)
 assert.equal(a.locate(v.venueId).slot,'left')
 assert.equal(a.locate('something-else'),null)
 for(const flaw of [
  s=>s.format++, s=>s.permissions=true, s=>s.islands.push(island),
  s=>s.islands[0].plots[1].venueId=v.venueId,s=>s.islands[0].plots[0].run='anything',
  s=>s.islands[0].plots[0].host='unknown',s=>s.islands[0].plots[0].levels=4
 ]){
  const bad=structuredClone(source);flaw(bad);assert.throws(()=>load(bad))
 }
 assert.deepEqual(a.snapshot(),source)
})

test('Q03 · 分区投影可还原到同一门牌，平面与三维的楼层和位置对应',()=>{
 const island=full()
 island.plots.forEach((p,i)=>{if(i%3)p.levels=1+i%3})
 const a=load(world(island))
 assert.deepEqual(a.list()[0].regions,regions)
 for(const region of regions){
  const projected=a.load(island.id,region)
  const plan=survey(projected),map=mapGeometry(island,region)
  assert.deepEqual(plan.layout.map(l=>l.plot.slot),localSlots)
  assert.equal(map.homes.length,3)
  for(const {plot,x,z,spec} of plan.layout){
   const slot=slotFor(region,plot.slot)
   assert.deepEqual(a.locate(plot.venueId),{region,islandId:island.id,slot})
   const home=map.homes.find(h=>h.slot===slot)
   assert.equal(home.levels,spec.levels)
   assert.ok(Math.abs(home.point[0]-96-7.55*x)<.051)
   assert.ok(Math.abs(home.point[1]-57-5.38*z)<.051)
  }
  projected.plots.pop();projected.details.length=0
  assert.equal(a.load(island.id,region).plots.length,3)
  assert.deepEqual(a.load(island.id,region).details,['lights'])
 }
 assert.deepEqual(a.snapshot(),world(island))
 for(const s of slots)assert.equal(slotFor(regionOf(s),localSlot(s)),s)
 assert.throws(()=>a.load(island.id,'__proto__'))
 assert.throws(()=>projectRegion(island,'invalid'))
 assert.throws(()=>regionOf(''))
})

test('Q04 · 每层最多六格，只根据总数提出扩建建议，零条、跨层和超出容量都保留原总数',()=>{
 for(const count of [0,1,24,144,145,279,288,289,432,433,30000,1000000,Number.MAX_SAFE_INTEGER]){
  for(const levels of [1,2,3]){
   const plan=shelfPlan(count,levels)
   assert.equal(plan.suggestedLevels,Math.max(levels,count<145?1:count<289?2:3))
   assert.equal(plan.rows.length,levels)
   assert.equal(plan.rows.flatMap(r=>r.bays).reduce((a,b)=>a+b,0),count)
   assert.ok(plan.rows.every(r=>r.bays.length<=6&&r.bays.every(n=>n<=plan.perBay&&n>0)))
  }
 }
 for(const n of [null,-1,.5,NaN,Infinity,'24',[1,2],{title:'test'}])assert.throws(()=>shelfPlan(n))
 for(const n of [0,4,'2'])assert.throws(()=>shelfPlan(15,n))
})

test('Q06 · 只改接待人不用重建，改一处外观仅影响其所在区',()=>{
 const a=full(),b=structuredClone(a)
 assert.deepEqual(regionChanges(a,b),[])
 b.plots[4].host='maker'
 assert.deepEqual(regionChanges(a,b),[{region:'north',rebuild:false,affected:['north-center']}])
 b.plots[8].levels=3
 assert.deepEqual(regionChanges(a,b).filter(v=>v.rebuild),[{region:'east',rebuild:true,affected:['east-right']}])
 assert.deepEqual(regionChanges(null,a).map(c=>c.region),regions)
 assert.deepEqual(regionChanges(a,null).map(c=>c.region),regions)
 assert.deepEqual(regionChanges(b,structuredClone(b)),[])
})

test('Q07 · 只取目标片区，数据独立，拒绝未开放的空区及非法种子',()=>{
 const a=draftIsland(data([room(0)]),hosts)
 const b=load(world(a))
 assert.throws(()=>b.load(a.id,'north'))
 assert.throws(()=>b.load('unknown'))
 assert.equal(b.load(a.id).seed,a.seed)
 for(const seed of [1,987654,2147483647]){
  assert.equal(new Set(regions.map(r=>regionSeed(seed,r))).size,3)
 }
 for(const seed of [0,0.4,-45,NaN,2147483648])assert.throws(()=>regionSeed(seed,'east'))
})

// The standalone UI and the real island planner both delegate movement and
// reservations to the same functions. The caller controls when to save.
test('Q03 · 模型偏好只能在允许的空地生效，已选位置和原建筑优先',()=>{
 const requests=[{region:'north',prefer:'right'},{region:'north',local:'right'},{region:'east',prefer:'center'}]
 const occupied=['north-left','east-center']
 const result=reserveLots(requests,occupied)
 assert.deepEqual(result,{ok:true,slots:['north-center','north-right','east-left']})
 assert.deepEqual(occupied,['north-left','east-center'])
 assert.deepEqual(reserveLots([{region:'north',local:'left'}],occupied),
  {ok:false,reason:'occupied',region:'north',slot:'north-left',available:['north-center','north-right']})
 assert.equal(reserveLots([...requests,{region:'north'}],occupied).reason,'full')
 assert.throws(()=>reserveLots([{region:'south'}],[]),/片区/)
 assert.throws(()=>reserveLots([{prefer:'north-center'}],[]),/地块/)
 assert.throws(()=>reserveLots([],[...occupied,...occupied]),/占地/)
 assert.throws(()=>reserveLots([],Array(1)),/占地/)
 assert.throws(()=>draftIsland({...data([]),text:'unexpected'},hosts),/字段/)
})

test('Q03 · 硬性地块先于片区，片区先于自由选址，结果对应原始顺序',()=>{
 const a=[{},{},{},{region:'main'}]
 assert.deepEqual(reserveLots(a),{ok:true,slots:['left','right','north-center','center']})
 const mix=[...a,{region:'east'},{region:'north',local:'left'},{region:'north'},{region:'main',local:'center'},{}]
 for(let offset=0;offset<mix.length;offset++){
  const order=mix.slice(offset).concat(mix.slice(0,offset))
  const plan=reserveLots(order)
  assert.ok(plan.ok)
  assert.deepEqual(new Set(plan.slots),new Set(slots))
  const island=draftIsland(data(order.map((req,i)=>room(i,req))),hosts)
  order.forEach(({region,local},i)=>{
   const slot=plan.slots[i]
   assert.equal(island.plots.find(p=>p.name==='屋'+i).slot,slot)
   if(region)assert.equal(regionOf(slot),region)
   if(local)assert.equal(localSlot(slot),local)
  })
 }
})

test('Q01 · 交换前后两种顺序都保留编号，挪到空位不改变其他场所，拒绝覆盖',()=>{
 const a=full(),unchanged=structuredClone(a)
 for(const from of a.plots)for(const to of a.plots){
   if(from===to)continue
   assert.throws(()=>moveVenue(a,from.slot,to.slot),/已有/)
   const b=moveVenue(a,from.slot,to.slot,{swap:true})
   assert.deepEqual(b.plots.find(v=>v.slot===to.slot),{...from,slot:to.slot})
   assert.deepEqual(b.plots.find(v=>v.slot===from.slot),{...to,slot:from.slot})
   assert.deepEqual(moveVenue(b,to.slot,from.slot,{swap:true}),a)
   assert.ok(regionChanges(a,b).every(change=>change.rebuild))
 }
 assert.deepEqual(a,unchanged)
 const less={...a,plots:a.plots.slice(1)}
 assert.throws(()=>moveVenue(less,'left','right'),/没有/)
 assert.throws(()=>moveVenue(less,'right','wrong'),/地块/)
 const moved=moveVenue(less,'east-center','left')
 assert.equal(moved.plots[0].venueId,a.plots[7].venueId)
 assert.deepEqual(moved.plots.slice(1),less.plots.filter(p=>p.slot!=='east-center'))
 moved.plots[1].name='别处'
 assert.deepEqual(a,unchanged)
})
