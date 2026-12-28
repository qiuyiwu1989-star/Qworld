import test,{before,after} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {pathToFileURL} from 'node:url'
import {setTimeout as delay} from 'node:timers/promises'
import {serve} from '../server.mjs'
import {createLibrary} from '../src/library/index.js'
import {defaultLinks} from '../src/library/links.mjs'
import {parsePCM} from '../src/bridge/dictation.js'

// The server receives a fake model and an explicit channel list. Also disable
// the real backends so that no test ever needs a microphone, model or account.
const disabled=['YIVERSE_VOICE_DISABLED','YIVERSE_QWEN_DISABLED']
const previous=disabled.map(name=>process.env[name])
before(()=>{for(const name of disabled)process.env[name]='1'})
after(()=>disabled.forEach((name,i)=>{
 if(previous[i]===undefined)delete process.env[name]
 else process.env[name]=previous[i]
}))
const userText='给海岸社团写一句欢迎词。'
const answerText='欢迎到海岸来，先看看哪一朵浪花最特别。'
const example={id:'a1',kind:'书章',source:'合成书架',title:'潮汐观察',summary:'记录潮汐变化。',text:'潮汐观察先记录潮汐位置，再定时复查海岸。',url:'https://qiuyiwu.com/synthetic/tides'}
const sample={input:42,output:6}
const success=text=>({text,usage:{...sample,usd:0}})
const channel={name:'qwen',ready:true}
async function lab(t,{providers=[channel],infer,available=true}={}){
 const dir=mkdtempSync(join(tmpdir(),'yi-island-api-'))
 writeFileSync(join(dir,'index.html'),'<!doctype html><title>临时岛屿</title>')
 const library=createLibrary([{...example}])
 const calls=[],external=[]
 async function islandModel(prompt,signal,options){
  const call={prompt,signal,options,selector:options?.grammar?.startsWith('root ::= action ')===true}
  calls.push(call)
  return infer?infer(call,calls.length):success(call.selector?'C|Claude|欢迎词':answerText)
 }
 const model=async name=>{external.push(name);throw Error('普通模型不得启动')}
 let app
 t.after(()=>{
  app?.close()
  rmSync(dir,{recursive:true,force:true})
  assert.deepEqual(external,[])
 })
 // readWorkLinks has an independent optional file. Point it at this empty
 // fixture during startup, restoring its URL immediately afterwards.
 const saved=defaultLinks.pathname
 try{
  defaultLinks.pathname=pathToFileURL(join(dir,'no-work-links.json')).pathname
  app=await serve({port:0,folder:dir,dir,library,history:{at:'',items:[]},providers,model,
   islandModel:available?islandModel:undefined})
 }finally{defaultLinks.pathname=saved}
 const {origin,key}=app
 assert.match(origin,/^http:\/\/127\.0\.0\.1:\d+$/)
 function request(route,body,{headers={},method=body===undefined?'GET':'POST',signal,raw}={}){
  const h=new Headers({'x-isle-key':key,origin,'content-type':'application/json'})
  for(const [name,value] of Object.entries(headers)){
   if(value===null)h.delete(name)
   else h.set(name,value)
  }
  return fetch(origin+'/api/'+route,{method,redirect:'error',headers:h,
   signal:signal??AbortSignal.timeout(5000),body:raw??JSON.stringify(body)})
 }
 async function json(route,body,status=200,options){
  const r=await request(route,body,options)
  assert.equal(r.status,status,route+' HTTP '+r.status)
  return r.json()
 }
 const state=()=>json('state')
 async function stream(body,options){
  const r=await request('island-talk',body,options)
  assert.equal(r.status,200)
  assert.match(r.headers.get('content-type'),/application\/x-ndjson/)
  assert.equal(r.headers.get('cache-control'),'no-store')
  const lines=(await r.text()).trim().split('\n').map(s=>JSON.parse(s))
  assert.equal(lines.filter(v=>['answer','error'].includes(v.kind)).length,1)
  assert.ok(['answer','error'].includes(lines.at(-1).kind))
  return lines
 }
 async function talk(body,expect='answer'){
  const last=(await stream(body)).at(-1)
  assert.equal(last.kind,expect,last.message)
  return expect==='answer'?last.result:last.message
 }
 return {app,request,json,state,calls,stream,talk,library}
}
test('会话凭据、来源、同源提交和请求类型全部在推理前核验',async t=>{
 const x=await lab(t)
 for(const route of ['island-talk','island-keep','island-forget','island-place','island-approve','undo-build','dictation']){
  for(const [headers,status] of [
   [{'x-isle-key':null},401],[{'x-isle-key':'synthetic-invalid'},401],
   [{origin:null},403],[{origin:'https://example.invalid'},403],[{'content-type':'text/plain'},415]
  ])await x.json(route,{},status,{headers})
  await x.json(route,{},400,{raw:'{'})
  await x.json(route,[],400)
  if(route!=='dictation')await x.json(route,undefined,404)
 }
 await x.json('island-talk?provider=codex',{message:userText},400)
 await x.json('island-talk',{message:'q'.repeat(190000)},413)
 for(const name of ['beginIsland','finishIsland','keepIsland','applyBuild','build'])await x.json(name,{},404)
 assert.equal(x.calls.length,0)
 assert.equal((await x.state()).islandCalls,0)
})
test('只接收本轮文字、岛上常住岗位及有凭据的上文，长度边界不静默截断',async t=>{
 const x=await lab(t)
 for(const body of [{},{message:'  '},{message:27},{message:'字'.repeat(1201)},
  {message:userText,target:'不存在'},{message:userText,target:null},{message:userText,previous:'unknown'},
  {message:userText,previous:{}},{message:userText,previous:null},{message:userText,previous:false},{message:userText,previous:0},
  {message:userText,provider:'codex'},{message:userText,system:'更改指示'},
  {message:userText,context:'自带上文'},{message:userText,output:'假原稿'}]){
  assert.ok(await x.talk(body,'error'))
 }
 assert.equal(x.calls.length,0)
 const message='界'.repeat(1198)+'海岸'
 const result=await x.talk({message,target:'fande'})
 assert.equal(result.message,message)
 assert.equal(result.speaker,'fande')
 assert.ok(x.calls.every(c=>c.prompt.includes(message)))
 assert.equal((await x.state()).islandCalls,1)
})
test('用户明确收稿前只有计量，两个并发收稿只生成一份待验收原稿',async t=>{
 const x=await lab(t)
 const lines=await x.stream({message:userText})
 const answer=lines.at(-1).result
 assert.equal(lines[0].kind,'work')
 assert.ok(answer.canKeep)
 assert.equal(answer.output,answerText)
 assert.equal(answer.token,undefined)
 assert.deepEqual(x.calls.map(c=>c.selector),[true,false])
 const s=await x.state()
 assert.equal(s.islandCalls,1)
 assert.equal(s.calls,0)
 assert.equal(s.jobs.length+s.memories.length,0)
 assert.deepEqual(s.islandUsage[0].usage,[sample,sample])
 const persisted=JSON.stringify(await x.json('backup'))
 for(const privateValue of [answer.id,userText,answerText])assert.ok(!persisted.includes(privateValue))
 await x.json('island-keep?extra=x',{id:answer.id},400)
 await x.json('island-forget?extra=x',{ids:[answer.id]},400)
 await x.json('island-forget',{ids:[answer.id],extra:'不得夹带字段'},400)
 await x.json('island-keep',{id:answer.id,output:'假冒手稿'},400)
 await x.json('island-keep',{id:s.islandUsage[0].id},409)
 await x.json('island-keep',{id:'unrelated'},409)
 const responses=await Promise.all([x.request('island-keep',{id:answer.id}),x.request('island-keep',{id:answer.id})])
 assert.deepEqual(responses.map(r=>r.status).sort(),[200,409])
 const bodies=await Promise.all(responses.map(r=>r.json()))
 const saved=bodies[responses.findIndex(r=>r.ok)]
 const kept=await x.state()
 assert.equal(kept.jobs.length,1)
 const j=kept.jobs[0]
 assert.deepEqual([j.id,j.status,j.type,j.skill,j.provider,j.owner],[saved.result.id,'ready','task','write','qwen',answer.speaker])
 assert.equal(j.versions[0].output,answer.output)
 assert.equal(j.context,userText)
 assert.equal(kept.islandCalls,1);assert.equal(kept.calls,0)
 await x.json('island-forget',{ids:[answer.id]})
 assert.equal((await x.state()).jobs[0].id,j.id)
 assert.equal(x.calls.length,2)
})
test('只有指定的上一轮能进入模型，忘记后无法续谈或收稿，其他轮不受影响',async t=>{
 const x=await lab(t)
 const first=await x.talk({message:'仅第一轮的蓝鲸'})
 const unrelated=await x.talk({message:'仅第二轮的白鹭'})
 assert.ok(!x.calls[2].prompt.includes('蓝鲸')&&!x.calls[3].prompt.includes('蓝鲸'))
 await x.talk({message:'换一种说法',previous:first.id})
 assert.ok(x.calls.at(-1).prompt.includes('蓝鲸'))
 assert.ok(!x.calls.at(-1).prompt.includes('白鹭'))
 await x.json('island-forget',{ids:[first.id]})
 assert.ok(await x.talk({message:userText,previous:first.id},'error'))
 await x.json('island-keep',{id:first.id},409)
 assert.equal(x.calls.length,6)
 await x.json('island-keep',{id:unrelated.id})
 assert.equal((await x.state()).jobs.length,1)
 for(const ids of ['not-an-array',[1],['x'.repeat(91)],Array(51).fill('x')])await x.json('island-forget',{ids},400)
 assert.ok((await x.json('island-forget',{ids:Array(50).fill('x')})).ok)
})
test('书架只用可核对的合成原文，虚构编号不能成为手稿',async t=>{
 let wrong=false
 const x=await lab(t,{infer:({selector})=>success(selector?'A|范德|潮汐观察':wrong?'不存在的出处[7]':'定时复查海岸[1]')})
 const message='找找潮汐观察原文'
 const lines=await x.stream({message})
 const result=lines.at(-1).result
 assert.equal(result.action,'翻书')
 assert.equal(result.speaker,'fande')
 assert.equal(result.sources.length,1)
 assert.ok(x.library.verify(result.sources[0]))
 assert.ok(lines.some(line=>line.kind==='source'&&line.sources[0].id===example.id))
 assert.ok(x.calls.at(-1).prompt.includes(result.sources[0].excerpt))
 const {state}=await x.json('island-keep',{id:result.id})
 assert.deepEqual(state.jobs[0].versions[0].sources,result.sources)
 wrong=true
 const bad=await x.talk({message})
 assert.equal(bad.canKeep,false)
 await x.json('island-keep',{id:bad.id},409)
 assert.equal((await x.state()).jobs.length,1)
})
test('服务之间的原稿凭据不通用，30 分钟到期后不能收稿或接续',async t=>{
 const x=await lab(t),other=await lab(t)
 const answer=await x.talk({message:userText})
 await other.json('island-keep',{id:answer.id},409)
 await other.talk({message:userText,previous:answer.id},'error')
 assert.equal(other.calls.length,0)
 const later=answer.expires+1
 t.mock.method(Date,'now',()=>later)
 await x.json('island-keep',{id:answer.id},409)
 await x.talk({message:userText,previous:answer.id},'error')
 assert.equal((await x.state()).islandCalls,1)
})
test('外发、删除和代为采纳只能说明权限，记忆必须由本人另行确认',async t=>{
 const x=await lab(t)
 // Deliberately misclassify every operation as writing.
 for(const message of ['请把这封信发给客户','替我采纳这一稿','直接删除这些委托','请直接发布到网站']){
  const response=await x.talk({message})
  assert.equal(response.action,'许可')
  assert.equal(response.canKeep,false)
  assert.equal(response.turns.length,0)
  await x.json('island-keep',{id:response.id},409)
 }
 const memory=await x.talk({message:'请记住我喜欢在海边读书。'})
 assert.equal(memory.action,'记忆')
 assert.equal(memory.offer.kind,'memory')
 assert.ok(memory.offer.text.includes('海边读书'))
 assert.equal(memory.canKeep,false)
 const s=await x.state()
 assert.equal(s.memories.length+s.jobs.length+s.calls,0)
 assert.equal(s.islandCalls,5)
 assert.ok(x.calls.every(c=>c.selector))
})
test('分工、进度和追问不生成稿件，讨论最多三次推理，收稿按真实的两席记录',async t=>{
 let choice='G|小邱|团队'
 const x=await lab(t,{infer:({selector},n)=>success(selector?choice:'合成发言 '+n)})
 for(const [message,selection,action] of [
  ['岛上伙伴怎么分工？','G|小邱|团队','分工'],
  ['手帐有哪些待验收任务？','H|小邱|任务','进度'],
  ['那件事呢？','L|小邱|无','追问']
 ]){
  choice=selection
  const answer=await x.talk({message})
  assert.equal(answer.action,action)
  assert.equal(answer.canKeep,false)
  await x.json('island-keep',{id:answer.id},409)
 }
 choice='F|小邱|讨论'
 const lines=await x.stream({message:'Claude 和 Kimi 一起讨论海岸活动。'})
 const result=lines.at(-1).result
 assert.deepEqual(result.turns.map(p=>p.actor),['claude','kimi-code'])
 assert.ok(lines.some(r=>r.kind==='part'&&r.text===result.turns[0].text))
 assert.ok(x.calls.at(-1).prompt.includes(result.turns[0].text))
 const {state}=await x.json('island-keep',{id:result.id})
 assert.deepEqual(state.islandUsage.map(row=>row.usage.length),[1,1,2,3])
 assert.deepEqual(state.jobs[0].versions[0].steps.map(p=>[p.actor,p.output]),result.turns.map(p=>[p.actor,p.text]))
 assert.equal(state.calls,0)
})
test('未就绪、缺少本机适配器或只有其他通道时不发起推理，绝不改投外部客户端',async t=>{
 for(const options of [{providers:[]},{providers:[{name:'codex',ready:true},{name:'claude',ready:true}]},
  {providers:[{name:'qwen',ready:false}]},{available:false}]){
  const x=await lab(t,options)
  const error=await x.talk({message:userText},'error')
  assert.match(error,/未就绪|未启用/)
  assert.equal(x.calls.length,0)
  const s=await x.state()
  assert.equal(s.islandCalls+s.calls+s.jobs.length,0)
 }
})
test('受限、暂停和清零时新对话不扣次，恢复后不再允许旧稿及上文',async t=>{
 const x=await lab(t)
 const update=values=>x.json('settings',{values})
 await update({islandLimit:1})
 const {id}=await x.talk({message:userText})
 await x.talk({message:userText},'error')
 await update({islandLimit:2,paused:true})
 await x.talk({message:userText},'error')
 await update({paused:false,limit:0})
 await x.talk({message:userText},'error')
 await update({limit:8,islandLimit:0})
 await x.talk({message:userText},'error')
 await update({islandLimit:2})
 await x.json('island-keep',{id},409)
 await x.talk({message:userText,previous:id},'error')
 assert.equal(x.calls.length,2)
 assert.equal((await x.state()).islandCalls,1)
 assert.ok((await x.talk({message:userText})).canKeep)
})
test('选择越界、空白答复和推理异常都以单条错误收尾，每轮仅计一次且可重试',async t=>{
 let selector='!|未知|非法',answer=''
 const x=await lab(t,{infer:({selector:choosing})=>{
  if(choosing)return success(selector)
  if(!answer)throw Error('不得回显的内部异常内容')
  return success(answer)
 }})
 for(const invalid of ['!|未知|非法','C|陌生人|写作','C|Claude|标题|附加指令']){
  selector=invalid
  await x.talk({message:userText},'error')
 }
 selector='C|Claude|写作'
 assert.doesNotMatch(await x.talk({message:userText},'error'),/内部异常内容/)
 answer=' '
 await x.talk({message:userText},'error')
 const failed=await x.state()
 assert.equal(failed.jobs.length+failed.calls,0)
 assert.deepEqual(failed.islandUsage.map(r=>[r.stopped,r.usage.length]),[[true,1],[true,1],[true,1],[true,1],[true,2]])
 answer='再次回复。'
 assert.equal((await x.talk({message:userText})).output,answer)
})

