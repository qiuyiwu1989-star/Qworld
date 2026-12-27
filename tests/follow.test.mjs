import test from 'node:test'
import assert from 'node:assert/strict'
import {setTimeout as delay} from 'node:timers/promises'
import {openStore,backup,inspectBackup,validate} from '../src/runtime/store.js'
import {createEngine} from '../src/runtime/engine.js'
import {commonInputs,suggestTeam,focusOf,roster,dayKey,suggestions,latest,active} from '../src/shared/catalog.js'
import {routine,responsibility,agendaOf,seatsFor} from '../src/world/routines.js'

const sample={type:'task',skill:'research',owner:'fande',team:['fande','kimi-code'],provider:'local',goal:'核对出处',title:'光'}
function setup(t,model){
 const source={title:'纸盒',id:'demo',url:'https://qiuyiwu.com/',kind:'方法论',excerpt:'独立材料',field:'text',source:'演练'}
 const library={search:q=>q==='无结果'?[]:[source],verify:c=>c.id===source.id,cite:()=>source}
 const store=openStore(':memory:'),engine=createEngine({store,library,providers:[{name:'codex',ready:true}],model:model||(()=>{throw Error('不应向外发送')})})
 const state=()=>store.state
 t.after(()=>{engine.shutdown();validate(store.state);store.close()})
 const act=(key,p)=>engine.action(key,p)
 const find=id=>state().jobs.find(x=>x.id===id)
 async function send(body){
  const {key}=act('preview',body)
  const {id}=act('submit',{...body,confirmation:key})
  for(let n=0;n<100;n++){
   if(!active(find(id).status))return find(id)
   await delay(3)
  }
  throw Error('等待岗位交付超时')
 }
 return {act,send,find,state}
}
test('按题目区分三类小队，推荐不发出工作，六岗使用各自的提问',t=>{
 const {act,state}=setup(t)
 for(const [title,ids] of [
  ['技术复核',['codex-iMacm5','kimi-code','codex-m5']],
  ['如何设计一节20分钟的课',['claude','fande','kimi-code']],
  ['资料整理',['fande','kimi-code']]
 ]){
  const choice=suggestTeam(title)
  assert.deepEqual(choice.team,ids);assert.equal(choice.owner,ids[0])
  assert.ok(choice.reason.length>8)
 }
 const team=roster.map(r=>r.id)
 const preview=act('preview',{...sample,type:'round',prior:'不外发的判断',team,provider:'codex'})
 assert.equal(preview.prompts.length,6)
 assert.equal(new Set(team.map(id=>focusOf(id))).size,6)
 for(const p of preview.prompts){
  assert.ok(p.prompt.includes(focusOf(p.actor)))
  assert.ok(!p.prompt.includes('不外发的判断'))
 }
 assert.equal(state().usage.length,0);assert.equal(state().jobs.length,0)
})
test('本机建议、待办、过期意见与版本级事件留痕，完成待办不表示采纳',async t=>{
 const {act,state,find,send}=setup(t)
 const j=await send({...sample,due:'2020-01-01'})
 assert.equal(j.status,'ready')
 assert.match(commonInputs(j),/1 条书架出处/)
 const issues=suggestions(state())
 assert.deepEqual(issues.map(x=>x.kind).sort(),['late','sources'])
 assert.throws(()=>act('todo',{action:'add',key:'伪造'}))
 act('todo',{action:'add',key:issues[0].key})
 assert.throws(()=>act('todo',{action:'add',key:issues[0].key}),/已记入/)
 act('dismiss',{id:issues[1].key})
 assert.throws(()=>act('todo',{action:'add',key:issues[1].key}))
 const first=state().todos[0]
 act('todo',{action:'done',...first})
 assert.equal(find(j.id).status,'ready')
 assert.equal(inspectBackup(backup(state())).todos,0)
 assert.throws(()=>act('todo',{action:'reopen',...first}),/已变化/)
 act('todo',{action:'reopen',...state().todos[0]})
 assert.equal(inspectBackup(backup(state())).todos,1)
 for(const n of [1,2]){
  act('decision',{id:j.id,n,action:'changes',note:'改一下'})
  await send({id:j.id,n,title:'检查第 '+(n+1)+' 稿'})
 }
 assert.equal(find(j.id).versions.length,3)
 assert.ok(suggestions(state()).some(x=>x.kind==='rework'))
 assert.deepEqual(state().events.filter(e=>e.kind==='step').map(e=>e.n),[3,3,2,2,1,1])
 const evidence=state().todos[0]
 assert.equal(evidence.n,1)
 act('todo',{action:'remove',...evidence})
 assert.equal(state().events[0].n,1)
 assert.equal(state().todos.length,0)
 assert.equal(state().usage.length,0)
})
test('临期、过期、撤回和删除仅关联原件，不另存敏感原文',t=>{
 const {state,act}=setup(t)
 const d=new Date(2026,11,27,12)
 const until=dayKey(d)
 const {id}=act('memory',{scope:'personal',until:dayKey(),text:'一次性记忆正文'})
 const get=()=>state().memories.find(x=>x.id===id)
 const copy=structuredClone(state());copy.memories[0].until=until
 assert.deepEqual(suggestions(copy,new Date(2026,11,19,23)),[])
 assert.equal(suggestions(copy,new Date(2026,11,20)).at(0).kind,'expiring')
 assert.equal(suggestions(copy,d).at(0).kind,'expiring')
 assert.equal(suggestions(copy,new Date(2026,11,28)).at(0).kind,'expired')
 const [issue]=suggestions(state())
 act('todo',{action:'add',key:issue.key})
 assert.ok(!JSON.stringify(state().todos).includes('一次性记忆正文'))
 act('memory',{action:'withdraw',id,updated:get().updated})
 assert.deepEqual(suggestions(state()),[])
 act('memory',{action:'delete',id,updated:get().updated})
 assert.equal(state().todos.length,0)
 assert.ok(!JSON.stringify(state()).includes('一次性记忆正文'))
})
test('未完成对话可跟办，删除原对话时移除关联，无可见正文残留',async t=>{
 const {state,act,send}=setup(t)
 const j=await send({type:'chat',owner:'claude',title:'私下的问题',provider:'codex'})
 assert.equal(j.status,'blocked')
 const [issue]=suggestions(state())
 assert.equal(issue.kind,'blocked')
 act('todo',{action:'add',key:issue.key})
 act('deleteChat',{id:j.id})
 assert.equal(state().todos.length,0)
 assert.equal(JSON.stringify(state()).includes('私下的问题'),false)
})
test('岛上生活与工作分开，四个时段、恶劣天气与减少动态不写工作记录',t=>{
 const {state}=setup(t)
 const before=structuredClone(state())
 for(let i=0;i<6;i++){
  for(let second=0;second<200;second++){
   assert.equal(routine(i,second,9,'clear',false).toward,0)
   assert.ok(routine(i,second,21,'clear').toward<1)
   assert.ok(routine(i,second,14,'snow').toward<1)
   if(second<11)assert.equal(routine(i,second,7,'clear').toward,0)
  }
 }
 assert.deepEqual(state(),before)
 const j={type:'round',owner:'claude',team:['claude','fande','kimi-code'],status:'running',id:'temporary',versions:[{actor:'fande',steps:[{actor:'claude'}]}]}
 const s={...state(),jobs:[j]}
 assert.equal(responsibility(s,'fande').badge,'忙碌')
 assert.equal(responsibility(s,'claude').badge,'已交接')
 assert.equal(responsibility(s,'kimi-code').badge,'候场')
 assert.equal(agendaOf(s),j)
 assert.deepEqual(seatsFor(s).participants,[1,4,5])
 assert.equal(seatsFor(s).activity,'working')
 j.status='ready';assert.equal(responsibility(s,'claude').badge,'交付')
 j.status='blocked';assert.equal(responsibility(s,'fande').badge,'需处理');assert.equal(responsibility(s,'claude').badge,'')
 j.status='cancelled';assert.equal(responsibility(s,'claude').badge,'')
 assert.deepEqual(state(),before)
})

