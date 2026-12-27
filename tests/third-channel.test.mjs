import test from 'node:test'
import assert from 'node:assert/strict'
import {setImmediate as tick} from 'node:timers/promises'
import {createEngine} from '../src/runtime/engine.js'
import {backup,inspectBackup,openStore,validate} from '../src/runtime/store.js'
import {measure} from '../src/progress/stats.js'
import {providerName,textProviders} from '../src/shared/catalog.js'

const task={type:'task',provider:'qwen',skill:'brief',owner:'claude',team:['claude'],title:'如何试用',goal:'列出可验收的操作',context:'点名签打开岗位说明。'}
const chat={type:'chat',provider:'qwen',owner:'fande',title:'建议先读哪一段？'}
const pair={type:'task',provider:'codex',skill:'write',owner:'kimi-code',team:['kimi-code'],title:'合成练习',goal:'可复核',demo:true,pair:''}
const round={...task,type:'round',team:['claude','kimi-code'],prior:'仅供自己回看的一句话'}
const receipt={input:20,output:9,usd:0}
function simulation(t,answer=()=>({text:'模拟答复',usage:receipt})){
 const store=openStore(':memory:'),calls=[]
 const qwen={name:'qwen',ready:true,maxChars:4800}
 const providers=[qwen,{name:'codex',ready:true},{name:'claude',ready:true}]
 const engine=createEngine({store,providers,model:async(name,prompt)=>{
  calls.push({name,prompt})
  return answer(name,prompt)
 }})
 t.after(()=>{engine.shutdown();validate(store.state);store.close()})
 const act=(name,b)=>engine.action(name,b),state=()=>engine.getState()
 const preview=b=>act('preview',b)
 const accept=j=>act('decision',{id:j.id,n:j.versions.length,status:'ready',action:'accepted'})
 async function settled(id){
  for(let n=0;n<60;n++){
   const job=store.state.jobs.find(j=>j.id===id)
   if(!['queued','running'].includes(job.status))return job
   await tick()
  }
  throw Error('模拟任务未返回')
 }
 async function send(b){
  const v=preview(b),start=calls.length
  const result=await settled(act('submit',{...b,confirmation:v.key}).id)
  assert.deepEqual(calls.slice(start),v.prompts.map(({prompt})=>({name:v.provider,prompt})))
  return result
 }
 return {act,accept,calls,preview,qwen,send,settled,state,snapshot:()=>backup(store.state)}
}