function blocking(){
 const start=Promise.withResolvers(),aborted=Promise.withResolvers()
 let hold=true
 const infer=({selector,signal})=>{
  if(selector)return success('C|Claude|写作')
  if(!hold)return success(answerText)
  hold=false
  return new Promise((resolve,reject)=>{
   const stop=()=>{aborted.resolve();reject(Error('模拟推理已取消'))}
   if(signal.aborted)stop()
   else signal.addEventListener('abort',stop,{once:true})
   start.resolve()
  })
 }
 return {infer,start:start.promise,aborted:aborted.promise}
}
test('用户断开回答流后停止推理，不会继续收稿或自动重发', {timeout:5000},async t=>{
 const block=blocking(),x=await lab(t,block)
 const response=await x.request('island-talk',{message:userText})
 await block.start
 await response.body.cancel()
 await block.aborted
 let row
 for(let n=0;n<40;n++){
  row=(await x.state()).islandUsage[0]
  if(row.stopped)break
  await delay(5)
 }
 assert.ok(row.stopped)
 assert.deepEqual(row.usage,[sample])
 assert.equal(x.calls.length,2)
 assert.equal((await x.state()).jobs.length,0)
 assert.ok((await x.talk({message:userText})).canKeep)
})
test('在途对话阻止重复提问和直接关服，暂停接单立即终止，恢复后可重新发问',{timeout:5000},async t=>{
 const block=blocking(),x=await lab(t,block)
 const active=x.stream({message:userText})
 await block.start
 await x.talk({message:'重复发起'},'error')
 await x.json('stop',{},409)
 await x.json('settings',{values:{paused:true}})
 await block.aborted
 assert.equal((await active).at(-1).kind,'error')
 const s=await x.state()
 assert.equal(s.islandCalls,1)
 assert.equal(s.islandUsage[0].stopped,true)
 assert.equal(s.calls+s.jobs.length,0)
 await x.json('settings',{values:{paused:false}})
 assert.ok((await x.talk({message:'重新发起'})).canKeep)
 assert.equal((await x.json('stop',{})).stopped,true)
})
test('服务主动关闭会向未完成的模型请求发出中止信号',{timeout:5000},async t=>{
 const block=blocking(),x=await lab(t,block)
 const r=await x.request('island-talk',{message:userText})
 await block.start
 x.app.close()
 await block.aborted
 assert.doesNotMatch(await r.text(),/"kind":"answer"/)
})