test('项目记忆有来源和分工双重范围，变更、移出、补收、归档均不越权',async t=>{
 const {state,act,send}=setup(t,async()=>({text:'试验产物'}))
 const team=['claude','fande'],lead=team[0]
 const data={action:'create',name:'看见颜色',team,lead,goal:'先观察'}
 const {id}=act('project',data)
 const next=act('project',{...data,name:'其他项目'})
 const current=(key=id)=>state().projects.find(p=>p.id===key)
 const patch=(action,k={})=>act('project',{action,id,updated:current().updated,...k})
 const m=act('memory',{scope:'folder',folder:id,folderUpdated:current().updated,text:'合成项目记忆，禁止跨组'})
 const input={type:'task',team,owner:lead,title:'写一条观察记录',goal:'可复验',skill:'write',provider:'codex',memoryIds:[m.id]}
 const from=(key=id)=>({...input,projectId:key,projectUpdated:current(key).updated})
 assert.throws(()=>act('preview',input),/范围/)
 assert.throws(()=>act('preview',from(next.id)),/范围/)
 assert.throws(()=>act('preview',{...input,type:'chat',team:[lead],originFolder:id}),/范围/)
 assert.throws(()=>act('memory',{scope:'folder',folder:id,folderUpdated:1,text:'过时授权'}),/改变/)
 const without=act('preview',{...from(),memoryIds:[]})
 assert.ok(!without.prompts.some(p=>p.prompt.includes('合成项目记忆')))
 const plan=act('preview',from())
 assert.ok(plan.prompts.every(p=>p.prompt.includes('合成项目记忆')))
 const job=act('submit',{...from(),confirmation:plan.key})
 assert.throws(()=>patch('edit',{name:'编辑中',goal:'目标',lead,team}),/正在使用/)
 assert.throws(()=>patch('detach',{job:job.id}),/正在使用/)
 const at=()=>state().jobs.find(j=>j.id===job.id)
 for(let n=0;n<100&&active(at().status);n++)await delay(5)
 assert.equal(at().status,'ready')
 act('decision',{id:job.id,n:1,action:'changes',note:'试一下'})
 const redo={id:job.id,n:1}
 assert.ok(act('preview',redo).prompts[0].prompt.includes('合成项目记忆'))
 patch('edit',{name:'改分工',lead,team:[lead,'hermes'],goal:'换团队试一试'})
 assert.throws(()=>act('preview',redo),/范围/)
 assert.throws(()=>act('preview',{...from(),team:[lead]}),/范围/)
 assert.ok(act('preview',{...redo,memoryIds:[]}))
 patch('edit',{name:'再换回',lead,team,goal:'同一批成员'})
 const other=await send({...input,memoryIds:[]})
 act('decision',{id:other.id,n:1,action:'changes',note:'补收测试'})
 patch('attach',{job:other.id})
 assert.throws(()=>act('preview',{id:other.id,n:1,memoryIds:[m.id]}),/范围/)
 patch('archive')
 assert.throws(()=>act('preview',redo),/范围/)
 patch('reopen')
 patch('detach',{job:job.id})
 assert.throws(()=>act('preview',redo),/范围/)
 patch('archive');patch('remove')
 assert.throws(()=>act('preview',redo),/范围/)
 assert.equal(state().memories.length,1)
 assert.equal(state().jobs.length,2)
})

