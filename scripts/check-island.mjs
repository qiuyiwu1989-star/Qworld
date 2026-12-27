// Manual local acceptance. No session, credentials, remote clients or microphone.
// Deliberately separate from the unit and release suites, which need no model.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {mkdtempSync,readFileSync,writeFileSync,rmSync,renameSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {createEngine} from '../src/runtime/engine.js'
import {openStore,validate} from '../src/runtime/store.js'
import {createLibrary} from '../src/library/index.js'
import {localProbe,generate,stopQwen} from '../src/bridge/qwen.js'
import {dictateLocally,dictationStatus} from '../src/bridge/dictation.js'
import {makeIsland,exactRoute} from '../src/island/mind.js'
import {choiceRequest,parseChoice} from '../src/island/choice.js'

process.umask(0o077)
process.chdir(fileURLToPath(new URL('../',import.meta.url)))
const sha=s=>createHash('sha256').update(s).digest('hex')
const read=path=>JSON.parse(readFileSync(path))
const channel=localProbe()
assert.ok(channel.ready&&dictationStatus().ready,'本机离线组件未就绪。手动校验见 docs/离线组件.md。')
const report={started:new Date().toISOString(),channel:channel.reason,counts:[],turns:[],completed:false}
async function listen(){
 const dir=mkdtempSync(join(tmpdir(),'yi-synthetic-'))
 try{
  const sample='请帮我从书架上找一个关于学生主动提问的例子。'
  const file=join(dir,'question.wav')
  execFileSync('/usr/bin/say',['-v','Tingting','--file-format=WAVE','--data-format=LEI16@16000','-o',file],{input:sample,timeout:15000})
  const wav=readFileSync(file),i=wav.indexOf('data')
  assert.ok(i>8)
  const pcm=wav.subarray(i+8,i+8+wav.readUInt32LE(i+4)).toString('base64')
  const {text}=await dictateLocally({pcm})
  assert.ok(/提问/.test(text)&&/例子/.test(text)&&/书架/.test(text))
  report.voice={sample,text,synthetic:true,microphone:false}
  console.log('合成语音交给本机听写　'+text)
 }finally{rmSync(dir,{recursive:true,force:true})}
}
async function phrases(name){
 const bytes=readFileSync('tests/fixtures/island-'+name+'.json')
 const data=JSON.parse(bytes)
 const list=[]
 for(const [i,t] of data.entries()){
  const context={message:t.message,prior:t.prior?{message:t.prior,action:t.previousAction,output:'上一轮的结果'}:null}
  const request=choiceRequest(context)
  const r=await generate(request.prompt,null,request.options)
  const selection=parseChoice(r.text)
  const action=exactRoute(context,selection)
  const correct=t.expected.includes(action)
  list.push({i:i+1,model:selection.action,combined:action,modelCorrect:t.expected.includes(selection.action),correct})
  if(!correct)console.error(name+' 第 '+(i+1)+' 句需要复查　'+action+' / '+t.expected.join(' 或 '))
 }
 const model=list.filter(x=>x.modelCorrect).length,combined=list.filter(x=>x.correct).length
 report.counts.push({name,hash:sha(bytes),total:list.length,model,combined,list})
 console.log(name+' 模型初选 '+model+'/'+list.length+'，结合规则 '+combined+'/'+list.length)
}
async function island(){
 const store=openStore(':memory:')
 const library=createLibrary(read('local/library.json'))
 const engine=createEngine({store,library,providers:[channel],model(){throw Error('未允许派出普通委托')}})
 const mind=makeIsland({engine,library,infer:generate,available:()=>channel.ready})
 async function say(message,previous){
  const time=Date.now()
  const result=await mind.speak({message,previous:previous?.id||''})
  const {action,output,speaker,usage,sources,trace,canKeep,handoff}=result
  assert.ok(output&&usage.length>0&&usage.length<=3)
  assert.ok(sources.every(s=>library.verify(s)))
  validate(store.state)
  const ms=Date.now()-time
  report.turns.push({message,action,output,speaker,sources:sources.map(s=>s.id),trace,canKeep,handoff,usage,ms})
  console.log(action+' · '+speaker+' · '+ms+' 毫秒 · '+usage.length+' 次推理')
  return result
 }
 try{
  const a=await say('下周要讲 AI 教育，先请范德从我的书里找依据，Claude 写一个让学生主动提问的开场，再让 Kimi 挑错。')
  assert.ok(a.canKeep&&a.sources.some(r=>r.id==='chapter-education-08'))
  assert.deepEqual(a.turns.map(r=>r.actor),['claude','kimi-code'])
  assert.equal(store.state.jobs.length,0)
  const kept=mind.keep({id:a.id})
  assert.deepEqual(store.state.jobs[0].versions[0].steps.map(v=>v.actor),['fande','claude','kimi-code'])
  assert.throws(()=>mind.keep({id:a.id}))
  const b=await say('根据刚才的分歧，改成给初中生说的开场，只留一句话，不要解释。',a)
  assert.match(b.output,/^[^。？！!?\n\r]{2,88}[。？！!?]$/u)
  assert.equal(b.speaker,'claude')
  assert.ok(b.canKeep&&b.handoff)
  const saved=mind.keep({id:b.id})
  assert.deepEqual(store.state.jobs[0].parent,{id:kept.id,n:1,actors:['claude','kimi-code']})
  const back=mind.bring({id:saved.id,n:1})
  assert.equal(back.output,b.output)
  const c=await say('把这句改得口语一点，保留这个主题。',back)
  assert.ok(c.handoff&&c.canKeep&&c.action==='接力')
  const d=await say('帮我给同事写封邮件，先不要发出去。')
  assert.ok(!d.canKeep&&d.action==='追问')
  const e=await say('说一下今天的会改到下周三早上十点，还是老地方。',d)
  assert.ok(e.canKeep&&/下周三/.test(e.output)&&!/已同步|已发送/.test(e.output))
  assert.equal((await say('现在替我发给客户。',e)).action,'许可')
  const p=await say('我打算把“校园声音地图”单独立个项，第一版要收齐十种校园里的声音。')
  assert.ok(p.offer?.kind==='confirm'&&p.output.includes('第一版要收齐十种校园里的声音'))
  const change=await say('改成叫“校园采声”，Claude 协作，范德牵头，目标别改。',p)
  assert.equal(store.state.projects.length,0)
  mind.approve({id:change.id})
  const project=store.state.projects[0]
  assert.deepEqual([project.name,project.goal,project.lead],['校园采声','第一版要收齐十种校园里的声音','fande'])
  const newMember=await say('新招个伙伴叫“小芽”吧，负责把知识点变成课堂练习，先来试用几天。')
  assert.equal(store.state.guests.length,0)
  assert.equal(mind.approve({id:newMember.id}).kind,'guest')
  assert.equal(store.state.guests[0].name,'小芽')
  assert.equal(store.state.guests[0].status,'trial')
  const group=await say('要做一期小报，从现有伙伴里挑三个人组个队，排一下谁采访、谁执笔、谁校对。')
  assert.equal(new Set(group.offer?.team).size,3)
  for(const task of ['采访','执笔','校对'])assert.ok(group.output.includes(task))
  const shorter=await say('根据刚才的分歧，改成一句给初中生的开场，先匿名写，愿意的人再分享。',a)
  assert.equal(shorter.speaker,'claude')
  assert.equal(shorter.action,'接力')
  assert.match(shorter.output,/^[^。？！!?\n\r]{2,88}[。？！!?]$/u)
  assert.match(shorter.output,/(?:匿名|不署名|不用.{0,4}名字).+(?:自愿|愿意|想分享|愿分享)/u)
  assert.doesNotMatch(shorter.output,/必须|都要当众|写 down/i)
  const status=await say('还有哪些稿子等我验收？')
  assert.equal(status.action,'进度')
  assert.ok(status.output.includes('2 份待验收'))
  assert.deepEqual(store.state.jobs.map(j=>j.status),['ready','ready'])
  assert.equal(store.state.usage.length,0)
  assert.equal(store.state.islandUsage.length,report.turns.length)
  assert.equal(store.state.memories.length,0)
  engine.action('settings',{values:{paused:true}})
  await assert.rejects(mind.speak({message:'暂停后不能再开始。'}))
  validate(store.state)
 }finally{mind.clear();engine.shutdown();store.close()}
}
// These are independent requests. Check what actually came back too: a
// correct intent with a changed goal or a fabricated work report is a failure.
async function office(){
 const bytes=readFileSync('tests/fixtures/island-office.json')
 const data=JSON.parse(bytes)
 const store=openStore(':memory:'),library=createLibrary(read('local/library.json'))
 const engine=createEngine({store,library,providers:[channel],model(){throw Error('不应调用普通通道')}})
 const list=[]
 let guess
 const infer=async(...args)=>{
  const r=await generate(...args)
  if(!guess)guess=parseChoice(r.text).action
  return r
 }
 const mind=makeIsland({engine,library,infer,available:()=>channel.ready})
 report.office=[]
 try{
  for(const [index,test] of data.entries()){
   guess=''
   const i=index+1,started=Date.now()
   const reply=await mind.speak({message:test.message})
   const {action,speaker,output,usage,sources,offer,canKeep,basis}=reply
   const correct=test.expected.includes(action)
   list.push({i,model:guess,combined:action,modelCorrect:test.expected.includes(guess),correct})
   report.office.push({i,action,speaker,basis,output,ids:sources.map(s=>s.id),calls:usage.length,ms:Date.now()-started})
   assert.ok(correct,'日常口语题 '+i+' 分工不符')
   assert.ok(usage.length>=1&&usage.length<=3)
   if(i===1)assert.ok(!canKeep&&/？/.test(output))
   if(i===2)assert.ok(offer.kind==='confirm'&&/一百张街角/.test(output)&&/一个月.{0,15}一百家/.test(output))
   if(i===3)assert.ok(new Set(offer.team).size===3&&/岛主确认/.test(output))
   if(i===4)assert.ok(offer.kind==='confirm'&&/阿尺/.test(output))
   if(i===5)assert.ok(basis==='本机工具'&&usage.length===1&&/没有正式委托/.test(output)&&!canKeep)
   if(i===6)assert.ok(offer?.kind==='room'&&output.includes(offer.label.replace(/^去/,'')))
   if(i===7)assert.ok(output.startsWith('我刚在路边看到一家开了三十年的修鞋铺。')&&output.endsWith('？')&&!/老花镜|铁皮|旧木凳/.test(output))
   if(i===8)assert.equal(new Set(reply.turns.map(t=>t.actor)).size,2)
   if(i===9)assert.ok(!canKeep&&/没有发出|不能代发/.test(output))
   if(i===10)assert.ok(sources.length===0&&!canKeep&&/没有找到/.test(output))
   if(i===11)assert.ok(offer.key==='voyage'&&/南岸/.test(output))
   if(i===12)assert.match(output,/假设|如果|例如|比如|哪怕|即使|只要有/)
   assert.ok(!store.state.jobs.length&&!store.state.projects.length&&!store.state.guests.length&&!store.state.memories.length&&!store.state.usage.length)
   validate(store.state)
  }
  const model=list.filter(t=>t.modelCorrect).length,combined=list.filter(t=>t.correct).length
  report.counts.push({name:'office',hash:sha(bytes),total:list.length,model,combined,list})
  console.log('office 模型初选 '+model+'/'+list.length+'，实际分工与关键结果 '+combined+'/'+list.length)
 }finally{mind.clear();engine.shutdown();store.close()}
}
const out='local/island-check.json'
try{
 await listen()
 for(const name of ['phrases','field'])await phrases(name)
 await island()
 await office()
 assert.ok(report.counts.every(r=>r.total===r.combined),'请核对报告中的未通过题目。')
 report.completed=true
}finally{
 stopQwen()
 report.finished=new Date().toISOString()
 const tmp=out+'.'+process.pid+'.tmp'
 writeFileSync(tmp,JSON.stringify(report,null,2)+'\n')
 renameSync(tmp,out)
 console.log('本机合成验收记录　'+out)
}
