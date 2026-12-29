import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {actions,biomes,colors,islandLimit,kinds,slots,validName} from '../src/shared/atlas.js'
import {roster} from '../src/shared/catalog.js'
import {createEngine} from '../src/runtime/engine.js'
import {openStore,backup,inspectBackup,validate,fresh} from '../src/runtime/store.js'

const plot=(extra={})=>({slot:'center',name:'潮声屋',kind:'cottage',color:'blue',action:'talk',host:'claude',...extra})
const isle=(name='栖云岛',extra={})=>({id:randomUUID(),name,biome:'coast',seed:1,plots:[plot()],...extra})
const request=(island,version=0,remove=false)=>({version,island,remove})
const empty={version:0,islands:[],undo:null}
function database(t){
 const folder=mkdtempSync(join(tmpdir(),'yiverse-atlas-test-'))
 t.after(()=>rmSync(folder,{recursive:true,force:true}))
 return join(folder,'isolated.sqlite')
}
function setup(t,path=':memory:'){
 const store=openStore(path),notified=[]
 const engine=createEngine({store,providers:[],model:async()=>assert.fail('建造不可派发模型任务'),notify:n=>notified.push(n)})
 const state=()=>engine.getState(),atlas=()=>state().atlas,act=(kind,data)=>engine.action(kind,data)
 const apply=(a,remove=false)=>engine.applyBuild(request(a,atlas().version,remove))
 const undo=()=>act('undo-build',{version:atlas().version})
 const settings=values=>act('settings',{values})
 const restore=b=>act('restore',{backup:b,digest:b.digest,revision:store.state.revision})
 const snapshot=()=>backup(store.state)
 function rejected(fn,error={status:400}){
  const before=snapshot(),count=notified.length
  assert.throws(fn,error)
  assert.equal(snapshot().digest,before.digest,'拒绝请求不得改变存档')
  assert.equal(notified.length,count,'拒绝请求不得广播更新')
 }
 let closed=false
 function close(){
  if(closed)return
  closed=true
  try{assert.equal(inspectBackup(snapshot()).islands,atlas().islands.length)}
  finally{engine.shutdown();store.close()}
 }
 t.after(close)
 return {store,engine,state,atlas,act,apply,undo,settings,restore,snapshot,rejected,notified,close}
}