test('跨单接续只能指向指定稿的实际产物，不自动转发原文、初判和裁决，重做后保留原关联',async t=>{
 const {state,act,send}=setup(t,async()=>({text:'测试意见'}))
 const j=await send({...sample,prior:'仅本人知道的判断'})
 act('decision',{id:j.id,n:1,action:'accepted',note:'本机裁决'})
 const parent={id:j.id,n:1,actors:['fande']}
 const task={type:'task',skill:'write',title:'另起复核',owner:'claude',team:['claude'],goal:'交付例子',provider:'codex',context:'只发送这一小句',parent}
 for(const bad of [{n:3},{actors:[]},{actors:['hermes']},{id:'missing'}]){
  assert.throws(()=>act('preview',{...task,parent:{...parent,...bad}}))
 }
 const {key,prompts}=act('preview',task)
 assert.ok(prompts[0].prompt.includes(task.context))
 for(const disallowed of [j.prior,'本机裁决',latest(j).output,j.id])assert.ok(!prompts[0].prompt.includes(disallowed))
 assert.throws(()=>act('submit',{...task,parent:{...parent,actors:['kimi-code']},confirmation:key}),/重新预览/)
 const child=await send(task)
 assert.deepEqual(child.parent,parent)
 act('decision',{id:j.id,n:1,action:'reopen',note:'又有新发现'})
 await send({id:j.id,n:1,title:'新的稿件'})
 act('decision',{id:child.id,n:1,action:'changes',note:'再试'})
 const next=await send({id:child.id,n:1})
 assert.deepEqual(next.parent,parent)
 assert.equal(state().events.filter(e=>e.kind==='handover').length,1)
 const cyclic=structuredClone(state())
 cyclic.jobs[1].parent={id:child.id,n:1,actors:['claude']}
 assert.throws(()=>inspectBackup(backup(cyclic)),/交接顺序/)
 const invalid=structuredClone(state())
 invalid.jobs[0].parent.n=10
 assert.throws(()=>inspectBackup(backup(invalid)),/原稿/)
})

