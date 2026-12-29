// These tests only use synthetic data and in-memory or disposable ledgers.
import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {checkIsland,slots,stackable} from '../Qworld/schema.js'
import {makeIsland} from '../src/island/mind.js'
import {createEngine} from '../src/runtime/engine.js'
import {backup,openStore,inspectBackup,must} from '../src/runtime/store.js'
import {createLibrary} from '../src/library/index.js'
import {constructionIntent,planConstruction} from '../src/island/build.js'
import {parseSketch} from '../src/island/architect.js'

const lot=(extra={})=>({slot:'center',name:'留白书屋',kind:'library',color:'mint',action:'meet',host:'fande',...extra})
const building=(extra={})=>lot({venueId:randomUUID(),...extra})
const island=(plots,name='冬青岛')=>({id:randomUUID(),name,seed:1234,biome:'forest',plots})
const inspect=a=>checkIsland(a,must,['fande'])
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
const rows=[
 '右边|花园|春庭|玫瑰粉|看记忆|小邱',
 '左边|小屋|夏风|薄荷绿|写日记|小邱',
 '中间|书屋|秋林|海蓝|找资料|范德'
]
const sample=count=>['海燕岛|海岸',...Array.from({length:count},(_,i)=>rows[i%3])].join('\n')
function modelAnswer(options){
 const head=options.grammar.split('\n')[0]
 return sample(Number(head.match(/\{(\d+)\}$/)?.[1]??1))
}
async function draw(message,base,options={}){
 const atlas={version:2,islands:base?[base]:[],undo:null}
 const site=base?{island:base,slot:options.slot||'',region:options.region||'main',version:2}:undefined
 const task=constructionIntent({message,prior:site&&{site}},atlas)
 assert.ok(task,'意图遗漏 '+message)
 const calls=[]
 const result=await planConstruction(task,async (prompt,settings)=>{
  calls.push(prompt)
  return modelAnswer(settings)
 })
 return {...result,calls}
}
async function sketch(...args){
 const result=await draw(...args)
 assert.equal(result.offer?.kind,'build',args[0]+' → '+result.output)
 assert.deepEqual(result.offer.island,result.invite.fields.island)
 assert.equal(result.invite.fields.version,2)
 assert.equal(result.offer.island.plots.every(p=>uuid.test(p.venueId)),true)
 return result.offer
}
async function decline(message,base,expected,options){
 const result=await draw(message,base,options)
 assert.equal(result.invite,undefined,message+' → '+result.output)
 assert.match(result.output,expected,message+' → '+result.output)
}

test('Qworld · 旧图按原样校验，完整新图有九个位置，编号和可叠层类别严格限制',()=>{
 const old=island([lot()]),copy=structuredClone(old)
 inspect(old)
 assert.deepEqual(old,copy)
 assert.deepEqual(stackable,['cottage','library','studio','cafe'])
 assert.deepEqual(slots,['left','center','right','north-left','north-center','north-right','east-left','east-center','east-right'])
 const all=slots.map((slot,index)=>building({slot,name:'场所'+index,kind:stackable[index%stackable.length],levels:index%2?2:3}))
 inspect(island(all))
 for(const extra of [
  {levels:1},{levels:4},{levels:'2'},{levels:2.5},{levels:null},{levels:2,kind:'stage'},{levels:2,kind:'workshop'},
  {venueId:'字串'},{venueId:'00000000-0000-0000-0000-000000000000'},{venueId:null},
  {slot:'south-left'},{slot:'main-center'},{kind:'iframe'},{html:'<b>'},{host:'kimi-code'},{action:'restore'}
 ])assert.throws(()=>inspect(island([building(extra)])),{status:400},JSON.stringify(extra))
 const own=island([building()])
 own.plots[0].venueId=own.id
 for(const invalid of [own,island([lot({levels:2})]),island([lot({slot:'north-left'})]),island([lot(),all[0]]),
  island([all[0],{...all[2],venueId:all[0].venueId}]),island([all[0],{...all[2],slot:all[0].slot}])]){
  assert.throws(()=>inspect(invalid),{status:400})
 }
 assert.equal(parseSketch(sample(1)+'|'+randomUUID()),null)
 assert.equal(parseSketch(sample(1)+'|3'),null)
})