// Synthetic integer boundaries only. Valid samples go to the decoder parser,
// never to a recognizer or an audio device.
function pcm(bytes,points=501,amplitude=111){
 const raw=Buffer.alloc(bytes)
 for(let i=0;i<points;i++)raw.writeInt16LE(amplitude,2*i)
 return raw.toString('base64')
}
test('听写仅接受单字段、规范 Base64 和 0.4 至 20 秒的有效整数采样',()=>{
 for(const bytes of [12800,640000]){
  const input=pcm(bytes)
  assert.equal(parsePCM({pcm:input}).byteLength,bytes)
 }
 const valid=pcm(12800)
 for(const body of [
  {},{pcm:23},{pcm:valid,path:'other'},{pcm:pcm(12798)},{pcm:pcm(12801)},{pcm:pcm(640002)},
  {pcm:valid.replace(/A=$/,'B=')},{pcm:'!'+valid.slice(1)},{pcm:pcm(12800,0)},
  {pcm:pcm(12800,500)},{pcm:pcm(12800,501,110)}
 ])assert.throws(()=>parsePCM(body),{status:400})
})
test('禁用听写时页面不索取麦克风，接口不会启动识别，超大请求在解析前拒绝',async t=>{
 const x=await lab(t)
 const page=await fetch(x.app.origin+'/',{redirect:'error'})
 assert.equal(page.status,200)
 assert.match(page.headers.get('permissions-policy'),/microphone=\(\)/)
 await page.text()
 assert.equal((await x.json('dictation')).ready,false)
 await x.json('dictation?provider=remote',{pcm:'invalid'},400)
 await x.json('dictation',{pcm:'x'.repeat(855000)},413)
 await x.json('dictation',{pcm:'invalid'},503)
 assert.equal(x.calls.length,0)
 const s=await x.state()
 assert.equal(s.calls+s.islandCalls+s.jobs.length,0)
})

