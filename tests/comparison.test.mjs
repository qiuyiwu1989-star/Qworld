import test from 'node:test'
import assert from 'node:assert/strict'
import {setImmediate as tick} from 'node:timers/promises'
import {createEngine} from '../src/runtime/engine.js'
import {validate,backup,inspectBackup,openStore} from '../src/runtime/store.js'
import {measure} from '../src/progress/stats.js'
import {suggestions} from '../src/shared/catalog.js'
const body={type:'task',skill:'write',owner:'kimi-code',team:['kimi-code'],demo:true,pair:'',provider:'codex',title:'八本书',goal:'数量和假设',context:'归还一本'}
function session(t,model){
 const store=openStore(':memory:'),requests=[],providers=['codex','claude'].map(name=>({name,ready:true}))
 const engine=createEngine({store,providers,model:async(name,prompt,signal)=>{
  requests.push({name,prompt})
  return model?model(name,prompt,signal):{text:name+' 的单独回执'}
 }})
 t.after(()=>{engine.shutdown();validate(store.state);store.close()})
 const state=()=>store.state,act=(name,fields)=>engine.action(name,fields)
 const prepare=b=>({...b,confirmation:act('preview',b).key})
 const send=async b=>{
  const {id}=act('submit',prepare(b))
  for(let n=0;n<60;n++){
   const j=state().jobs.find(j=>j.id===id)
   if(!['queued','running'].includes(j.status))return j
   await tick()
  }
  throw Error('对照未交回')
 }
 return {state,act,requests,send,prepare,providers}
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