test('Qworld · 一句话指定多个区和楼层，自动扩建绝不挤掉主岸场所',async()=>{
 const first=await sketch('新建一座岛，主岸左边建二层小屋，北岸中间放三层书屋，东湾右边建一座灯塔。')
 assert.deepEqual(first.island.plots.map(p=>[p.slot,p.kind,p.levels]),[
  ['left','cottage',2],['north-center','library',3],['east-right','lighthouse',undefined]
 ])
 const old=island(['left','center','right'].map((slot,i)=>lot({slot,name:'书阁'+i})))
 const result=await draw('这里再加一间画室。',old)
 assert.equal(result.invite,undefined)
 assert.match(result.output,/北岸/)
 assert.deepEqual(result.calls,[])
 const added=await sketch('在北岸加一间三层书屋，叫听风书屋。',old)
 assert.equal(added.region,'north')
 const book=added.island.plots.at(-1)
 assert.deepEqual([book.slot,book.name,book.levels],['north-center','听风书屋',3])
 assert.equal(old.plots.every(p=>!p.venueId),true)
 assert.deepEqual(added.island.plots.slice(0,3).map(({venueId,...p})=>p),old.plots)
 const full=await sketch('造一座岛，主岸三间小屋，北岸三间书屋，东湾三间画室。')
 assert.deepEqual(full.island.plots.map(p=>p.slot),slots)
 assert.equal(new Set(full.island.plots.map(p=>p.venueId)).size,9)
 await decline('在东湾再加一座灯塔。',full.island,/东湾/)
})

test('Qworld · 指定片区的增建、移位、搬迁及拆除都保留范围和原物件',async()=>{
 const a=building({name:'春声'}),b=building({name:'夏声',slot:'north-center',levels:2}),c=building({name:'秋声',slot:'east-left',kind:'cafe'})
 const base=island([a,b,c])
 const nord=await sketch('把北岸的书屋往左挪一点。',base)
 assert.deepEqual(nord.island.plots,[a,{...b,slot:'north-left'},c])
 const shorter=await sketch('把书屋搬到右边。',base,{region:'north'})
 assert.deepEqual(shorter.island.plots,[a,{...b,slot:'north-right'},c])
 const renamed=await sketch('把北岸的书屋改名叫夏夜，换成蓝色。',base)
 assert.deepEqual(renamed.island.plots,[a,{...b,name:'夏夜',color:'blue'},c])
 const moved=await sketch('把北岸的书屋搬到东湾右边。',base)
 assert.deepEqual(moved.island.plots,[a,c,{...b,slot:'east-right'}])
 assert.equal(moved.region,'east')
 const swap=await sketch('把北岸的书屋搬到东湾左边。',base)
 assert.deepEqual(swap.island.plots,[a,{...c,slot:'north-center'},{...b,slot:'east-left'}])
 await decline('把北岸的书屋搬到东湾左边，其余都别动。',base,/挪动|空位/)
 const removed=await sketch('拆掉北岸中间的书屋。',base)
 assert.deepEqual(removed.island.plots,[a,c])
 await decline('拆掉北岸右边的书屋。',base,/没找到|不确定/)
 const same=await sketch('拆掉中间的书屋。',base,{region:'north'})
 assert.deepEqual(same.island.plots,[a,c])
 const together=await sketch('把北岸书屋移到东湾中间，北岸再建一个花园。',base)
 assert.deepEqual(together.island.plots.map(p=>p.slot),['center','north-center','east-left','east-center'])
 assert.equal(together.island.plots.at(-1).venueId,b.venueId)
})