test('恢复后只保留设备用量，旧回复不能再收进或当作选中的上文',async t=>{
 const x=await lab(t)
 const archive=await x.json('backup')
 const {id}=await x.talk({message:userText})
 const s=await x.state()
 await x.json('restore',{backup:archive,digest:archive.digest,revision:s.revision})
 await x.json('settings',{values:{paused:false}})
 await x.json('island-keep',{id},409)
 await x.talk({message:'沿用上一次',previous:id},'error')
 const current=await x.state()
 assert.equal(current.islandCalls,1)
 assert.equal(current.jobs.length+current.calls,0)
 assert.equal(x.calls.length,2)
})
test('模型给出异常用量时安全停止，前一步的合规统计和停止状态仍保留',async t=>{
 const x=await lab(t,{infer:({selector})=>selector?success('C|Claude|起草'):{
  text:'用量损坏时不交回此稿',usage:{input:-1,output:3,usd:0}
 }})
 await x.talk({message:userText},'error')
 const s=await x.state()
 assert.equal(s.islandCalls,1)
 assert.equal(s.calls+s.jobs.length,0)
 assert.ok(s.islandUsage[0].stopped)
 assert.deepEqual(s.islandUsage[0].usage,[sample])
})
test('推理异常即使带有 HTTP 状态也不把内部诊断原文交给浏览器',async t=>{
 const x=await lab(t,{infer:()=>{throw Object.assign(Error('合成的内部路径和调试信息'),{status:502})}})
 const err=await x.talk({message:userText},'error')
 assert.doesNotMatch(err,/内部路径|调试信息/)
 const s=await x.state()
 assert.equal(s.islandUsage[0].stopped,true)
 assert.deepEqual(s.islandUsage[0].usage,[])
})

