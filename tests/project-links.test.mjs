// Synthetic work only. No installed app, persistent data, model or browser.
import test from 'node:test'
import assert from 'node:assert/strict'
import {setImmediate as tick} from 'node:timers/promises'
import {collaborations,handoffs} from '../src/projects/view.js'
import {transferTotals} from '../src/projects/links.js'
import {createEngine} from '../src/runtime/engine.js'
import {openStore,validate} from '../src/runtime/store.js'
import {createLibrary} from '../src/library/index.js'

const actor='claude',review='kimi-code',guest='guest-reader'
const guests=[{id:guest,name:'阿榆',status:'active'}]
const draft=(n,actors,status='accepted')=>({
 n,brief:{title:'标题 '+n},status,output:'交付 '+n,
 steps:actors.map(actor=>({actor,output:'合成产物 '+actor,at:n}))
})
const job=(id,owner,props={})=>({
 id,owner,type:'task',provider:'local',status:'accepted',created:1,team:[owner],
 versions:[draft(1,[owner])],...props
})
const hand=(id,from,to,extra={})=>job(id,to,{
 parent:{id:from.id,n:1,actors:[from.owner]},created:from.created+1,...extra
})
const source=job('source',actor)
const forJobs=(...jobs)=>handoffs({jobs,guests})

test('只在内存提交、验收、转交、返工，同稿为零，跨岗关系只增一次',async t=>{
 const store=openStore(':memory:')
 const engine=createEngine({store,providers:[],library:createLibrary([]),
  model:async()=>assert.fail('本机合成题不得调用模型')})
 t.after(()=>{engine.shutdown();store.close()})
 const post=engine.action
 const submit=async b=>{
  const {id}=post('submit',b)
  const current=()=>store.state.jobs.find(j=>j.id===id)
  for(let i=0;i<50&&['queued','running'].includes(current().status);i++)await tick()
  assert.equal(current().status,'ready')
  return current()
 }
 const decide=(j,action)=>post('decision',{id:j.id,n:j.versions.length,status:'ready',action,note:'合成检查'})
 const input={title:'试讲前要核对什么',goal:'检查遗漏',context:'第一步是邀请两名参与者。',provider:'local'}
 const before=await submit({...input,owner:actor,skill:'brief'})
 decide(before,'accepted')
 const after=await submit({...input,owner:review,skill:'test',context:before.versions[0].output,
  parent:{id:before.id,n:1,actors:[actor]}})
 assert.deepEqual(transferTotals(handoffs(store.state)),{total:1,accepted:0})
 decide(after,'changes')
 const revision=await submit({id:after.id,n:1,feedback:'再逐项核实。'})
 decide(revision,'accepted')
 validate(store.state)
 const pairs=handoffs(store.state)
 assert.deepEqual(collaborations(store.state),[])
 assert.deepEqual(transferTotals(pairs),{total:1,accepted:1})
 assert.equal(pairs.length,1)
 const [edge]=pairs
 assert.deepEqual([edge.from,edge.to,edge.records.length],[actor,review,1])
 assert.equal(edge.records[0].version.n,1)
 assert.equal(edge.records[0].job.versions.at(-1).n,2)
 assert.equal(store.calls,0)
})

test('跨单只用当时选择的供稿人和稿号，圆桌主责、后来的新稿和接续单复核者不补线',()=>{
 const round=job('round',actor,{type:'round',team:[actor,review,'hermes'],
  versions:[draft(1,[actor,review,'hermes'],'changes'),draft(2,[actor,'hermes'])]})
 const next=hand('next',round,guest,{team:[guest,'fande'],versions:[draft(1,[guest,'fande'])],
  parent:{id:round.id,n:1,actors:[review]}})
 const [edge,...extra]=forJobs(next,round)
 assert.equal(extra.length,0)
 assert.deepEqual([edge.from,edge.to],[review,guest])
 assert.equal(edge.records[0].version.brief.title,'标题 1')
 assert.equal(edge.records[0].source.versions.length,2)
 assert.equal(edge.records[0].job.id,'next')
})