test('Qworld · 可叠层、降回一层，拒绝无法呈现的组合，改成灯塔要解释楼层变化',async()=>{
 const a=building(),base=island([a])
 for(const message of ['把书屋改成两层。','给书屋加一层。','把书屋扩建到2层。']){
  const changed=await sketch(message,base)
  assert.deepEqual(changed.island.plots,[{...a,levels:2}])
  assert.match(changed.changes.join(''),/二层|两层|2 层/)
 }
 const tall=island([{...a,levels:3}])
 const lowered=await sketch('把书屋改回一层。',tall)
 assert.deepEqual(lowered.island.plots,[a])
 const other=await sketch('把书屋换成灯塔。',tall)
 assert.equal(other.island.plots[0].kind,'lighthouse')
 assert.equal(Object.hasOwn(other.island.plots[0],'levels'),false)
 assert.match(other.changes.join(''),/楼层|叠层/)
 const rebuilt=await sketch('把书屋改建成一座灯塔。',tall)
 assert.equal(rebuilt.island.plots[0].kind,'lighthouse')
 assert.equal(Object.hasOwn(rebuilt.island.plots[0],'levels'),false)
 assert.match(rebuilt.changes.join(''),/楼层/)
 for(const message of ['在北岸建四层书屋。','在北岸建一座二层灯塔。','在东湾加一座三层天文台。','建3层风车工坊。','把书屋改成四层。','把书屋换成二层灯塔。','给书屋再加一层。']){
  await decline(message,tall,/层/)
 }
 await decline('在西湾加一间书屋。',base,/主岸|北岸|东湾/)
})

function harness(t,path=':memory:'){
 const store=openStore(path),library=createLibrary([]),prompts=[]
 const engine=createEngine({store,providers:[],library,model:()=>assert.fail('不能派工')})
 const talk=makeIsland({engine,library,available:()=>true,async infer(prompt,signal,options){
  prompts.push(prompt)
  const text=options.grammar?.includes('venue ::=')?modelAnswer(options):
   options.grammar?.includes('action "|" person')?'M|小邱|想法':'我们去海边走走吧。'
  return {text,usage:{input:5,output:8,usd:0}}
 }})
 let closed=false
 const close=()=>{if(!closed){talk.clear();engine.shutdown();store.close();closed=true}}
 t.after(close)
 const atlas=()=>engine.getState().atlas
 const approve=reply=>talk.approve({id:reply.id})
 const restore=data=>engine.action('restore',{backup:data,digest:data.digest,revision:store.state.revision})
 return {engine,store,talk,prompts,atlas,approve,restore,close}
}
test('Qworld · 选区、确认、撤销、旧版存档回读、重启和冲突在隔离手帐中可追溯',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'qworld-ledger-'))
 t.after(()=>rmSync(dir,{recursive:true,force:true}))
 const db=join(dir,'synthetic.sqlite')
 const x=harness(t,db)
 const first=island([lot()]),second=island([lot({name:'收藏屋'})],'高岭岛')
 for(const i of [first,second])x.engine.applyBuild({island:i,remove:false,version:x.atlas().version})
 const old=backup(x.store.state)
 const frame=await x.talk.speak({message:'在东湾左边加一间二层画室。',shore:first.id})
 assert.equal(frame.offer.region,'east')
 assert.deepEqual(x.atlas(),old.state.atlas)
 assert.throws(()=>x.talk.approve({id:frame.id,venueId:randomUUID()}),{status:400})
 x.approve(frame)
 const after=x.atlas()
 const studio=after.islands[0].plots[1]
 assert.equal(studio.slot,'east-left')
 assert.ok(after.islands[0].plots.every(p=>uuid.test(p.venueId)))
 assert.deepEqual(after.undo.before,first)
 assert.deepEqual(after.islands[1],second)
 const snap=backup(x.store.state)
 assert.equal(inspectBackup(snap).islands,2)
 for(const edit of [
  s=>s.islands[1].plots[0].venueId=studio.venueId,
  s=>s.undo.before.plots[0].venueId=s.islands[1].id,
  s=>s.undo.before.plots[0].levels=3,
  s=>s.islands[0].plots[1].levels=4
 ]){
  const invalid=structuredClone(x.store.state)
  edit(invalid.atlas)
  assert.throws(()=>x.restore(backup(invalid)),{status:400})
  assert.deepEqual(x.atlas(),after)
 }
 x.close()
 const y=harness(t,db)
 assert.deepEqual(y.atlas(),after)
 assert.throws(()=>y.talk.place({id:first.id,region:'east',slot:'center'}))
 assert.throws(()=>y.talk.place({id:first.id,version:after.version-1}),{status:409})
 assert.throws(()=>y.talk.place({id:first.id,region:'west'}))
 await assert.rejects(y.talk.speak({message:'添一座灯塔。',region:'east'}),{status:400})
 await assert.rejects(y.talk.speak({message:'添一座灯塔。',shore:first.id,region:'south'}),{status:400})
 const select=y.talk.place({id:first.id,region:'east',slot:'east-left',version:after.version})
 const next=await y.talk.speak({message:'把画室搬到右边。',previous:select.id})
 assert.deepEqual(next.offer.island.plots[1],{...studio,slot:'east-right'})
 assert.doesNotMatch(y.prompts.at(-1),new RegExp(studio.venueId+'|高岭岛'))
 const more=await y.talk.speak({message:'这里再加一间书屋。',shore:first.id,region:'east'})
 assert.equal(more.offer.region,'east')
 assert.equal(more.offer.island.plots.at(-1).slot.startsWith('east-'),true)
 const prev=await y.talk.speak({message:'还是上一版。',previous:more.id})
 assert.equal(prev.offer.kind,'sketch')
 assert.throws(()=>y.approve(prev),{status:409})
 y.engine.action('undo-build',{version:after.version})
 assert.deepEqual(y.atlas().islands,old.state.atlas.islands)
 assert.throws(()=>y.approve(next),{status:409})
 const copy=structuredClone(old)
 y.restore(old)
 assert.deepEqual(old,copy)
 assert.deepEqual(y.atlas().islands,old.state.atlas.islands)
 assert.equal(y.store.state.settings.paused,true)
 assert.equal(y.store.state.jobs.length+y.store.state.memories.length,0)
})

