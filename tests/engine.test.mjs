import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {setTimeout as wait} from 'node:timers/promises'
import {openStore,backup,inspectBackup,validate} from '../src/runtime/store.js'
import {createEngine} from '../src/runtime/engine.js'
import {createLibrary} from '../src/library/index.js'
import {checkData,compare,notes,boundary,audit,verifyEvidence} from '../src/runtime/work.js'
import {skill,latest,stats} from '../src/shared/catalog.js'
import {serve} from '../server.mjs'
const library=createLibrary(JSON.parse(fs.readFileSync('local/library.json')))
const providers=[{name:'codex',ready:true}]
const config=(options={})=>{
 const store=openStore(options.path||':memory:')
 const engine=createEngine({store,library,providers,...options})
 return {store,engine,post:(type,body)=>engine.action(type,body),job:id=>store.state.jobs.find(j=>j.id===id),close(){validate(store.state);engine.shutdown();store.close()}}
}
async function until(fn){for(let i=0;i<200;i++){const ok=fn();if(ok)return ok;await wait(6)}assert.fail('状态未达成')}
const order=(id='research')=>{
 const a=skill(id);return {type:'task',owner:a.lead,team:a.team,skill:id,title:a.example,goal:a.goal,context:a.sample||'',provider:'local'}
}
const chat={owner:'fande',title:'用一句话说明如何提问',type:'chat',provider:'codex'}
const group={type:'task',skill:'write',title:'两张照片',provider:'codex',owner:'fande',team:['fande','hermes'],
 goal:'各写一句\n@范德：面向孩子的开场白\n＠小邱: 给老师的观察记录',context:'共享材料\n@范德：石头边的水线'}