test('地形、场所、互动均有固定范围，名称只可用中英数字与内部间隔符',()=>{
 assert.equal(islandLimit,12)
 assert.deepEqual(biomes,['coast','forest','blossom','autumn','snow','night'])
 assert.deepEqual(slots,['left','center','right','north-left','north-center','north-right','east-left','east-center','east-right'])
 assert.deepEqual(kinds,['cottage','library','cafe','studio','workshop','lighthouse','garden','stage','observatory'])
 assert.deepEqual(colors,['blue','mint','coral','honey','violet','rose'])
 assert.deepEqual(actions,['meet','library','diary','exhibits','progress','skills','compose','memory','timeline','talk'])
 for(const name of ['云','阿尔法·7','海风 2','Qiu-2026','〇号岛','汉'.repeat(12),'𠀀'.repeat(12)])assert.equal(validName(name),true,name)
 for(const name of ['',null,{},1,[],false,'-',' ·',' aa','aa ','·东','自-','a  b','a· b','a--b','汉'.repeat(13),'𠀀'.repeat(13),
  '桥\n','a\tb','\u202e反向','岛\u200b名','避/风','<a>','邮局|外发','javascript:','https://a','🌸岛'])assert.equal(validName(name),false,String(name))
})
test('未建造时旧存档不增加字段，普通接口不能代替对话审批写入岛屿',t=>{
 const x=setup(t),old=x.snapshot()
 assert.deepEqual(x.atlas(),empty)
 x.atlas().islands.push(isle())
 assert.deepEqual(x.atlas(),empty)
 assert.equal(Object.hasOwn(x.store.state,'atlas'),false)
 assert.equal(inspectBackup(old).islands,0)
 for(const key of ['build','applyBuild','apply-build','atlas'])x.rejected(()=>x.act(key,request(isle())),{status:404})
 x.rejected(()=>x.settings({atlas:empty}))
 x.rejected(x.undo,{status:409})
 x.settings({weather:'rain'})
 x.restore(old)
 assert.equal(Object.hasOwn(x.store.state,'atlas'),false)
 assert.equal(backup(old.state).digest,old.digest)
 assert.deepEqual(x.atlas(),empty)
})
test('建造与撤销返回版本和真实去留，不持有提案或读取结果引用，事件不泄漏岛名',t=>{
 const x=setup(t),a=isle(),original=structuredClone(a)
 assert.deepEqual(x.apply(a),{id:a.id,version:1,removed:false})
 a.name='外部篡改'
 a.plots[0].action='progress'
 const view=x.atlas()
 assert.equal(view.undo.label,'建成栖云岛')
 view.undo.label='篡改'
 view.islands[0].plots.length=0
 assert.deepEqual(x.atlas().islands,[original])
 assert.equal(x.atlas().undo.label,'建成栖云岛')
 assert.deepEqual(x.undo(),{id:a.id,version:2,removed:true})
 assert.deepEqual(x.atlas(),{...empty,version:2})
 x.rejected(x.undo,{status:409})
 assert.deepEqual(x.notified,[1,2])
 const s=x.state()
 assert.deepEqual(s.events.map(r=>r.kind),['undo-build','build'])
 assert.doesNotMatch(JSON.stringify(x.snapshot()),/栖云岛|潮声屋/)
 assert.equal(s.calls+s.islandCalls+s.jobs.length+s.memories.length,0)
})
test('改建和改名保持同一座岛，只能撤销最近一次，其他岛和设置保持原样',t=>{
 const x=setup(t),a=isle(),b=isle('山谷',{plots:[]})
 x.apply(a);x.apply(b)
 const edited={...a,name:'听雨',seed:2147483647,biome:'night',plots:[plot({slot:'left',name:'阁楼',kind:'library',host:'fande',action:'library'})]}
 assert.deepEqual(x.apply(edited),{id:a.id,version:3,removed:false})
 assert.deepEqual(x.atlas().islands,[edited,b])
 assert.equal(x.atlas().undo.label,'改建听雨')
 x.atlas().undo.before.plots[0].name='外部修改'
 x.settings({weather:'snow'})
 assert.deepEqual(x.undo(),{id:a.id,version:4,removed:false})
 assert.deepEqual(x.atlas(),{islands:[a,b],version:4,undo:null})
 assert.equal(x.state().settings.weather,'snow')
 x.rejected(x.undo,{status:409})
})
test('移除核对整座岛，撤销恢复中间位置，过期版本、重复确认和无变化请求均不写入',t=>{
 const x=setup(t),a=isle('南'),b=isle('中'),c=isle('北')
 x.apply(a);x.apply(b);x.apply(c)
 const stale={status:409}
 x.rejected(()=>x.apply(b),stale)
 x.rejected(()=>x.apply({...b,seed:2},true),stale)
 x.rejected(()=>x.apply({...b,plots:[plot({host:'fande'})]},true),stale)
 x.rejected(()=>x.apply(isle(b.name),true),stale)
 const remove=request(b,3,true)
 assert.deepEqual(x.engine.applyBuild(remove),{id:b.id,version:4,removed:true})
 assert.equal(x.atlas().undo.label,'移除中')
 assert.deepEqual(x.atlas().islands,[a,c])
 x.rejected(()=>x.engine.applyBuild(remove),stale)
 x.rejected(()=>x.act('undo-build',{version:3}),stale)
 x.rejected(()=>x.engine.applyBuild(request({...a,name:'新南'},3)),stale)
 assert.deepEqual(x.undo(),{id:b.id,version:5,removed:false})
 assert.deepEqual(x.atlas().islands,[a,b,c])
 x.rejected(()=>x.engine.applyBuild(remove),stale)
 x.rejected(()=>x.act('undo-build',{version:4}),stale)
})
test('暂停或撤权后不能建造、改建或移除，本人仍可撤销；关闭后拒绝所有新写入',t=>{
 const x=setup(t),a=isle()
 for(const [off,on] of [[{paused:true},{paused:false}],[{limit:0},{limit:8}],[{islandLimit:0},{islandLimit:40}]]){
  x.apply(a)
  x.settings(off)
  for(const fn of [()=>x.apply(isle('别岛')),()=>x.apply({...a,seed:2}),()=>x.apply(a,true)])x.rejected(fn,{status:409})
  assert.equal(x.undo().removed,true)
  x.settings(on)
 }
 x.apply(a)
 x.engine.shutdown()
 x.rejected(x.undo,{status:409})
 x.rejected(()=>x.apply(a,true),{status:409})
})
test('建造和撤销只接受约定参数，不能注入替换快照或把错误类型当成布尔值',t=>{
 const x=setup(t),a=isle()
 for(const b of [null,{},[request(a)],{version:0,island:a},{version:0,remove:false},request(a,0,1),request(a,0,'false'),
  {...request(a),settings:{paused:false}},{...request(a),undo:{}},...[-1,.5,'0',null,true,Number.MAX_SAFE_INTEGER+1].map(v=>request(a,v))])
  x.rejected(()=>x.engine.applyBuild(b))
 x.apply(a)
 for(const b of [{},{version:'1'},{version:1,id:a.id},{version:1,before:a},{version:1,islands:[]},{version:1,remove:false}])
  x.rejected(()=>x.act('undo-build',b))
})
test('提案与导入共用严格结构校验，拒绝额外数据、越权互动、虚假岗位和不安全名称',t=>{
 const x=setup(t),a=isle()
 const badIslands=[
  null,{},[],{...a,id:'not-a-uuid'},{...a,id:'00000000-0000-0000-0000-000000000000'},
  {...a,prompt:'不应保存'}, {...a,biome:'tropical'}, {...a,plots:null}, {...a,plots:{}},
  ...[0,-1,.5,'1',2147483648,NaN,Infinity].map(seed=>({...a,seed})),
  ...['','\u202e隐藏','中'.repeat(13),'<script>','空 白 '].map(name=>({...a,name})),
  ...[null,{},plot({action:'restore'}),plot({color:'red'}),plot({kind:'html'}),plot({slot:'back'}),
   plot({host:'owner'}),plot({host:'guest-'+randomUUID()}),plot({url:'https://example.invalid'}),
   plot({name:'../输入'}),plot({action:['talk']}),plot({name:'灯'.repeat(13)})].map(p=>({...a,plots:[p]})),
  {...a,plots:[plot(),plot({name:'另一个位置'})]},
  {...a,plots:[plot({name:'Coffee'}),plot({name:'coffee',slot:'right'})]},
  {...a,plots:Array.from({length:4},(_,i)=>plot({name:String(i)}))}
 ]
 for(const invalid of badIslands){
  x.rejected(()=>x.apply(invalid))
  const s=fresh()
  s.atlas={version:1,islands:[invalid],undo:null}
  assert.throws(()=>inspectBackup(backup(s)),{status:400})
 }
 assert.deepEqual(x.atlas(),empty)
})
test('十二座岛、三个片区九个位置和全部互动均可用，满额仍能改建、移除和撤销',t=>{
 const x=setup(t),created=[]
 const pick=(items,i)=>items[i%items.length]
 for(let i=0;i<islandLimit;i++){
  const plots=slots.map((slot,p)=>plot({slot,venueId:randomUUID(),name:'屋'+p,kind:pick(kinds,i+p),host:pick(roster,i+p).id,
   action:pick(actions,i+p),color:pick(colors,i+p)}))
  const island=isle('Hill '+i,{seed:i+1,biome:pick(biomes,i),plots})
  created.push(island)
  x.apply(island)
  if(!i)x.rejected(()=>x.apply(isle('hill 0')),/重名/)
 }
 assert.equal(inspectBackup(x.snapshot()).islands,12)
 x.rejected(()=>x.apply(isle('溢出')),/最多/)
 x.rejected(()=>x.apply({...created[2],name:'HILL 0'}),/重名/)
 x.apply({...created[2],plots:[]})
 x.undo()
 assert.deepEqual(x.atlas().islands,created)
 x.apply(created[11],true)
 x.undo()
 assert.deepEqual(x.atlas().islands,created)
})
test('伪造群岛或撤销记录即使重新计算完整性摘要，也不能导入或破坏原存档',t=>{
 const x=setup(t),a=isle('东'),b=isle('西')
 x.apply(a);x.apply(b);x.apply(a,true)
 const corrupt=[
  s=>s.atlas=null,s=>s.atlas.extra='禁止',s=>s.atlas.version=-1,s=>s.atlas.version=.5,s=>s.atlas.version=0,
  s=>s.atlas.version=Number.MAX_SAFE_INTEGER+1,s=>s.atlas.islands.push({...b,name:'异名同编号'}),
  s=>s.atlas.islands.push(isle('西')),s=>s.atlas.islands=Array.from({length:13},(_,i)=>isle('岛'+i)),
  s=>delete s.atlas.undo,s=>s.atlas.undo.before=null,s=>s.atlas.undo.index=3,s=>s.atlas.undo.label='伪造',
  s=>s.atlas.undo.before.plots[0].action='submit',s=>s.atlas.undo.id=randomUUID(),s=>s.atlas.undo.backup={},
  s=>{s.atlas.undo.before.name='西';s.atlas.undo.label='移除西'},
  s=>s.atlas.islands.push(...Array.from({length:11},(_,i)=>isle('岛'+i)))
 ]
 for(const mutate of corrupt){
  const bad=x.snapshot().state
  mutate(bad)
  const archive=backup(bad)
  assert.throws(()=>validate(bad),{status:400})
  assert.throws(()=>inspectBackup(archive),{status:400})
  x.rejected(()=>x.restore(archive))
 }
 assert.equal(x.store.hasRollback,false)
 assert.equal(x.undo().id,a.id)
})
test('恢复旧版备份和回退均使先前版本失效，保留原备份与本机对话计数',t=>{
 const x=setup(t),old=x.snapshot(),a=isle()
 delete old.state.settings.islandLimit
 delete old.state.islandUsage
 const legacy=backup(old.state)
 const token=x.engine.beginIsland()
 x.engine.finishIsland(token,{usage:[{input:10,output:4}],stopped:false})
 x.settings({islandLimit:2})
 x.apply(a)
 const before=x.snapshot()
 x.restore(legacy)
 assert.equal(x.state().settings.paused,true)
 assert.equal(x.state().settings.islandLimit,2)
 assert.equal(x.state().islandCalls,1)
 assert.deepEqual(x.atlas(),{...empty,version:2})
 assert.equal(Object.hasOwn(legacy.state,'atlas'),false)
 assert.equal(inspectBackup(legacy).islands,0)
 const info=x.act('rollbackInfo',{})
 assert.equal(info.digest,before.digest)
 assert.equal(info.islands,1)
 x.act('rollback',{revision:x.state().revision,digest:info.digest})
 assert.equal(x.atlas().version,3)
 assert.deepEqual(x.atlas().islands,[a])
 x.settings({paused:false})
 x.rejected(()=>x.engine.applyBuild(request(a,1,true)),{status:409})
 x.rejected(()=>x.act('undo-build',{version:1}),{status:409})
 assert.deepEqual(x.undo(),{id:a.id,version:4,removed:true})
 assert.equal(x.state().islandCalls,1)
})
test('另一份备份的版本较高时，恢复后高于两个版本，可在暂停状态撤销误删',t=>{
 const source=setup(t),target=setup(t),a=isle('东'),b=isle('西')
 source.apply(a);source.apply(b);source.apply(a,true)
 const snapshot=source.snapshot()
 target.apply(isle('旧岛'))
 target.restore(snapshot)
 assert.equal(target.atlas().version,4)
 assert.equal(target.state().settings.paused,true)
 assert.deepEqual(target.undo(),{id:a.id,version:5,removed:false})
 assert.deepEqual(target.atlas().islands,[a,b])
 assert.equal(snapshot.state.atlas.version,3)
 assert.equal(inspectBackup(snapshot).islands,1)
})
test('隔离数据库重启后能撤销，第二个实例不能用旧版本覆盖新岛',t=>{
 const path=database(t),x=setup(t,path),second=setup(t,path),a=isle()
 x.apply(a)
 second.rejected(()=>second.apply(isle('竞争者')),{status:409})
 second.close()
 x.close()
 const reopened=setup(t,path)
 assert.deepEqual(reopened.atlas().islands,[a])
 assert.equal(reopened.undo().removed,true)
 reopened.close()
 const final=setup(t,path)
 assert.deepEqual(final.atlas(),{...empty,version:2})
 final.rejected(final.undo,{status:409})
})