test('Qworld · 九个地块逐对移动，72 次互换只改变双方位置，拆除只针对所在片区',async()=>{
 const labels=['主岸左边','主岸中间','主岸右边','北岸左边','北岸中间','北岸右边','东湾左边','东湾中间','东湾右边']
 const snapshot=island(slots.map((slot,i)=>building({slot,name:'留白'+i,levels:i%2?2:3})))
 const original=structuredClone(snapshot)
 for(const [i,src] of slots.entries()){
  const take=await sketch('拆掉'+labels[i]+'的书屋。',snapshot)
  assert.deepEqual(take.island.plots,snapshot.plots.filter(p=>p.slot!==src))
  for(const [j,dest] of slots.entries()){
   if(src===dest)continue
   const moved=await sketch('把'+labels[i]+'的书屋移到'+labels[j]+'。',snapshot)
   const expected=structuredClone(snapshot.plots)
   expected[i]={...snapshot.plots[j],slot:src}
   expected[j]={...snapshot.plots[i],slot:dest}
   assert.deepEqual(moved.island.plots,expected)
   assert.equal(moved.slot,dest)
   assert.equal(moved.changes.length,2)
  }
 }
 assert.deepEqual(snapshot,original)
})

test('Qworld · 预览换岸只调整当前一次的编辑，退回后仍选中原来的片区',async t=>{
 const x=harness(t)
 const main=await x.talk.speak({message:'建一座小岛，主岸中间有一间书屋。'})
 const north=await x.talk.speak({message:'在北岸中间加一间二层画室。',previous:main.id})
 assert.equal(north.offer.region,'north')
 const east=await x.talk.speak({message:'东湾左边放一个三层咖啡馆。',previous:north.id})
 assert.equal(east.offer.region,'east')
 for(const frame of [north,east]){
  const changed=await x.talk.speak({message:'在这里右边再加一座灯塔。',previous:frame.id,region:'main'})
  assert.equal(changed.offer.region,'main')
  assert.equal(changed.offer.slot,'right')
  const back=await x.talk.speak({message:'上一版。',previous:changed.id})
  assert.deepEqual(back.offer.island,frame.offer.island)
  assert.equal(back.offer.region,frame.offer.region)
  assert.throws(()=>x.approve(changed),{status:409})
 }
 await assert.rejects(x.talk.speak({message:'再加一间画室。',previous:north.id,region:'east'}),{status:409})
 assert.deepEqual(x.atlas(),{version:0,islands:[],undo:null})
})