test('复盘并发有版次，私人内容和撤回说明绝不自动回填到新稿，导出逐稿保留判断依据',async t=>{
 const {pack}=await import('../src/interface/work.js')
 const {state,act,send}=setup(t,async()=>({text:'真实情况由本人核对'}))
 const input={type:'round',team:['claude','kimi-code'],owner:'claude',title:'问一次',goal:'第一稿的验收条件',prior:'我的第一份初判',provider:'codex',due:'2027-01-12'}
 const {id}=await send(input)
 const decide=(action,note,expectedReflection)=>act('decision',{id,n:1,action,note,expectedReflection})
 decide('accepted','首稿采纳理由')
 decide('reflect','第一处私人复盘',0)
 assert.throws(()=>decide('reflect','另一个窗口在写',0),/另一窗口/)
 assert.throws(()=>decide('reflect','另一个旧客户端'),/另一窗口/)
 assert.equal(state().jobs[0].reflection,'第一处私人复盘')
 decide('reflect','本人核对后才覆盖',1)
 decide('reopen','保留在本机的撤回原因')
 const redo={id,n:1,prior:'第二份初判',due:'2027-01-22',goal:'第二稿的验收条件'}
 const {prompts,feedback}=act('preview',redo)
 assert.equal(feedback,'')
 for(const {prompt} of prompts){
  for(const val of [input.prior,redo.prior,'首稿采纳理由','私人复盘','本人核对后才覆盖','撤回原因'])assert.ok(!prompt.includes(val))
  assert.ok(prompt.includes(redo.goal))
 }
 const next=await send(redo)
 assert.equal(next.versions[0].pastDecision,'首稿采纳理由')
 assert.equal(next.versions[1].feedback,'')
 const doc=pack(state(),next)
 for(const val of [input.prior,redo.prior,input.goal,redo.goal,input.due,redo.due,'首稿采纳理由','本人核对后才覆盖','保留在本机的撤回原因'])assert.ok(doc.includes(val),val)
})

