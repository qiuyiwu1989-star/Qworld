// Exercise the actual registration, trial, assignment and reload paths.
// Only synthetic names, temporary SQLite and an in-process stub. No network.
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {setImmediate as tick} from 'node:timers/promises'
import {openStore,validate} from '../src/runtime/store.js'
import {createLibrary} from '../src/library/index.js'
import {createEngine} from '../src/runtime/engine.js'
import {activityIndex,islandQuestion} from '../src/shared/presence.js'
import {plazaParty,plazaPositions} from '../src/world/plaza.js'

process.umask(0o077)
const tmp=mkdtempSync(join(tmpdir(),'qworld-roster-'))
let store,engine,calls=0
const start=()=>{
 store=openStore(join(tmp,'fixture.sqlite'))
 engine=createEngine({store,library:createLibrary([]),providers:[{name:'qwen',ready:true}],
  model:async()=>{
   calls++
   return {text:'只在本次测试里，记录树影的方向。',usage:{input:10,output:8,usd:0}}
  }})
}
const stop=()=>{engine?.shutdown();store?.close();engine=store=null}
const state=()=>engine.getState()
const post=(op,input)=>engine.action(op,input)
const work=team=>({type:'task',provider:'qwen',skill:'write',team,owner:team[0],
 title:'观察树影',goal:'举一个可记录的特征。',context:'同一棵树在上午和下午各观察一次。'})
async function deliver(team,trial){
 const task=work(team),{key,prompts}=post('preview',task)
 assert.deepEqual(prompts.map(v=>v.actor),team)
 const {id}=post('submit',{...task,confirmation:key})
 const until=performance.now()+5000
 while(performance.now()<until){
  const job=state().jobs.find(j=>j.id===id)
  if(!['running','queued'].includes(job.status)){
   assert.equal(job.status,'ready')
   assert.equal(job.trial,trial)
   assert.deepEqual(job.versions[0].steps.map(s=>s.actor),team)
   return id
  }
  await tick()
 }
 assert.fail('等待测试替身交回超时')
}
try{
 start()
 post('settings',{values:{limit:32}})
 const rows=Array.from({length:100},(_,n)=>({name:'观察员'+String(n+1).padStart(3,'0'),role:n===99?'潮汐记录':'自然观察',goal:'区分观察与推测。'}))
 const ids=rows.map(r=>post('guest',r).id)
 const full=()=>assert.throws(()=>post('guest',{...rows[0],name:'观察员101'}),/最多登记 100 位/)
 full()
 assert.equal(calls,0)
 assert.equal(state().guests.length,100)
 assert.equal(activityIndex(state()).members.size,6)
 assert.throws(()=>post('guest',{id:ids[99],action:'activate'}),/试岗/)
 // One of the qualified roles is at the very end of the stored registry.
 const picked=[...ids.slice(0,21),ids[99]]
 for(const id of picked){
  const job=await deliver([id],true)
  assert.throws(()=>post('guest',{id,job,n:1,action:'activate'}),/采纳/)
  post('decision',{id:job,n:1,status:'ready',action:'accepted',note:'仅验证测试替身的试岗步骤。'})
  post('guest',{id,job,n:1,action:'activate'})
 }
 for(const id of picked.slice(0,2))post('guest',{id,action:'retire'})
 full()
 const active=picked.slice(2),team=active.slice(-6)
 assert.equal(calls,22)
 assert.throws(()=>post('preview',work(active.slice(-7))),/最多|六|6/)
 const id=await deliver(team,false)
 const check=()=>{
  const s=state(),idx=activityIndex(s)
  validate(s)
  assert.equal(s.guests.length,100)
  for(const [status,count] of [['active',20],['retired',2],['trial',78]]){
   assert.equal(s.guests.filter(g=>g.status===status).length,count)
  }
  assert.equal(idx.members.size,26)
  const all=[]
  for(let start=0;start!==null;){
   const page=idx.find('',start)
   assert.equal(page.total,26)
   assert.equal(page.results.length,Math.min(12,26-start))
   all.push(...page.results.map(r=>r.id))
   start=page.next
  }
  assert.equal(all.length,26)
  assert.deepEqual(all.filter(r=>ids.includes(r)),active)
  assert.deepEqual(idx.find('潮汐').results.map(r=>r.id),[ids[99]])
  assert.deepEqual(islandQuestion('我想找观察员100',idx),{kind:'member',id:ids[99]})
  assert.equal(islandQuestion('我想找观察员001',idx),null)
  assert.equal(islandQuestion('我想找观察员090',idx),null)
  assert.deepEqual(idx.work.map(j=>j.id),[id])
  const party=plazaParty([ids[0],ids[89],...team],s)
  assert.deepEqual(party,team)
  assert.equal(plazaPositions(party,s).length,6)
  for(const uid of team)assert.deepEqual(idx.members.get(uid).items.map(j=>j.id),[id])
  assert.equal(calls,28)
 }
 check()
 stop()
 start()
 check()
 full()
 console.log('通过 · 100 个合成扩展岗位，20 在岗、78 试岗、2 停用。第 101 位被拒绝。')
 console.log('通过 · 连同常住伙伴共 26 人可查，分页 12 + 12 + 2。重启后从专长和名字都能找到末位伙伴。')
 console.log('通过 · 6 人到场、7 人委托拒绝。22 次试岗和 6 次正式分工均用测试替身，实际模型调用为零。')
}finally{
 stop()
 rmSync(tmp,{recursive:true,force:true})
}