test('Qworld · 人已从一处招牌移到另一岸，用现在的区域和位置，不能改掉上次选中的房间',async t=>{
 const x=harness(t)
 const places=['center','north-center','east-center'].map((slot,i)=>building({slot,name:'日光'+i}))
 const land=island(places)
 x.engine.applyBuild({island:land,remove:false,version:0})
 const shore=land.id
 for(const [from,to] of [['main','north'],['north','east'],['east','main']]){
  const key=area=>area==='main'?'center':area+'-center'
  const frame=x.talk.place({id:shore,region:from,slot:key(from)})
  const change=await x.talk.speak({message:'把这间书屋改成三层。',previous:frame.id,shore,region:to})
  assert.equal(change.offer.region,to)
  assert.deepEqual(change.offer.island.plots,places.map(p=>p.slot===key(to)?{...p,levels:3}:p))
  const here=await x.talk.speak({message:'改成二层。',previous:frame.id})
  assert.deepEqual(here.offer.island.plots,places.map(p=>p.slot===key(from)?{...p,levels:2}:p))
  await assert.rejects(x.talk.speak({message:'改成二层。',previous:frame.id,region:to}),{status:400})
 }
 const chat=await x.talk.speak({message:'现在有哪些事情要我处理？',shore,region:'east'})
 assert.doesNotMatch(x.prompts.at(-1),/日光|冬青岛/)
 const fresh=await x.talk.speak({message:'这里再加一间画室。',previous:chat.id,shore,region:'east'})
 assert.equal(fresh.offer.region,'east')
 assert.equal(fresh.offer.island.id,shore)
 assert.deepEqual(x.atlas().islands,[land])
})

test('Qworld · 旧档反悔无空变更。重建同名新屋分配新身份，撤销不会把新身份倒灌进旧稿',async t=>{
 const x=harness(t)
 const land=island([lot()])
 x.engine.applyBuild({island:land,remove:false,version:0})
 const shore=land.id
 const move=await x.talk.speak({message:'把书屋挪到右边。',shore})
 const cancel=await x.talk.speak({message:'把书屋搬回中间。',previous:move.id})
 assert.notEqual(cancel.offer?.kind,'build')
 assert.throws(()=>x.approve(cancel),{status:409})
 assert.deepEqual(x.atlas().islands,[land])
 x.approve(move)
 const id=move.offer.island.plots[0].venueId
 const before=x.atlas()
 const stale=structuredClone(x.store.state)
 delete stale.atlas.islands[0].plots[0].venueId
 stale.atlas.undo.before.plots[0].venueId=id
 assert.throws(()=>x.restore(backup(stale)),{status:400})
 assert.deepEqual(x.atlas(),before)
 const gone=await x.talk.speak({message:'拆掉留白书屋。',shore})
 x.approve(gone)
 const newHome=await x.talk.speak({message:'在右边再建一间书屋，叫留白书屋。',shore})
 const plot=newHome.offer.island.plots[0]
 assert.deepEqual([plot.name,plot.slot],['留白书屋','right'])
 assert.notEqual(plot.venueId,id)
 x.approve(newHome)
 x.engine.action('undo-build',{version:x.atlas().version})
 assert.deepEqual(x.atlas().islands[0].plots,[])
 assert.throws(()=>x.approve(move),{status:409})
})

test('Qworld · 口语中的片区和楼层属于对应建筑，局部不支持的变化不会意外覆盖整座岛',async()=>{
 const mixed=await sketch('新建一座主岸有书屋，北岸有两层咖啡馆，东湾再来间三层画室的岛。')
 assert.deepEqual(mixed.island.plots.map(p=>[p.kind,p.levels]),[['library',undefined],['cafe',2],['studio',3]])
 assert.deepEqual(mixed.island.plots.map(p=>p.slot.split('-').length===1?'main':p.slot.split('-')[0]),['main','north','east'])
 const base=island([building()])
 const spread=await sketch('在北岸建画室，东湾再加三层书屋。',base)
 assert.equal(spread.island.plots[2].levels,3)
 assert.equal(spread.island.plots[2].slot.startsWith('east-'),true)
 const multi=await sketch('把书屋迁到北岸，再加高一层。',base)
 assert.deepEqual(multi.island.plots,[{...base.plots[0],slot:'north-center',levels:2}])
 const named=await sketch('在主岸加一间书屋，叫「北岸四层」，不要刷成红色。',base)
 assert.equal(named.island.plots.find(p=>p.name==='北岸四层').slot,'right')
 await decline('只把北岸改成樱花。',mixed.island,/共用/)
 await decline('给这间书屋加层。',base,/层/)
 await decline('给北岸挂上串灯。',mixed.island,/共用/)
 for(const height of ['半','零','-2','2.8','七','100','3-5','两三']){
  await decline('把书屋改成'+height+'层。',base,/层/)
 }
})