test('一岗成功、次岗失败，阻塞指向实际岗位、可导出前稿且不能验收',async t=>{
 const {pack}=await import('../src/interface/work.js')
 let n=0
 const {state,send,act}=setup(t,async()=>{
  n++
  if(n===2)throw Error('次岗演练')
  return {text:'可保留的岗位产物'}
 })
 const j=await send({type:'round',team:['claude','fande','kimi-code'],owner:'claude',title:'问一次',goal:'明确交接',provider:'codex'})
 assert.equal(n,2)
 assert.equal(latest(j).actor,'fande');assert.equal(latest(j).steps.length,1)
 assert.equal(state().events.find(e=>e.kind==='blocked').actor,'fande')
 assert.equal(responsibility(state(),'fande').badge,'需处理')
 const doc=pack(state(),j)
 for(const value of ['可保留的岗位产物','中断岗位　范德','部分交付','Kimi'])assert.ok(doc.includes(value))
 assert.throws(()=>act('decision',{id:j.id,n:1,action:'accepted'}))
})
test('演练标记随返工和跨单接续保留，不写入正式成绩、实际协作图或重要委托',async t=>{
 const {measure}=await import('../src/progress/stats.js')
 const {collaborations}=await import('../src/projects/view.js')
 const {act,send,state}=setup(t)
 const j=await send({...sample,demo:true})
 act('decision',{id:j.id,n:1,action:'changes',note:'再做一次'})
 const second=await send({id:j.id,n:1,demo:false})
 assert.equal(second.demo,true)
 act('decision',{id:j.id,n:2,action:'accepted'})
 const child=await send({...sample,parent:{id:j.id,n:2,actors:['fande']},demo:false})
 assert.equal(child.demo,true)
 act('decision',{id:child.id,n:1,action:'accepted'})
 assert.throws(()=>act('importance',{id:j.id,n:2,important:true}))
 assert.equal(collaborations(state()).length,0)
 const results=measure(state()).current
 for(const k of ['accepted','teams','days','created','returned'])assert.equal(results[k].length,0,k)
})

test('单条试用意见可关联一份改进委托，预览、采纳、再验和删除互不代办',async t=>{
 const {act,state,send}=setup(t)
 const add=(latest,mark,text)=>act('checkin',{action:'add',item:'23',latest,mark,text}).id
 const id=add('','fix','原始反馈仅本人查看')
 const body={...sample,improvement:{item:'23',id}}
 const plan=act('preview',{...body,provider:'codex'})
 assert.ok(!JSON.stringify(plan.prompts).includes('原始反馈'))
 assert.throws(()=>act('submit',{...sample,provider:'codex',confirmation:plan.key}),/重新预览/)
 assert.throws(()=>act('preview',{...body,demo:true}),/正式委托/)
 assert.throws(()=>act('preview',{...body,type:'round',provider:'codex'}),/正式委托/)
 assert.throws(()=>act('preview',{...body,improvement:{item:'18',id}}),/已变化/)
 assert.equal(state().jobs.length,0)
 const j=await send(body)
 assert.equal(state().checkins[0].job,j.id)
 assert.equal(state().usage.length,0)
 assert.ok(!JSON.stringify(j).includes('原始反馈'))
 assert.throws(()=>act('submit',body),/已有改进委托/)
 act('decision',{id:j.id,n:1,action:'changes',note:'重做'})
 await send({id:j.id,n:1})
 act('decision',{id:j.id,n:2,action:'accepted',note:'采纳分析稿'})
 assert.equal(state().checkins[0].mark,'fix')
 const next=add(id,'pass','本人完成复验')
 assert.equal(state().checkins[1].job,j.id)
 assert.equal(inspectBackup(backup(state())).checkins,2)
 const corrupted=structuredClone(state());corrupted.checkins[1].job='gone'
 assert.throws(()=>validate(corrupted),/关联的改进委托/)
 assert.throws(()=>act('submit',body),/已变化/)
 act('checkin',{item:'23',latest:next,id,action:'remove'})
 assert.equal(state().checkins.length,1)
 assert.equal(state().jobs.length,1)
 assert.ok(!JSON.stringify(state()).includes('原始反馈'))
})
test('更新或删除试用意见会阻止另一个窗口重复提交旧委托',t=>{
 const {act,state}=setup(t)
 const add=latest=>act('checkin',{action:'add',item:'36',latest,mark:'fix',text:'需要改进'}).id
 const id=add('')
 const b={...sample,provider:'codex',improvement:{item:'36',id}}
 const {key}=act('preview',b)
 const next=add(id)
 assert.throws(()=>act('submit',{...b,confirmation:key}),/已变化/)
 act('checkin',{action:'remove',item:'36',latest:next,id})
 assert.throws(()=>act('submit',{...b,confirmation:key}),/已变化/)
 assert.equal(state().jobs.length,0)
 assert.equal(state().usage.length,0)
})