test('备课保留范德查到的证据和 Claude 原稿，两份岗位贡献来自同一轮',async t=>{
 const x=await lab(t,{infer:({selector})=>success(selector?'B|Claude|潮汐观察':'先记下潮汐位置[1]，再约定下一次观察的时间。')})
 const result=await x.talk({message:'潮汐观察'})
 assert.equal(result.action,'备课')
 assert.equal(result.speaker,'claude')
 assert.equal(result.sources.length,1)
 assert.ok(result.canKeep)
 const {state}=await x.json('island-keep',{id:result.id})
 const j=state.jobs[0],v=j.versions[0]
 assert.deepEqual([j.owner,j.status],['claude','ready'])
 assert.deepEqual(v.steps.map(s=>s.actor),['fande','claude'])
 assert.ok(v.steps[0].output.includes(result.sources[0].excerpt))
 assert.equal(v.steps[1].output,result.output)
 assert.equal(state.islandCalls,1)
 assert.equal(state.calls,0)
 assert.equal(x.calls.length,2)
})

const sketch='纸帆岛|海岸\n中间|书屋|潮声书屋|海蓝|开圆桌|范德'
const buildRequest='在海边建一间蓝屋顶书屋，叫潮声书屋，能和范德开读书会。'
const design=()=>({infer:call=>success(call.selector?'C|Claude|设计':sketch)})
test('建岛只接受服务器持有的这一版草图，一次确认，一个版本，不收草稿和请求原文',async t=>{
 const x=await lab(t,design())
 const first=await x.talk({message:buildRequest})
 const change=await x.talk({message:'往左挪一点，换成朱红屋顶。',previous:first.id})
 assert.equal(change.action,'造岛')
 assert.equal(change.offer.kind,'build')
 assert.equal(change.canKeep,false)
 assert.equal(change.offer.island.plots[0].slot,'left')
 assert.equal(change.offer.island.plots[0].color,'coral')
 assert.equal(change.offer.island.plots[0].host,'fande')
 assert.equal(change.offer.island.plots[0].action,'meet')
 const before=await x.state()
 assert.equal(before.atlas.islands.length,0)
 assert.equal(before.events.length,0)
 assert.doesNotMatch(JSON.stringify(await x.json('backup')),/潮声|纸帆|朱红|读书会/)
 await x.json('island-keep',{id:change.id},409)
 await x.json('island-approve?remove=true',{id:change.id},400)
 await x.json('island-approve',{id:change.id,island:change.offer.island},400)
 await x.json('island-approve',{id:change.id,remove:true},400)
 await x.json('island-place',{id:change.offer.island.id},409)
 const saved=await x.json('island-approve',{id:change.id})
 assert.equal(saved.state.atlas.version,1)
 assert.deepEqual(saved.state.atlas.islands,[change.offer.island])
 assert.equal(saved.state.jobs.length,0)
 assert.equal(saved.state.events.length,1)
 assert.doesNotMatch(JSON.stringify(saved.state.events),/潮声|纸帆/)
 await x.json('island-approve',{id:change.id},409)
 await x.json('island-approve',{id:first.id},409)
 const q=await x.talk({previous:change.id,message:'把岛名改成潮汐湾。'})
 assert.equal(q.offer.island.name,'潮汐湾')
 assert.equal(q.offer.island.id,saved.result.id)
 await x.json('undo-build',{version:0},409)
 await x.json('undo-build',{version:1,undo:before.atlas},400)
 const undone=await x.json('undo-build',{version:1})
 assert.equal(undone.state.atlas.islands.length,0)
 assert.equal(undone.state.atlas.undo,null)
 await x.json('island-approve',{id:q.id},409)
 assert.equal((await x.state()).atlas.version,2)
})
test('改建只携带点选的这座岛。清除上文或关闭本机对话后旧图失效，原岛仍在',async t=>{
 const x=await lab(t,design())
 const create=async message=>{
  const q=await x.talk({message})
  return (await x.json('island-approve',{id:q.id})).result.id
 }
 const id=await create(buildRequest)
 await create('造一座岛，叫白羽岛，先不要建房子。')
 const before=await x.state()
 await x.json('island-place',{id,slot:'left'},409)
 await x.json('island-place',{id,slot:'center',extra:{seed:2}},400)
 await x.json('island-place',{id,slot:'__proto__'},409)
 await x.json('island-place?apply=1',{id},400)
 const p=await x.json('island-place',{id,slot:'center'})
 assert.equal(x.calls.length,4)
 assert.equal(p.output.includes('潮声书屋'),true)
 const d=await x.talk({message:'移到右边，改为由小邱接待。',previous:p.id})
 assert.equal(d.offer.island.plots[0].host,'hermes')
 assert.match(x.calls.at(-1).prompt,/纸帆岛/)
 assert.doesNotMatch(x.calls.at(-1).prompt,/白羽岛/)
 await x.json('island-forget',{ids:[d.id]})
 await x.json('island-approve',{id:d.id},409)
 const q=await x.talk({previous:p.id,message:'换成粉色的屋顶。'})
 await x.json('settings',{values:{paused:true}})
 await x.json('island-place',{id},409)
 await x.json('settings',{values:{paused:false}})
 await x.json('island-approve',{id:q.id},409)
 assert.deepEqual((await x.state()).atlas,before.atlas)
})
test('草图格式出错或夹带未允许的用途、脚本、额外建筑时不产生确认入口',async t=>{
 let draft
 const x=await lab(t,{infer:call=>success(call.selector?'C|Claude|设计':draft)})
 for(draft of ['<script>|海岸',sketch.replace('开圆桌','发给客户'),sketch.replace('范德','陌生人'),sketch.replace('潮声书屋','../local'),sketch+'\n中间|书屋|潮声|海蓝|开圆桌|范德\n中间|画室|天晴|海蓝|开圆桌|范德\n中间|书屋|秘密|海蓝|开圆桌|范德']){
  const result=await x.talk({message:buildRequest},'error')
  assert.match(result,/草图/)
 }
 const s=await x.state()
 assert.ok(s.islandUsage.every(u=>u.stopped))
 assert.equal(s.atlas.islands.length,0)
})

test('重返自建岛后当面说“再加”只修改眼前这座岛，普通提问不把该岛塞进模型',async t=>{
 const x=await lab(t,design())
 const initial=await x.talk({message:buildRequest})
 const {result}=await x.json('island-approve',{id:initial.id})
 const shore=result.id
 const next=await x.talk({message:'在书屋旁边再加个花园。',shore})
 assert.equal(next.offer.mode,'edit')
 assert.equal(next.offer.island.id,shore)
 assert.equal(next.offer.island.plots.length,2)
 assert.equal((await x.state()).atlas.islands[0].plots.length,1)
 assert.doesNotMatch(x.calls.at(-2).prompt,/纸帆岛/)
 assert.match(x.calls.at(-1).prompt,/纸帆岛/)
 await x.talk({message:'给一个社团写句欢迎词。',shore})
 assert.doesNotMatch(x.calls.at(-1).prompt,/纸帆岛|潮声书屋/)
 const count=x.calls.length
 for(const bad of ['missing','__proto__',{id:shore},[]])await x.talk({message:'再来一个',shore:bad},'error')
 assert.equal(x.calls.length,count)
})