test('Qworld · 一次说两件事，不重复造房，不把第二间的楼层套在第一间，失败不落下半份提案',async()=>{
 const book=building(),base=island([book])
 const both=await draw('给书屋加高一层，再在北岸加一座画室。',base)
 assert.equal(both.calls.length,2)
 const after=both.offer.island
 assert.deepEqual(after.plots,[{...book,levels:2},{...after.plots[1],slot:'north-center',kind:'studio'}])
 const twice=await sketch('把书屋移到东湾，再给北岸的画室加一层。',after)
 assert.deepEqual(twice.island.plots,[{...after.plots[1],levels:2},{...book,levels:2,slot:'east-center'}])
 const failed=await draw('把书屋移到东湾，再给北岸的灯塔加一层。',after)
 assert.equal(failed.invite,undefined)
 assert.deepEqual(failed.site.island,after)
 const row=await sketch('在北岸左、中、右各盖一间小屋。',base)
 assert.deepEqual(row.island.plots.map(p=>p.slot),['center','north-left','north-center','north-right'])
 const change=await sketch('把主岸的书屋和北岸的画室对调一下位置。',after)
 assert.deepEqual(change.island.plots,[{...after.plots[1],slot:'center'},{...book,slot:'north-center',levels:2}])
 await decline('把主岸书屋和东湾的画室交换位置。',after,/对调/)
 await decline('把主岸的石头和北岸的竹子交换位置。',after,/对调/)
 const plus=await sketch('在北岸和东湾各建一间二层画室。',base)
 assert.deepEqual(plus.island.plots.slice(1).map(p=>[p.slot.split('-')[0],p.kind,p.levels]),[['north','studio',2],['east','studio',2]])
})

test('Qworld · 保护邻居的口语约束先于自动对调，移到空地仍可行',async()=>{
 const a=building(),b=building({name:'杏林书屋',slot:'north-center'})
 const base=island([a,b]),copy=structuredClone(base)
 for(const end of ['其他不要改','别挪主岸的书屋','保留主岸书屋原位','其他不变','其余都别动']){
  const denied=await draw('把北岸的书屋搬到主岸中间，'+end+'。',base)
  assert.equal(denied.invite,undefined,end)
  assert.match(denied.output,/空位|挪动/,end)
  assert.deepEqual(denied.calls,[])
 }
 const changed=await sketch('把北岸的书屋搬到主岸右边，别挪主岸的书屋。',base)
 assert.deepEqual(changed.island.plots,[a,{...b,slot:'right'}])
 const local=await sketch('把北岸的书屋挪到左边，保留主岸和东湾的原状。',base)
 assert.deepEqual(local.island.plots,[a,{...b,slot:'north-left'}])
 const swap=await sketch('把北岸的书屋搬到主岸中间。',base)
 assert.deepEqual(swap.island.plots,[{...b,slot:'center'},{...a,slot:'north-center'}])
 assert.deepEqual(base,copy)
})

