import test from 'node:test'
import assert from 'node:assert/strict'
import {setImmediate as tick} from 'node:timers/promises'
import {createEngine} from '../src/runtime/engine.js'
import {validate,backup,inspectBackup,openStore} from '../src/runtime/store.js'
import {measure} from '../src/progress/stats.js'
import {suggestions} from '../src/shared/catalog.js'
const body={type:'task',skill:'write',owner:'kimi-code',team:['kimi-code'],demo:true,pair:'',provider:'codex',title:'八本书',goal:'数量和假设',context:'归还一本'}
function session(t,model,names=['codex','claude']){
 const store=openStore(':memory:'),requests=[],providers=names.map(name=>({name,ready:true}))
 const engine=createEngine({store,providers,model:async(name,prompt,signal)=>{
  requests.push({name,prompt})
  return model?model(name,prompt,signal):{text:name+' 的单独回执'}
 }})
 t.after(()=>{engine.shutdown();validate(store.state);store.close()})
 const state=()=>store.state,act=(name,fields)=>engine.action(name,fields)
 const prepare=b=>({...b,confirmation:act('preview',b).key})
 const settled=async id=>{
  for(let n=0;n<60;n++){
   const j=state().jobs.find(j=>j.id===id)
   if(!['queued','running'].includes(j.status))return j
   await tick()
  }
  throw Error('对照未交回')
 }
 const send=b=>settled(act('submit',prepare(b)).id)
 return {state,act,requests,send,prepare,providers,settled}
}
test('一条通道或额度不足时不发起对照，取消预览无需扣次',t=>{
 const {providers,act,requests,prepare,state}=session(t)
 providers[1].ready=false
 assert.throws(()=>prepare(body),/不足两条/)
 providers[1].ready=true
 act('settings',{values:{limit:1}})
 assert.throws(()=>prepare(body),/上限不足/)
 act('settings',{values:{limit:2}})
 const step=prepare(body)
 assert.ok(step.confirmation)
 assert.equal(state().usage.length,0);assert.equal(requests.length,0)
 for(const patch of [{prior:'不对外'},{memoryIds:['other']},{team:['claude']},{demo:false},{type:'chat'},{skill:'research'},{sourceIds:['a']}]){
  assert.throws(()=>prepare({...body,...patch}))
 }
})
test('两次预览与确认相互独立，次席没有第一份答案，不能把一份演练算成正式采纳',async t=>{
 const {act,state,send,prepare,requests}=session(t)
 const j=await send(body)
 assert.equal(j.status,'tested')
 const second={...body,provider:'claude',pair:j.id}
 assert.throws(()=>prepare({...second,title:'换一道'}),/不一致/)
 assert.throws(()=>prepare({...second,provider:'codex'}),/另一条/)
 const next=prepare(second)
 assert.equal(requests.length,1)
 assert.throws(()=>act('submit',{...next,pair:''}),/重新预览/)
 const other=await send(second)
 assert.equal(other.status,'tested')
 assert.equal(requests[0].prompt,requests[1].prompt)
 assert.ok(!requests[1].prompt.includes('单独回执'))
 assert.equal(state().usage.length,2)
 assert.equal(measure(state()).current.created.length,0)
 assert.equal(suggestions(state()).length,0)
 assert.throws(()=>act('decision',{id:other.id,n:1,action:'accepted'}))
 assert.throws(()=>act('submit',next),/已经发出或完成/)
 assert.throws(()=>prepare({...second,pair:other.id,provider:'codex'}))
 assert.equal(inspectBackup(backup(state())).jobs,2)
 const changed=structuredClone(state())
 changed.jobs[0].context='更换输入'
 assert.throws(()=>validate(changed),/题目发生变化/)
})
test('第二通道失败时保留首次结果，需重新确认后才可继续，计入已用次数',async t=>{
 let failure=true
 const {send,requests,state}=session(t,async name=>{
  if(name==='codex'&&failure)throw Error('合成中断')
  return {text:'模拟回执'}
 })
 const root=await send({...body,provider:'claude'})
 const second={...body,pair:root.id}
 assert.equal((await send(second)).status,'blocked')
 assert.equal(requests.length,2)
 failure=false
 assert.equal((await send(second)).status,'tested')
 assert.equal(state().usage.length,3)
 assert.equal(state().jobs.length,3)
})

