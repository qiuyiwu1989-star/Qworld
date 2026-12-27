import test from 'node:test'
import assert from 'node:assert/strict'
import {setImmediate as tick} from 'node:timers/promises'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {createLibrary} from '../src/library/index.js'
import {createEngine} from '../src/runtime/engine.js'
import {backup,inspectBackup,validate,openStore} from '../src/runtime/store.js'
import {measure} from '../src/progress/stats.js'
import {dayKey} from '../src/shared/catalog.js'

const draft={title:'给小岛写一段导览',goal:'能指出读书会的位置',context:'顺着岸边走。',owner:'claude',output:'  往前走就是书屋。\n',sources:[]}
const done={usage:[{input:47,output:12}],stopped:false}
const pair={provider:'codex',type:'task',owner:'kimi-code',team:['kimi-code'],skill:'write',pair:'',demo:true,title:'借书题',goal:'说清假设'}
function lab(t,path=':memory:'){
 const library=createLibrary([{id:'shore',kind:'书章',title:'沿岸导览',source:'合成练习',summary:'书屋坐落在东岸。',text:'书屋的读书会在东岸，每周六开放。',url:'https://qiuyiwu.com/example'}])
 const store=openStore(path),requests=[]
 const engine=createEngine({store,library,providers:['qwen','codex'].map(name=>({name,ready:true})),model:async(name,prompt)=>{
  requests.push({name,prompt})
  return {text:'合成改稿，走到东岸就是书屋。',usage:{input:10,output:6,usd:0}}
 }})
 let closed=false
 function close(){
  if(closed)return
  closed=true
  engine.shutdown()
  try{validate(store.state)}finally{store.close()}
 }
 t.after(close)
 const {beginIsland:begin,finishIsland:finish,keepIsland:keep,getState:state,action:act}=engine
 function completed(){const key=begin();finish(key,done);return key}
 const settings=values=>act('settings',{values})
 const snapshot=()=>backup(store.state)
 const restore=b=>act('restore',{backup:b,revision:state().revision,digest:b.digest})
 return {begin,finish,keep,state,act,engine,completed,settings,requests,library,store,close,snapshot,restore}
}
async function settle(x,id){
 for(let i=0;i<60;i++){
  const j=x.state().jobs.find(j=>j.id===id)
  if(!['queued','running'].includes(j.status))return j
  await tick()
 }
 assert.fail('模拟改稿未返回')
}