test('Qworld · 不混合两个移动目标，原地新建跟随移动前的位置，失败只留下原图',async()=>{
 const a=building(),b=building({name:'杏林书屋',slot:'north-center',levels:2})
 const base=island([a,b]),copy=structuredClone(base)
 for(const message of [
  '把主岸书屋移到左边，北岸书屋移到右边。',
  '把主岸书屋移到左边北岸书屋移到右边。',
  '把主岸书屋移到左边，北岸的书屋改成三层。',
  '把主岸书屋移到左边、北岸书屋移到右边。',
  '把主岸书屋搬到东湾右边，北岸的书屋移到左边。',
  '把主岸书屋搬到北岸中间，在原地加一间画室。',
  '把主岸书屋移到北岸左边，东湾原处再加一间画室。',
  '把主岸书屋移到北岸左边，原处再建两间画室。'
 ]){
  const refused=await draw(message,base)
  assert.equal(refused.invite,undefined,message)
  assert.match(refused.output,/分两步/,message)
  assert.deepEqual(refused.site.island,copy)
 }
 const both=await sketch('把主岸书屋移到左边，再把北岸书屋移到右边。',base)
 assert.deepEqual(both.island.plots,[{...a,slot:'left'},{...b,slot:'north-right'}])
 for(const message of [
  '把书屋移到北岸左边，在原地加一间画室。',
  '把书屋移到北岸左边在原地建一间画室。',
  '把主岸书屋搬到北岸左边，原处再建一间画室。'
 ]){
  const {island:next}=await sketch(message,base)
  assert.equal(next.plots.length,3)
  const [studio,moved,untouched]=next.plots
  assert.deepEqual([studio.slot,studio.kind],['center','studio'])
  assert.notEqual(studio.venueId,a.venueId)
  assert.deepEqual(moved,{...a,slot:'north-left'})
  assert.deepEqual(untouched,b)
 }
 const north=await sketch('把北岸的书屋搬到东湾，原地加一间画室。',base)
 assert.deepEqual(north.island.plots,[a,{...north.island.plots[1],slot:'north-center',kind:'studio'},{...b,slot:'east-center'}])
 const legacy=island([lot()])
 const updated=await sketch('把书屋移到北岸左边，在原地加一间画室。',legacy)
 assert.deepEqual(updated.island.plots.map(p=>[p.kind,p.slot]),[['studio','center'],['library','north-left']])
 assert.deepEqual(legacy.plots,[lot()])
 assert.deepEqual(base,copy)
})

test('Qworld · 通用招牌不能抢走所在岸的改建或拆除，精确引号和指定片区可跨岸',async()=>{
 const a=building({name:'书屋'}),b=building({name:'听风书屋',slot:'north-center'})
 const base=island([a,b]),north={region:'north',slot:b.slot}
 for(const message of ['给这里的书屋加一层。','把这间书屋变成二层。','把书屋改成两层。','给北岸书屋加一层。']){
  const next=await sketch(message,base,north)
  assert.deepEqual(next.island.plots,[a,{...b,levels:2}],message)
 }
 for(const message of ['拆掉书屋。','拆掉这里的书屋。','拆掉这间书屋。']){
  const next=await sketch(message,base,north)
  assert.deepEqual(next.island.plots,[a],message)
 }
 for(const message of ['把「书屋」改成二层。','把主岸的书屋改成二层。']){
  const next=await sketch(message,base,north)
  assert.deepEqual(next.island.plots,[{...a,levels:2},b],message)
 }
 assert.deepEqual((await sketch('拆掉「书屋」。',base,north)).island.plots,[b])
 await decline('把这里的「书屋」改成二层。',base,/哪一处/,north)
 await decline('拆掉这里的「书屋」。',base,/没找到/,north)
 await decline('把北岸右边的听风书屋移到主岸。',base,/哪一处/,north)
 const garden=building({slot:'north-left',kind:'garden',name:'花庭'})
 await decline('拆掉书屋。',island([a,garden]),/没找到/,{region:'north'})
 const other=building({name:'秋林',slot:'north-right'})
 const two=island([a,b,other])
 await decline('拆掉书屋。',two,/没找到/,{region:'north'})
 assert.deepEqual((await sketch('拆掉这间书屋。',two,north)).island.plots,[a,other])
})

test('Qworld · 另一座岛的通用招牌也不会接管这里的建设或删除',async t=>{
 const x=harness(t)
 const remote=island([building({name:'书屋'})],'白露岛')
 const local=island([building()])
 for(const i of [remote,local])x.engine.applyBuild({island:i,remove:false,version:x.atlas().version})
 const shore=local.id
 for(const message of ['把书屋改成三层。','拆掉书屋。','在北岸建一间书屋。']){
  const frame=await x.talk.speak({message,shore})
  assert.equal(frame.offer?.island?.id,local.id,message)
 }
 const targeted=await x.talk.speak({message:'把「书屋」改成三层。',shore})
 assert.equal(targeted.offer.island.id,remote.id)
 assert.deepEqual(x.atlas().islands,[remote,local])
})
