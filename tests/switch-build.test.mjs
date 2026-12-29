import test from 'node:test'
import assert from 'node:assert/strict'
import {resolveBuild} from '../scripts/switch-build.mjs'

const release='0.5.0'
function example(current,mode,service={}){
 const calls=[]
 const run=()=>resolveBuild({mode,release,ping:async()=>service.active!==false,wait:async()=>{},api:async(action,payload)=>{
  calls.push(action)
  if(action==='revision'){
   if(service.other)throw Error('另一份应用')
   return {release:current}
  }
  assert.deepEqual(payload,{})
  if(service.busy)throw Error('仍有工作')
  if(!service.stuck)service.active=false
  return {stopped:true}
 }})
 return {run,calls}
}
test('普通打开、检查版本和只启动不会自动停止已有服务，旧协议可辨认',async()=>{
 for(const mode of [undefined,'--version-state','--no-open']){
  for(const current of [undefined,'0.4.1',release]){
   const x=example(current,mode)
   assert.equal(await x.run(),current===release?'current':'legacy')
   assert.deepEqual(x.calls,['revision'])
  }
 }
})
test('确认切换才能请求旧版安全停机，旧版拒绝时不重试、不强停',async()=>{
 for(const current of ['0.4.1',undefined]){
  const x=example(current,'--switch')
  assert.equal(await x.run(),'boot')
  assert.deepEqual(x.calls,['revision','stop'])
  const busy=example(current,'--switch',{busy:true})
  await assert.rejects(busy.run,/仍有工作/)
  assert.deepEqual(busy.calls,['revision','stop'])
  const stalled=example(current,'--switch',{stuck:true})
  await assert.rejects(stalled.run,/还未退出/)
  assert.deepEqual(stalled.calls,['revision','stop'])
 }
})
test('冷启动、同版本、其他安装目录和更新的服务均不会触发停止请求',async()=>{
 const cold=example(undefined,'--switch',{active:false})
 assert.equal(await cold.run(),'boot')
 assert.deepEqual(cold.calls,[])
 const same=example(release,'--switch')
 assert.equal(await same.run(),'current')
 assert.deepEqual(same.calls,['revision'])
 for(const current of ['0.10.0','1.0.0','?','',4,'0.4.1']){
  const x=example(current,'--switch',{other:current==='0.4.1'})
  await assert.rejects(x.run,/另一份应用|版本不同/)
  assert.deepEqual(x.calls,['revision'])
 }
})