test('服务端凭据与可见编号分离，任何浏览器 action 都不能领取、伪造或兑换原稿',t=>{
 const x=lab(t)
 const token=x.begin()
 assert.match(token,/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/)
 const row=x.state().islandUsage[0]
 assert.notEqual(token,row.id)
 for(const kind of ['beginIsland','finishIsland','keepIsland'])assert.throws(()=>x.act(kind,{token,...draft,...done}),/不支持/)
 assert.throws(()=>x.finish(row.id,done),/失效/)
 assert.throws(()=>x.keep(token,draft),/尚未完成/)
 assert.throws(()=>x.act('submit',{...draft,skill:'write',provider:'qwen',confirmation:token}),/重新预览/)
 const result={usage:[{input:1,output:3},{input:5,output:0},{input:8,output:5}],stopped:false,question:draft.title,answer:draft.output}
 x.finish(token,result)
 result.usage[0].input=99
 assert.equal(x.state().islandUsage[0].usage[0].input,1)
 assert.throws(()=>x.finish(token,done),/已结束/)
 assert.throws(()=>x.keep(row.id,draft),/失效/)
 assert.equal(x.state().islandCalls,1)
 assert.equal(x.state().calls,0)
 assert.equal(x.state().events.length+x.state().jobs.length+x.requests.length,0)
 const saved=JSON.stringify([x.state(),x.snapshot()])
 for(const secret of [token,draft.title,draft.context,draft.output.trim()])assert.ok(!saved.includes(secret))
 const other=lab(t)
 assert.throws(()=>other.keep(token,draft),/失效/)
})
test('限额按轮预占，失败和取消照计；与同题两次额度、普通模型计数互不挤占',async t=>{
 const x=lab(t)
 assert.equal(x.state().settings.islandLimit,40)
 assert.equal(x.state().islandCalls,0)
 for(const n of [-1,201,1.2,'20',null])assert.throws(()=>x.settings({islandLimit:n}),/上限/)
 x.settings({limit:2,islandLimit:200})
 x.settings({islandLimit:2})
 const a=x.begin(),b=x.begin()
 assert.equal(x.state().islandCalls,2)
 assert.throws(()=>x.begin(),/已达上限/)
 x.finish(a,{usage:[],stopped:true})
 x.finish(b,{...done,stopped:true})
 assert.throws(()=>x.keep(a,draft),/失效/)
 assert.throws(()=>x.keep(b,draft),/失效/)
 assert.deepEqual(x.state().islandUsage.map(r=>[r.stopped,r.usage.length]),[[true,0],[true,1]])
 assert.equal(x.state().islandCalls,2)
 assert.equal(x.state().calls,0)
 assert.ok(x.act('preview',pair).key)
 x.settings({limit:1,islandLimit:3})
 const request={type:'chat',owner:'fande',title:'合成对话',provider:'qwen'}
 const id=x.act('submit',{...request,confirmation:x.act('preview',request).key}).id
 assert.equal((await settle(x,id)).status,'ready')
 assert.throws(()=>x.act('preview',request),/上限不足/)
 const final=x.completed()
 assert.throws(()=>x.begin(),/已达上限/)
 assert.ok(x.keep(final,draft).id)
 assert.equal(x.state().calls,1)
 assert.equal(x.state().islandCalls,3)
 assert.equal(x.requests.length,1)
})
test('记账日取实际开始日，跨午夜的结束不会占用下一天',t=>{
 let current=+new Date(2026,9,2,23,59,58)
 t.mock.method(Date,'now',()=>current)
 const x=lab(t)
 x.settings({islandLimit:1})
 const key=x.begin(),yesterday=dayKey()
 current+=4000
 x.finish(key,done)
 assert.equal(x.state().islandUsage[0].day,yesterday)
 assert.equal(x.state().islandCalls,0)
 x.keep(key,draft)
 x.completed()
 assert.equal(x.state().islandCalls,1)
 assert.equal(x.state().islandUsage.length,2)
})
test('用量只允许最多三条非负整数，异常统计不会入库或放行收稿',t=>{
 const x=lab(t)
 const token=x.begin()
 for(const usage of [null,[],Array(4).fill({input:1,output:2}),[{input:-1,output:1}],[{input:2.5,output:2}],[{input:3}], [{input:1,output:2,text:'隐私'}],[{input:1,output:Number.MAX_SAFE_INTEGER+1}]]){
  assert.throws(()=>x.finish(token,{usage,stopped:false}))
 }
 assert.throws(()=>x.finish(token,{...done,stopped:'no'}))
 assert.throws(()=>x.keep(token,draft))
 assert.equal(x.state().islandCalls,1)
 assert.deepEqual(x.state().islandUsage[0].usage,[])
 x.finish(token,{stopped:true,usage:[]})
 assert.ok(x.state().islandUsage[0].stopped)
 assert.equal(x.state().jobs.length+x.requests.length,0)
})
test('仅完成后 30 分钟可以保留一次；保留原稿不会补发、自动采纳或重复计量',t=>{
 let current=Date.now()
 t.mock.method(Date,'now',()=>current)
 const x=lab(t),first=x.completed(),second=x.begin()
 current+=1000
 x.finish(second,done)
 current+=30*60*1000-1000
 assert.throws(()=>x.keep(first,draft),/失效/)
 const {id}=x.keep(second,draft)
 assert.throws(()=>x.keep(second,draft),/失效/)
 const j=x.state().jobs[0],v=j.versions[0]
 assert.equal(j.id,id)
 assert.deepEqual([j.type,j.skill,j.owner,j.provider,j.trial,j.demo,j.status],['task','write','claude','qwen',false,false,'ready'])
 assert.equal(v.output,draft.output)
 assert.equal(v.brief.context,draft.context)
 assert.deepEqual(v.steps.map(a=>[a.actor,a.tool,a.output]),[['claude','本机千问',draft.output]])
 assert.equal(x.state().islandUsage[1].job,id)
 const stats=measure(x.state()).current
 assert.deepEqual([stats.created.length,stats.delivered.length,stats.accepted.length],[1,1,0])
 assert.equal(x.state().calls+x.requests.length,0)
 assert.equal(inspectBackup(x.snapshot()).jobs,1)
})
test('资料逐条核验，真实分工顺序不变；支持本人验收、撤回、独立预览后再改稿',async t=>{
 const x=lab(t),key=x.completed()
 const citation=x.library.cite('shore','读书会')
 const output='往东走，周六在这里读书。[1]'
 const contributions=[
  {actor:'fande',tool:'本机书架',output:'找到了沿岸导览。'},
  {actor:'fande',tool:'摘录核对',output:'确认东岸位置。'},
  {actor:'claude',tool:'本机千问',output}
 ]
 const {id}=x.keep(key,{...draft,sources:[citation],output,contributions})
 const job=()=>x.state().jobs.find(j=>j.id===id)
 const first=job().versions[0]
 assert.deepEqual(job().team,['claude','fande'])
 assert.deepEqual(job().sourceIds,['shore'])
 assert.deepEqual(first.sources,[citation])
 assert.deepEqual(first.steps.map(({actor,tool,output})=>({actor,tool,output})),contributions)
 citation.excerpt='改变调用方的对象'
 contributions[0].output='改写'
 assert.equal(x.library.verify(first.sources[0]),true)
 assert.equal(first.steps[0].output,'找到了沿岸导览。')
 assert.equal(x.state().calls+x.requests.length,0)
 x.act('decision',{id,n:1,status:'ready',action:'accepted'})
 const stats=measure(x.state()).current
 assert.equal(stats.accepted.length,1)
 assert.equal(stats.teams.length,1)
 assert.equal(stats.teamChannels.length,0)
 x.act('decision',{id,n:1,status:'accepted',action:'reopen',note:'请加入方向说明。'})
 assert.equal(job().status,'changes')
 const request={id,n:1,status:'changes',feedback:'补充方向和时间。'}
 assert.throws(()=>x.act('submit',request),/重新预览/)
 const preview=x.act('preview',request)
 assert.equal(preview.provider,'qwen')
 assert.equal(preview.prompts.length,2)
 assert.equal(x.requests.length,0)
 x.act('submit',{...request,confirmation:preview.key})
 const next=await settle(x,id)
 assert.equal(next.status,'ready')
 assert.deepEqual(next.versions.map(v=>v.status),['changes','ready'])
 assert.equal(next.versions[0].output,output)
 assert.deepEqual(x.requests,preview.prompts.map(p=>({name:'qwen',prompt:p.prompt})))
 assert.equal(x.state().calls,2)
 assert.equal(x.state().islandCalls,1)
 assert.equal(inspectBackup(x.snapshot()).jobs,1)
})
test('拒绝伪造来源、无凭据编号、假岗位与超限原稿，失败不会污染手帐',t=>{
 const x=lab(t),key=x.completed(),a=x.library.cite('shore')
 const fake=x.act('guest',{name:'临时席',role:'候选',goal:'核实线索'})
 const step={actor:draft.owner,tool:'本机千问',output:draft.output}
 for(const change of [
  {sources:[{...a,excerpt:'编造的内容'}]},{sources:[{...a,url:'https://invalid.example/'}]},
  {sources:[a,a]},{sources:[null]},{sources:null},{sources:Array(9).fill(a)},
  {sources:[a],output:'没有第二个出处。[2]'},{output:'假引用[1]'},
  {owner:'unknown'},{owner:fake.id},{output:'   '},{title:'x'.repeat(221)},{context:'x'.repeat(16001)},{goal:'x'.repeat(801)},
  {contributions:[]},{contributions:[{...step,actor:'fande'}]},{contributions:[step,{...step,actor:fake.id}]},
  {contributions:[{...step,tool:' '}]},{contributions:[{...step,output:''}]}
 ]){
  assert.throws(()=>x.keep(key,{...draft,...change}))
 }
 assert.equal(x.state().jobs.length+x.state().calls+x.requests.length,0)
 assert.equal(x.state().islandUsage[0].job,undefined)
 x.keep(key,{...draft,context:'x'.repeat(16000),goal:'x'.repeat(800),title:'x'.repeat(220),status:'accepted',provider:'codex',trial:true,demo:true})
 const j=x.state().jobs[0]
 assert.deepEqual([j.status,j.provider,j.trial,j.demo,j.context.length],['ready','qwen',false,false,16000])
})
for(const [off,on] of [[{paused:true},{paused:false}],[{limit:0},{limit:8}],[{islandLimit:0},{islandLimit:40}]]){
 test('停用 '+Object.keys(off)[0]+' 时拒绝新对话，过往和在途凭据在恢复后也不能收稿',t=>{
  const x=lab(t)
  const before=x.completed(),pending=x.begin()
  x.settings(off)
  assert.throws(()=>x.begin(),/暂停|关闭/)
  assert.throws(()=>x.keep(before,draft),/失效/)
  x.settings(on)
  x.finish(pending,done)
  assert.ok(x.state().islandUsage.at(-1).stopped)
  assert.throws(()=>x.keep(before,draft))
  assert.throws(()=>x.keep(pending,draft))
  assert.equal(x.state().islandCalls,2)
  assert.ok(x.keep(x.completed(),draft).id)
 })
}
test('旧备份恢复、回滚和直接恢复都不能重置真实次数、限额或复活旧凭据',t=>{
 const x=lab(t)
 const legacy=x.snapshot().state
 delete legacy.islandUsage
 delete legacy.settings.islandLimit
 const old=backup(legacy)
 assert.equal(inspectBackup(old).jobs,0)
 assert.equal(old.state.islandUsage,undefined)
 x.settings({limit:3,islandLimit:7})
 const key=x.completed()
 x.keep(key,draft)
 const unused=x.completed(),pending=x.begin()
 x.restore(old)
 assert.equal(x.state().jobs.length,0)
 assert.equal(x.state().islandCalls,3)
 assert.equal(x.state().settings.islandLimit,7)
 assert.equal(x.state().settings.limit,3)
 assert.ok(x.state().islandUsage[2].stopped)
 assert.ok(x.state().settings.paused)
 x.settings({paused:false})
 assert.throws(()=>x.finish(pending,done),/失效/)
 assert.throws(()=>x.keep(unused,draft),/失效/)
 const after=x.completed()
 const rollback=x.act('rollbackInfo',{})
 x.act('rollback',{digest:rollback.digest,revision:x.state().revision})
 assert.equal(x.state().jobs[0].versions[0].output,draft.output)
 assert.equal(x.state().islandCalls,4)
 x.settings({paused:false})
 assert.throws(()=>x.keep(after,draft),/失效/)
 const late=x.completed()
 x.store.restore(old,x.state().revision)
 x.settings({paused:false})
 assert.throws(()=>x.keep(late,draft),/失效/)
 assert.equal(x.state().islandCalls,5)
})
test('备份不得夹带原文、重复记录或虚构模型用量',t=>{
 const x=lab(t)
 x.completed()
 for(const patch of [
  {question:'不要写入'},{day:'不是日期'},{stopped:'yes'}, {usage:[]},
  {usage:[{input:1,output:2,text:'不要写入'}]},{usage:[{input:-1,output:2}]},
  {usage:Array(4).fill({input:1,output:1})},{job:'伪造标记',stopped:true}
 ]){
  const state=x.snapshot().state
  Object.assign(state.islandUsage[0],patch)
  assert.throws(()=>inspectBackup(backup(state)))
 }
 const state=x.snapshot().state
 state.islandUsage.push({...state.islandUsage[0]})
 assert.throws(()=>inspectBackup(backup(state)))
})
test('临时库升级与重开保留次数，未结束的轮次转为已停止，不再允许旧凭据收稿',t=>{
 const folder=mkdtempSync(join(tmpdir(),'yi-island-'))
 const path=join(folder,'journal.sqlite')
 try{
  const legacy=lab(t,path)
  legacy.store.edit(s=>{delete s.settings.islandLimit;delete s.islandUsage})
  legacy.close()
  const x=lab(t,path)
  assert.equal(x.state().settings.islandLimit,40)
  assert.equal(x.state().islandCalls,0)
  const key=x.completed(),active=x.begin()
  x.close()
  assert.throws(()=>x.begin(),/停止/)
  assert.throws(()=>x.keep(key,draft),/失效/)
  const y=lab(t,path)
  assert.equal(y.state().islandCalls,2)
  assert.deepEqual(y.state().islandUsage.map(r=>r.stopped),[false,true])
  assert.throws(()=>y.finish(active,done),/失效/)
  assert.throws(()=>y.keep(key,draft),/失效/)
  assert.equal(y.state().jobs.length+y.requests.length,0)
  y.close()
 }finally{rmSync(folder,{recursive:true,force:true})}
})