test('点名分工的预览与实际输入一致。公共材料照录，各岗只收到自己的分工，交稿可分别查证',async t=>{
 const sent=[]
 const {post,job,close}=config({model:async(_provider,prompt)=>{
  sent.push(prompt)
  return {text:sent.length===1?'第一步交回的原文':'第二步的独立记录'}
 }})
 t.after(close)
 const {key,prompts}=post('preview',group)
 assert.deepEqual(prompts.map(x=>x.actor),group.team)
 const [a,b]=prompts.map(x=>x.prompt)
 for(const input of [a,b]){
  assert.match(input,/各写一句/)
  assert.ok(input.includes(group.context))
 }
 assert.match(a,/面向孩子的开场白/)
 assert.doesNotMatch(a,/给老师的观察记录/)
 assert.match(b,/给老师的观察记录/)
 assert.doesNotMatch(b,/面向孩子的开场白/)
 const {id}=post('submit',{...group,confirmation:key})
 await until(()=>job(id).status==='ready')
 assert.deepEqual(sent,[a,b])
 const v=latest(job(id))
 assert.equal(v.brief.goal,group.goal)
 assert.deepEqual(v.steps.map(x=>x.actor),group.team)
 assert.ok(!sent[1].includes(v.steps[0].output))
 assert.ok(v.steps.every(step=>v.output.includes(step.output)))
})
test('分工不明时停在发送前。普通需求、单人、圆桌仍按各自的约定工作',t=>{
 const {post,store,close}=config()
 t.after(close)
 for(const [goal,why] of [
  ['@范德：只写开场',/没有分工/],['@范德：开场\n@小丘：提问',/名字/],
  [group.goal+'\n@范德：另写一份',/同一行/],['@范德：开场\n@小邱：',/写下/],
  ['@范德：开场\n@小邱 忘了标点',/冒号/]
 ])assert.throws(()=>post('preview',{...group,goal}),why)
 const free=post('preview',{...group,goal:'范德开场，小邱记录'}).prompts
 for(const p of free){
  assert.match(p.prompt,/范德开场，小邱记录/)
  assert.match(p.prompt,/不要代其他成员作答/)
 }
 const round=post('preview',{...group,type:'round',skill:'round'}).prompts
 const solo=post('preview',{...group,team:['fande']}).prompts
 for(const p of [...round,...solo]){
  assert.ok(p.prompt.includes(group.goal))
  assert.doesNotMatch(p.prompt,/本次只交付这一项/)
 }
 assert.deepEqual(store.state.jobs,[])
 assert.equal(store.calls,0)
})
function send(post,b){
 const {key}=post('preview',b)
 return post('submit',{...b,confirmation:key})
}
test('六项本机工具都真实产出，引用可回查，返工后由人采纳，统计按实际委托去重',async()=>{
 const {close,post,job,store}=config()
 const answers=[]
 for(const id of ['research','versions','check','notes','brief','test']){
  const b=order(id)
  const ticket=post('submit',b)
  assert.throws(()=>post('submit',b),/同题/)
  assert.throws(()=>post('decision',{id:ticket.id,n:1,action:'accepted'}),/跳过/)
  await until(()=>job(ticket.id).status==='ready')
  const v=latest(job(ticket.id))
  assert.equal(v.steps.length,2)
  assert(v.output.length>40)
  answers.push(ticket.id)
 }
 const id=answers[0],v=latest(job(id))
 assert(v.sources.length>=1)
 const cite=v.sources[0]
 assert(library.verify(cite))
 assert(!verifyEvidence(library,[{...cite,excerpt:'杜撰摘录'}],v.output).ok)
 assert(!verifyEvidence(library,v.sources,'[89] 假来源').ok)
 assert.throws(()=>post('decision',{id,n:1,action:'changes'}))
 post('decision',{id,n:1,action:'changes',note:'换成智能密度的例子'})
 post('submit',{id,n:1,title:'智能密度'})
 await until(()=>job(id).status==='ready')
 assert.equal(job(id).versions.length,2)
 assert.notEqual(v.output,latest(job(id)).output)
 assert.equal(job(id).versions[0].brief.title,'自主提问')
 assert.throws(()=>post('decision',{id,n:1,action:'accepted'}),/状态/)
 post('decision',{id,n:2,action:'accepted',note:'通过'})
 assert.throws(()=>post('decision',{id,n:2,action:'accepted'}),/重复/)
 post('decision',{id,n:2,action:'reflect',note:'将题目换成一个更明确的关键词'})
 assert.equal(stats(store.state,7).team.length,1)
 assert.equal(stats(store.state,7).learned.length,1)
 post('decision',{id,n:2,action:'reopen',note:'需要继续扩充'})
 assert.equal(stats(store.state,7).accepted.length,0)
 close()
})
test('材料问题明确报错，不走模型，不捏造',async()=>{
 const {post,store,job,close}=config()
 const {id}=post('submit',{...order(),title:'外星人开咖啡馆'})
 await until(()=>job(id).status==='blocked')
 assert.match(latest(job(id)).error,/资料/)
 assert(!latest(job(id)).output)
 assert.equal(store.calls,0)
 assert.throws(()=>checkData('[oops'))
 assert.throws(()=>compare('one side'))
 assert.match(compare('a\nb\n---\na\nc'),/移除/)
 assert.match(audit('输入三个字'),/异常恢复/)
 assert.match(notes('想法\n明天回电\n确定出行'),/第 2 行/)
 assert.match(boundary('只要提问就是探究'),/甲和乙/)
 close()
})
test('模型发送需准确的单次预览。旧消息、初判及私有记忆不自动外发',async()=>{
 const seen=[]
 const {post,job,close,store}=config({model:async (p,t)=>{seen.push(t);return {text:'这是受控的测试回复',usage:{input:2,output:3}}}})
 const personal=post('memory',{scope:'personal',text:'未选资料'})
 assert.throws(()=>post('submit',chat),/预览/)
 const preview=post('preview',chat)
 assert.throws(()=>post('submit',{...chat,title:'改掉题目',confirmation:preview.key}),/预览/)
 const {id}=send(post,chat)
 await until(()=>job(id).status==='ready')
 assert(!seen[0].includes('未选资料'))
 const more=send(post,{...chat,title:'再举一个例子',history:[id]})
 await until(()=>job(more.id).status==='ready')
 assert(seen[1].includes('这是受控的测试回复'))
 const circle={...order('round'),type:'round',provider:'codex',prior:'初判待对照',memoryIds:[personal.id]}
 const round=send(post,circle)
 await until(()=>job(round.id).status==='ready')
 assert(seen.at(-1).includes('未选资料'))
 assert(!seen.at(-1).includes('初判待对照'))
 assert.equal(latest(job(round.id)).steps.length,3)
 assert.equal(store.calls,5)
 post('settings',{values:{limit:5}})
 assert.throws(()=>post('preview',chat),/上限/)
 assert.throws(()=>post('preview',{...chat,owner:'hermes',history:[id]}),/只能引用/)
 post('deleteChat',{id});assert(!job(id))
 close()
})
test('停止重入和迟到保护，恢复不能重发',async()=>{
 let resolve,asked=0
 const {post,job,close,store}=config({model:async()=>{asked++;return new Promise(r=>{resolve=r})}})
 const {id}=send(post,chat)
 await until(()=>resolve)
 const second=send(post,{...chat,title:'第二次'})
 post('settings',{values:{paused:true}})
 assert.equal(job(id).status,'cancelled')
 assert.equal(job(second.id).status,'cancelled')
 resolve({text:'不应出现',usage:{input:0,output:1}})
 await wait(10)
 assert.equal(latest(job(id)).output,'')
 assert.equal(asked,1)
 assert.equal(store.calls,1)
 assert.throws(()=>post('submit',order()),/暂停/)
 post('settings',{values:{paused:false}})
 await wait(10);assert.equal(asked,1)
 close()
})
test('记忆范围和撤回、版本冲突、备份完整性和恢复前回滚',()=>{
 const {post,store,close}=config()
 const {id}=post('memory',{scope:'resident',owner:'hermes',text:'此材料仅给小邱'})
 assert.throws(()=>post('preview',{...chat,memoryIds:[id]}),/范围/)
 const req={...chat,owner:'hermes',memoryIds:[id]}
 const preview=post('preview',req)
 assert(preview.prompts[0].prompt.includes('此材料仅给小邱'))
 const b=backup(store.state),check=inspectBackup(b),update=store.state.memories[0].updated
 post('memory',{action:'withdraw',id,updated:update})
 assert.throws(()=>post('submit',{...req,confirmation:preview.key}),/撤回/)
 assert.throws(()=>post('memory',{action:'delete',id,updated:update}),/变化/)
 post('memory',{id,action:'delete',updated:store.state.memories[0].updated})
 assert.equal(store.state.memories.length,0)
 const modified=structuredClone(b);modified.state.settings.limit=99
 assert.throws(()=>post('inspect',{backup:modified}),/校验/)
 assert.throws(()=>post('restore',{backup:b,digest:check.digest,revision:1}),/过期/)
 post('restore',{backup:b,digest:check.digest,revision:store.state.revision})
 assert.equal(store.state.memories.length,1)
 assert(store.state.settings.paused)
 const backup2=post('rollbackInfo',{})
 post('rollback',{digest:backup2.digest,revision:store.state.revision})
 assert.equal(store.state.memories.length,0)
 post('purgeRollback',{});assert(!store.hasRollback)
 close()
})
test('候选身份需要被采纳的单独试岗，停用保留旧稿',async()=>{
 const {post,job,close}=config({model:async()=>({text:'试岗成果，模拟通道'})})
 const {id}=post('guest',{name:'渡鸦',role:'试岗测试',goal:'验证入口'})
 assert.throws(()=>post('guest',{id,action:'activate'}),/试岗/)
 const order1=send(post,{...order('write'),provider:'codex',team:[id],owner:id})
 await until(()=>job(order1.id).status==='ready')
 post('decision',{id:order1.id,n:1,action:'accepted'})
 post('guest',{id,action:'activate'})
 post('guest',{id,action:'retire'})
 assert.throws(()=>post('preview',{...chat,owner:id}),/暂停/)
 assert(job(order1.id).trial)
 close()
})
test('磁盘重启之后中断的工作标为需处理，不会重领',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'isle-test-')),path=join(dir,'db')
 try{
  const a=config({path})
  const {id}=a.post('submit',order())
  a.close()
  const b=config({path});assert.equal(b.job(id).status,'blocked');b.close()
 }finally{rmSync(dir,{recursive:true,force:true})}
})
test('回环服务的会话、来源和允许路径，读取备份与资料',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'isle-http-'))
 const app=await serve({port:0,folder:dir,providers,library})
 try{
 const url=app.origin+'/api/state'
 assert.equal((await fetch(url)).status,401)
 const headers={'x-isle-key':app.key,origin:app.origin,'content-type':'application/json'}
 assert.equal((await fetch(url,{headers})).status,200)
 const send=(path,h=headers)=>fetch(app.origin+path,{method:'POST',headers:h,body:JSON.stringify(order())})
 assert.equal((await send('/api/submit',{...headers,origin:'https://outside.invalid'})).status,403)
 assert.equal((await send('/api/submit')).status,200)
 assert.equal((await fetch(app.origin+'/local/history.json',{headers})).status,404)
 assert.equal((await fetch(app.origin+'/api/backup',{headers})).status,200)
 }finally{app.close();rmSync(dir,{recursive:true,force:true})}
})