test('多人供一单按人分别连线，同一接续单总数、采纳数各计一次，重复步骤和重复 ID 去重',()=>{
 const original=job('original',actor,{team:[actor,review],versions:[draft(1,[actor,review,review])]})
 const follow=hand('follow',original,guest,{parent:{id:'original',n:1,actors:[actor,review,review]}})
 const s={jobs:[follow,structuredClone(follow),original],guests,events:[{kind:'handover'},{kind:'handover'}]}
 const copy=structuredClone(s)
 const pairs=handoffs(s)
 assert.equal(pairs.length,2)
 assert.deepEqual(pairs.map(p=>[p.from,p.to,p.records.length]),[[actor,guest,1],[review,guest,1]])
 assert.deepEqual(transferTotals(pairs),{total:1,accepted:1})
 assert.deepEqual(s,copy)
})

test('同一人自己续写不算交给别人，选择自己的产物和另一岗产物时只保留对方',()=>{
 assert.deepEqual(forJobs(source,hand('self',source,actor)),[])
 const multi=job('multi',actor,{team:[actor,review],versions:[draft(1,[actor,review])]})
 const both=hand('both',multi,actor,{parent:{id:'multi',n:1,actors:[actor,review]}})
 assert.deepEqual(forJobs(multi,both).map(p=>[p.from,p.to]),[[review,actor]])
})

test('双向分别计算，按发起时间倒序，部分中止或待验收不会计作已采纳',()=>{
 const first=hand('first',source,review)
 const back=hand('back',first,actor,{status:'ready',versions:[draft(1,[actor],'ready')]})
 const jobs=['queued','running','blocked','cancelled','changes','rejected'].map((status,i)=>
  hand('other-'+i,source,review,{created:4+i,status,versions:[{n:1,status,steps:[],output:''}]}))
 const pairs=forJobs(source,first,back,...jobs)
 assert.deepEqual(pairs.map(p=>[p.from,p.to]),[[actor,review],[review,actor]])
 assert.deepEqual(pairs[0].records.map(r=>r.at),[9,8,7,6,5,4,2])
 assert.deepEqual(transferTotals(pairs),{total:8,accepted:1})
 assert.deepEqual(transferTotals(pairs.slice(1)),{total:1,accepted:0})
})

test('演练、试岗、测试、模拟、聊天任一端不进入正式跨岗记录，旧交接事件不会补线',()=>{
 for(const flags of [{demo:true},{trial:true},{test:true},{simulated:true},{type:'chat'}]){
  assert.deepEqual(forJobs({...source,...flags},hand('new',source,review)),[])
  assert.deepEqual(forJobs(source,hand('new',source,review,flags)),[])
 }
 assert.deepEqual(handoffs({jobs:[source],events:[{kind:'handover',ref:source.id}]}),[])
})

test('原单、原稿、该岗位的实际产物或接手人不完整时不臆造关系',()=>{
 const child=hand('new',source,review)
 assert.deepEqual(forJobs(child),[])
 for(const changes of [{n:2},{actors:[]},{actors:['hermes']},{id:child.id}]){
  assert.deepEqual(forJobs(source,{...child,parent:{...child.parent,...changes}}),[])
 }
 for(const v of [{output:'  '},{steps:[{actor,output:'  '}]},{steps:[]}]){
  assert.deepEqual(forJobs(child,{...source,versions:[{...source.versions[0],...v}]}),[])
 }
 assert.deepEqual(forJobs(source,{...child,owner:'guest-unknown'}),[])
})

test('已停用的文字岗位仍可追踪历史收发，两端都保留，候选岗位不进入正式统计',()=>{
 const out=hand('out',source,guest)
 const back=hand('back',out,review)
 const s={jobs:[back,out,source],guests:[{...guests[0],status:'retired'}]}
 assert.deepEqual(handoffs(s).map(p=>[p.from,p.to]),[[guest,review],[actor,guest]])
 assert.deepEqual(handoffs({...s,guests:[{...guests[0],status:'trial'}]}),[])
})