test('撤回、退回、取消分别记录，两稿退回触发建议，单纯撤回不触发',async t=>{
 const {act,state,send}=setup(t)
 const {stats}=await import('../src/shared/catalog.js')
 const first=await send(sample)
 for(let n=1;n<=2;n++){
  if(n===2)await send({id:first.id,n:1})
  act('decision',{id:first.id,n,action:'accepted'})
  act('decision',{id:first.id,n,action:'reopen',note:'采纳后想再看'})
 }
 assert.equal(stats(state(),7).returned.length,0)
 assert.ok(!suggestions(state()).some(x=>x.kind==='rework'))
 const second=await send({...sample,title:'另一件事'})
 act('decision',{id:second.id,n:1,action:'changes',note:'换一个角度'})
 act('decision',{id:second.id,n:1,action:'cancelled'})
 await send({id:second.id,n:1})
 act('decision',{id:second.id,n:2,action:'changes',note:'缺依据'})
 assert.deepEqual(stats(state(),7).returned,[second.id])
 assert.deepEqual(suggestions(state()).filter(x=>x.kind==='rework').map(x=>x.ref),[second.id])
})
test('失败后取消再提交，旧稿的失败原因和取消说明都保留在存档及导出中',async t=>{
 const {act,send,state}=setup(t)
 const {pack}=await import('../src/interface/work.js')
 const j=await send({...sample,skill:'check',owner:'codex-iMacm5',team:[],context:'{'})
 assert.equal(j.status,'blocked')
 act('decision',{id:j.id,n:1,action:'cancelled'})
 const revision=await send({id:j.id,n:1,context:'{"id":"1"}'})
 const v=revision.versions[0],print=pack(state(),revision)
 assert.equal(v.status,'cancelled')
 assert.match(v.error,/无法解析 JSON/)
 assert.match(v.cancellation,/已手动取消/)
 assert.ok(print.includes(v.error)&&print.includes(v.cancellation))
 assert.equal(inspectBackup(backup(state())).jobs,1)
})
test('示例不能转正，转正绑定采纳稿，只有在岗成员能加入小队，停用时保留凭据',async t=>{
 const {act,send,state}=setup(t,async()=>({text:'试岗答复'}))
 const {id}=act('guest',{name:'禾苗',role:'观察者',goal:'举出一条听课记录'})
 const body={type:'task',skill:'write',owner:id,provider:'codex',title:'一份试题',goal:'做记录'}
 const activate=(job,n)=>act('guest',{id,action:'activate',job,n})
 const add=()=>act('settings',{values:{team:['fande',id]}})
 const example=await send({...body,demo:true})
 act('decision',{id:example.id,n:1,action:'accepted'})
 assert.throws(()=>activate(example.id,1),/演练示例/)
 assert.throws(add,/转正/)
 const j=await send(body)
 act('decision',{id:j.id,n:1,action:'accepted'})
 assert.throws(()=>activate(j.id,2),/试岗/)
 activate(j.id,1)
 add()
 assert.deepEqual(state().settings.team,['fande',id])
 const g=state().guests[0]
 assert.equal(g.qualification.job,j.id)
 assert.equal(g.qualification.n,1)
 act('decision',{id:j.id,n:1,action:'reopen',note:'需要再核实'})
 assert.equal(inspectBackup(backup(state())).jobs,2)
 act('guest',{id,action:'retire'})
 assert.deepEqual(state().settings.team,['fande'])
 assert.throws(add,/转正/)
 const invalid=structuredClone(state())
 invalid.guests[0].qualification.job=example.id
 assert.throws(()=>validate(invalid),/转正所凭/)
})