const three=['codex','claude','qwen']
for(const first of three)for(const second of three)if(first!==second){
 test('两条已就绪通道可独立作答及回放 · '+first+' → '+second,async t=>{
  const {send,requests,prepare,state,act,providers}=session(t,null,[first,second])
  const a=await send({...body,provider:first})
  assert.equal(a.status,'tested')
  providers[0].ready=false // 已收到的首答无需再次调用
  const next={...body,provider:second,pair:a.id}
  assert.throws(()=>act('submit',next),/重新预览/)
  assert.throws(()=>prepare({...next,provider:first}),/另一条/)
  assert.throws(()=>prepare({...next,provider:'local'}))
  const b=await send(next)
  assert.equal(b.status,'tested')
  assert.equal(b.pair.from,a.id)
  assert.deepEqual(requests.map(r=>r.name),[first,second])
  assert.equal(requests[1].prompt,requests[0].prompt)
  assert.ok(!requests[1].prompt.includes('单独回执'))
  assert.equal(inspectBackup(backup(state())).jobs,2)
  const invalid=structuredClone(state())
  invalid.jobs[0].provider='local'
  assert.throws(()=>validate(invalid),/对照练习/)
  invalid.jobs[0].provider=first
  assert.throws(()=>validate(invalid),/第一份答复/)
  invalid.jobs[0].provider=second
  invalid.jobs.unshift({...invalid.jobs[0],id:'another-result'})
  assert.throws(()=>validate(invalid),/重复的答复/)
 })
}
test('首答须有两条不同的真实通道，重复探测、规则、人工和未就绪者都不能凑数',t=>{
 const {providers,prepare,act,requests,state}=session(t,null,['qwen','qwen','local','manual','another'])
 const first={...body,provider:'qwen'}
 providers.push({name:'claude',ready:1})
 assert.throws(()=>prepare(first),/不足两条/)
 providers.at(-1).ready=true
 const pending=prepare(first)
 assert.throws(()=>prepare(body),/暂不可用/)
 assert.throws(()=>prepare({...first,provider:'local'}))
 assert.throws(()=>prepare({...first,provider:'another'}),/执行通道/)
 providers.at(-1).ready=false
 assert.throws(()=>act('submit',pending),/不足两条/)
 assert.equal(state().jobs.length+state().usage.length+requests.length,0)
})
test('同题须能原样交给两条通道，首单确认时再次核对输入容量与两次额度',async t=>{
 const {providers,prepare,act,requests,state,send}=session(t,null,['claude','qwen'])
 const first={...body,provider:'claude',context:'字'.repeat(4800)}
 const qwen=providers[1]
 const step=prepare(first)
 qwen.maxChars=4800
 assert.throws(()=>act('submit',step),/完整接收/)
 assert.throws(()=>prepare(first),/完整接收/)
 assert.throws(()=>prepare({...first,provider:'qwen'}),/4800/)
 providers.push({name:'codex',ready:true})
 act('settings',{values:{limit:2}})
 const eligible=prepare(first)
 act('settings',{values:{limit:1}})
 assert.throws(()=>act('submit',eligible),/上限不足/)
 assert.equal(state().jobs.length+state().usage.length+requests.length,0)
 act('settings',{values:{limit:2}})
 const a=await send(first)
 assert.throws(()=>prepare({...first,pair:a.id,provider:'qwen'}),/4800/)
 assert.equal((await send({...first,pair:a.id,provider:'codex'})).status,'tested')
 assert.ok(requests.every(r=>r.prompt.includes(first.context)))
})
test('首答失败不能续题；三选二时不可冒用另一席的确认或加发第三份',async t=>{
 let fail=true
 const {send,act,prepare,requests,state}=session(t,async name=>({text:fail?'':name+' 回执'}),three)
 const first={...body,provider:'qwen'}
 const failed=await send(first)
 assert.equal(failed.status,'blocked')
 assert.throws(()=>prepare({...body,pair:failed.id}),/第一份答复/)
 fail=false
 const a=await send(first)
 const codex=prepare({...body,pair:a.id})
 const claude={...body,provider:'claude',pair:a.id}
 assert.throws(()=>act('submit',{...claude,confirmation:codex.confirmation}),/重新预览/)
 assert.equal((await send(claude)).status,'tested')
 assert.throws(()=>act('submit',codex),/已经发出或完成/)
 assert.deepEqual(requests.map(r=>r.name),['qwen','qwen','claude'])
 assert.equal(state().usage.length,3)
})
test('千问次答失败只扣实际尝试，另一通道须单独预览确认后才能重试',async t=>{
 const {send,act,requests,state}=session(t,async name=>{
  if(name==='qwen')throw Error('合成中断')
  return {text:'答复仅本席可见'}
 },three)
 const a=await send(body)
 const next={...body,pair:a.id,provider:'qwen'}
 assert.equal((await send(next)).status,'blocked')
 assert.equal(state().jobs.find(j=>j.id===a.id).status,'tested')
 const retry={...next,provider:'claude'}
 assert.throws(()=>act('submit',retry),/重新预览/)
 assert.equal(requests.length,2)
 assert.equal((await send(retry)).status,'tested')
 assert.deepEqual(state().usage.map(u=>u.provider),['codex','qwen','claude'])
 assert.ok(requests.every(r=>r.prompt===requests[0].prompt&&!r.prompt.includes('答复仅本席可见')))
 assert.equal(inspectBackup(backup(state())).jobs,3)
})
test('首答在途不可续题，次答排队期间也不能向第三通道重复投递',async t=>{
 const {prepare,act,requests,settled}=session(t,null,three)
 const first=act('submit',prepare({...body,provider:'qwen'}))
 const next={...body,pair:first.id}
 assert.throws(()=>prepare(next),/第一份答复/)
 assert.equal((await settled(first.id)).status,'tested')
 const alternative=prepare({...next,provider:'claude'})
 const other=act('submit',prepare(next))
 assert.throws(()=>act('submit',alternative),/已经发出或完成/)
 assert.equal((await settled(other.id)).status,'tested')
 assert.deepEqual(requests.map(r=>r.name),['qwen','codex'])
})