test('千问排队与回执各只占一次额度，规则工具不占用，确认时重查余量',async t=>{
 const {act,state,preview,settled,send,calls}=simulation(t)
 assert.deepEqual(textProviders,['codex','claude','qwen'])
 assert.equal(providerName.qwen,'本机千问')
 act('settings',{values:{limit:2}})
 const before=preview(pair)
 const queued=act('submit',{...task,confirmation:preview(task).key})
 assert.throws(()=>preview(pair),/上限不足/)
 assert.throws(()=>act('submit',{...pair,confirmation:before.key}),/上限不足/)
 const j=await settled(queued.id)
 assert.equal(j.status,'ready')
 assert.equal(j.versions[0].steps[0].tool,'本机千问')
 assert.equal(state().calls,1)
 assert.equal(state().usage[0].provider,'qwen')
 assert.deepEqual(state().usage[0].usage,receipt)
 assert.throws(()=>preview(pair),/上限不足/)
 assert.equal((await send(chat)).status,'ready')
 assert.throws(()=>preview(task),/上限不足/)
 assert.equal((await send({...task,provider:'local'})).status,'ready')
 assert.equal((await settled(act('submit',{...task,provider:'local'}).id)).status,'ready')
 assert.equal(calls.length,2)
 assert.equal(state().calls,2)
})
test('单份输入按实际提示长度核对，边界可原样发送，提示变化或切换为规则均不能沿用确认',async t=>{
 const {preview,qwen,calls,act,state,send}=simulation(t)
 const seed={...task,context:'开头🌿尾标'}
 const extra=qwen.maxChars-preview(seed).prompts[0].prompt.length
 const limit={...seed,context:'开头🌿'+'字'.repeat(extra)+'尾标'}
 const v=preview(limit)
 assert.equal(v.prompts[0].prompt.length,4800)
 assert.ok(v.prompts[0].prompt.includes(limit.context))
 for(const provider of ['local','codex','claude']){
  assert.throws(()=>act('submit',{...limit,provider,confirmation:v.key}),/重新预览/)
 }
 assert.throws(()=>act('submit',{...limit,context:limit.context.replace('尾标','换稿'),confirmation:v.key}),/重新预览/)
 assert.throws(()=>act('submit',{...limit,context:limit.context+'字',confirmation:v.key}),/4800/)
 assert.throws(()=>preview({...limit,context:limit.context+'字'}),/4800/)
 assert.throws(()=>preview({...task,context:'字'.repeat(16001)}),/16000/)
 qwen.maxChars--
 assert.throws(()=>act('submit',{...limit,confirmation:v.key}),/4799/)
 qwen.maxChars++
 qwen.ready=false
 assert.throws(()=>act('submit',{...limit,confirmation:v.key}),/暂不可用/)
 assert.equal(state().jobs.length+state().calls+calls.length,0)
 qwen.ready=true
 assert.equal((await send(limit)).status,'ready')
 assert.deepEqual(calls,[{name:'qwen',prompt:v.prompts[0].prompt}])
})
test('多人圆桌逐席核算，任一席超限则整单不发，成功后据实计入一个协作通道',async t=>{
 const {preview,qwen,act,calls,state,send,accept}=simulation(t)
 const request={...round,context:'资料'.repeat(1500)+'结束'}
 const v=preview(request)
 const lengths=v.prompts.map(r=>r.prompt.length)
 assert.equal(lengths.length,2)
 assert.ok(lengths[0]+lengths[1]>4800)
 assert.ok(v.prompts.every(r=>r.prompt.includes(request.context)&&!r.prompt.includes(round.prior)))
 qwen.maxChars=Math.max(...lengths)-1
 assert.throws(()=>act('submit',{...request,confirmation:v.key}),/输入上限/)
 assert.throws(()=>preview(request),/输入上限/)
 assert.equal(calls.length,0)
 qwen.maxChars=4800
 const result=await send(request)
 accept(result)
 assert.equal(state().calls,2)
 const current=measure(state()).current
 assert.equal(current.teams.length,1)
 assert.deepEqual(current.teamChannels.map(g=>[g.provider,g.items.length]),[['qwen',1]])
 assert.equal(current.channels.length,0)
 const noReceipt=structuredClone(state())
 for(const u of noReceipt.usage)delete u.usage
 assert.equal(measure(noReceipt).current.teamChannels.length,0)
})
test('千问试岗须由本人验收后转正，仅正式对话按通道计入进度',async t=>{
 const {act,send,accept,preview,state,snapshot}=simulation(t)
 const guest=act('guest',{name:'新成员',role:'校对',goal:'找出未核对的句子'})
 const trial={...task,owner:guest.id,team:[guest.id],skill:'write'}
 assert.throws(()=>preview({...trial,provider:'local'}))
 const j=await send(trial)
 assert.ok(j.trial)
 const activate={id:guest.id,action:'activate',job:j.id,n:1}
 assert.throws(()=>act('guest',activate),/采纳/)
 accept(j)
 act('guest',activate)
 assert.equal(state().guests[0].status,'active')
 assert.equal(measure(state()).current.accepted.length,0)
 for(const provider of ['codex','claude','qwen'])await send({...chat,provider})
 await send({...chat,owner:guest.id})
 await send({...chat,demo:true})
 const counts=s=>Object.fromEntries(measure(s).current.channels.map(g=>[g.provider,g.items.length]))
 assert.deepEqual(counts(state()),{codex:1,claude:1,qwen:2})
 assert.equal(inspectBackup(snapshot()).jobs,6)
 const fake=structuredClone(state())
 for(const j of fake.jobs)if(j.provider==='qwen')j.provider='local'
 for(const u of fake.usage)if(u.provider==='qwen')u.provider='local'
 assert.deepEqual(counts(fake),{codex:1,claude:1})
})
test('失败不会切换模型，修改输入需按原通道重新预览和确认，可恢复两稿及用量',async t=>{
 let fail=true
 const {act,preview,send,state,calls,snapshot,accept}=simulation(t,()=>{
  if(fail)throw Error('模拟设备临时不可用')
  return {text:'修改稿',usage:receipt}
 })
 const first=await send(task)
 assert.equal(first.status,'blocked')
 assert.equal(state().calls,1)
 assert.ok(!Object.hasOwn(state().usage[0],'usage'))
 const next={id:first.id,status:'blocked',n:1,feedback:'请附一步复验方法',context:'更新的验收材料'}
 assert.throws(()=>preview({...next,provider:'claude'}),/执行通道不能更换/)
 assert.throws(()=>preview({...next,context:'长'.repeat(4800)}),/4800/)
 assert.throws(()=>act('submit',next),/重新预览/)
 fail=false
 const retry=await send(next)
 assert.equal(retry.provider,'qwen')
 assert.deepEqual(retry.versions.map(v=>v.status),['blocked','ready'])
 assert.deepEqual(calls.map(c=>c.name),['qwen','qwen'])
 assert.ok(calls[1].prompt.includes(next.context)&&calls[1].prompt.includes(next.feedback))
 accept(retry)
 const archive=snapshot(),stale=preview(chat)
 await send({...chat,provider:'codex'})
 act('restore',{backup:archive,digest:archive.digest,revision:state().revision})
 assert.equal(state().jobs.length,1)
 assert.equal(state().jobs[0].versions.length,2)
 assert.equal(state().calls,3)
 assert.equal(state().settings.paused,true)
 assert.equal(measure(state()).current.accepted[0].provider,'qwen')
 act('settings',{values:{paused:false}})
 assert.throws(()=>act('submit',{...chat,confirmation:stale.key}),/重新预览/)
 assert.equal(calls.length,3)
})
test('旧双通道手帐和无通道名的历史次数仍可回放，未知通道或规则假冒的次数不可导入',async t=>{
 const {act,send,state,snapshot}=simulation(t)
 for(const provider of ['codex','claude'])await send({...chat,provider})
 const old=snapshot().state
 delete old.usage[0].provider
 const archive=backup(old)
 assert.equal(inspectBackup(archive).jobs,2)
 await send(task)
 act('restore',{backup:archive,digest:archive.digest,revision:state().revision})
 assert.deepEqual(state().jobs.map(j=>j.provider),['claude','codex'])
 assert.equal(state().calls,3)
 for(const provider of ['local','unknown','manual']){
  const bad=structuredClone(old)
  bad.usage[0].provider=provider
  assert.throws(()=>inspectBackup(backup(bad)),/用量通道/)
 }
 old.jobs[0].provider='unknown'
 assert.throws(()=>validate(old),/执行通道/)
})
