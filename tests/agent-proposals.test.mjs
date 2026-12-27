import test from 'node:test'
import assert from 'node:assert/strict'
import {setImmediate as nextTurn} from 'node:timers/promises'
import {makeIsland} from '../src/island/mind.js'
import {createEngine} from '../src/runtime/engine.js'
import {openStore,backup,inspectBackup,validate} from '../src/runtime/store.js'
import {createLibrary} from '../src/library/index.js'
import {handoffs,transferTotals} from '../src/projects/links.js'

// Both inference paths are injected. The only ordinary model call allowed in
// this file is the explicitly confirmed second revision in the last scenario.
const shelf={id:'a',kind:'书章',source:'合成读本',title:'潮汐观察',summary:'对照两次潮汐观测结果。',
 text:'记录第一条水线，再等待下一轮潮汐。',url:'https://qiuyiwu.com/fixture-not-fetched/tides'}
const project=['请建一个叫「潮声」的项目，由Claude牵头，范德协作，目标是完成三次海浪观测。','O|M5|项目','潮声|完成三次海浪观测|Claude|范德']
const guest=['请增加一位叫「海星」的伙伴，负责校对记录。','N|小邱|校对','海星|记录校对|核对两行数据并列出疑点']
const draft=['为岸边活动写一段开场白。','C|Claude|开场','请找到第一条水线，画在观测表上。']
const answer=text=>({text,usage:{input:41,output:11,usd:0}})
function setup(t,revision){
 const store=openStore(':memory:'),library=createLibrary([{...shelf}])
 const prompts=[],ordinary=[]
 let outputs=[]
 const engine=createEngine({store,library,providers:[{name:'qwen',ready:true,maxChars:4800}],model:async(name,prompt)=>{
  ordinary.push({name,prompt})
  assert.ok(revision,'不应该自动派单')
  return answer(revision)
 }})
 const state=()=>engine.getState()
 const island=makeIsland({engine,library,available:()=>true,infer:async(prompt,signal,options)=>{
  assert.ok(!signal.aborted)
  assert.ok(outputs.length,'推理次数超出剧本')
  prompts.push({prompt,options})
  return answer(outputs.shift())
 }})
 async function talk([message,...parts],previous){
  outputs=parts
  const result=await island.speak({message,previous:previous?.id||''})
  assert.equal(outputs.length,0,'没有调用预期的本机步骤')
  return result
 }
 const job=id=>state().jobs.find(j=>j.id===id)
 const keep=frame=>job(island.keep({id:frame.id}).id)
 const approve=frame=>island.approve({id:frame.id})
 const act=(kind,b)=>engine.action(kind,b)
 const transfers=()=>state().events.filter(e=>e.kind==='handover')
 t.after(()=>{
  try{
   const s=store.state
   assert.equal(inspectBackup(backup(s)).jobs,s.jobs.length)
   assert.equal(s.jobs.filter(j=>j.status==='accepted').length,0,'对话不得代为验收')
   assert.equal(s.usage.length,ordinary.length)
   assert.equal(ordinary.length,revision?1:0)
  }finally{island.clear();engine.shutdown();store.close()}
 })
 return {talk,job,keep,approve,act,transfers,island,state,prompts,ordinary}
}

for(const [kind,scenario,collection] of [['project',project,'projects'],['guest',guest,'guests']]){
 test((kind==='project'?'立项':'试岗')+'提议须独立确认，浏览器不能替换字段、重复写入或用收稿代替确认',async t=>{
  const x=setup(t),proposal=await x.talk(scenario)
  assert.equal(proposal.offer.kind,'confirm')
  assert.equal(proposal.canKeep,false)
  assert.equal(proposal.offer.fields,undefined)
  assert.equal(proposal.invite,undefined)
  assert.throws(()=>x.keep(proposal),{status:409})
  assert.throws(()=>x.approve({id:x.state().islandUsage[0].id}),{status:409})
  for(const patch of [{kind:'project'},{fields:{name:'冒名'}},{name:'替换原名'},{goal:'改写任务'},{team:['hermes']},{status:'active'}]){
   assert.throws(()=>x.island.approve({id:proposal.id,...patch}),{status:400})
  }
  assert.equal(x.state()[collection].length,0)
  const {id,kind:approved}=x.approve(proposal)
  assert.equal(approved,kind)
  assert.throws(()=>x.approve(proposal),{status:409})
  const created=x.state()[collection]
  assert.equal(created.length,1)
  assert.equal(created[0].id,id)
  if(kind==='project'){
   const p=created[0]
   assert.deepEqual([p.name,p.goal,p.team,p.lead,p.tasks],['潮声','完成三次海浪观测',['claude','fande'],'claude',[]])
  }else{
   const g=created[0]
   assert.deepEqual([g.name,g.role,g.status,g.goal],['海星','记录校对','trial','核对两行数据并列出疑点'])
   assert.throws(()=>x.act('guest',{id,action:'activate'}),/采纳/)
  }
  assert.equal(x.state().islandCalls,1)
  assert.equal(x.state().jobs.length,0)
 })
}
test('立项只改名字时保持原目标和明确分工，后续只改目标时保留新名字',async t=>{
 const x=setup(t),first=await x.talk(project)
 const renamed=await x.talk(['改名为「新潮声」。','E|Claude|改名','新潮声|整理表格|小邱|Kimi'],first)
 for(const word of ['新潮声','完成三次海浪观测','Claude','范德'])assert.ok(renamed.output.includes(word))
 const changed=await x.talk(['目标改成汇总五次潮汐记录。','E|Claude|改目标','新潮声|汇总五次潮汐记录|Kimi|小邱'],renamed)
 assert.equal(x.state().projects.length,0)
 assert.equal(changed.action,'立项')
 assert.ok(changed.output.includes('汇总五次潮汐记录'))
 x.approve(changed)
 const [p]=x.state().projects
 assert.deepEqual([p.name,p.goal,p.lead,p.team,p.tasks],['新潮声','汇总五次潮汐记录','claude',['claude','fande'],[]])
})
test('只要求修改目标时，模型自行推荐的新项目名不能替换岛主设定的名字',async t=>{
 const x=setup(t),first=await x.talk(project)
 const changed=await x.talk(['目标改为汇总五次潮汐记录。','E|Claude|改目标','观察周记|汇总五次潮汐记录|Claude|范德'],first)
 x.approve(changed)
 const [p]=x.state().projects
 assert.deepEqual([p.name,p.goal],['潮声','汇总五次潮汐记录'])
})
test('改名时明确说目标不变，确认后必须保留原任务',async t=>{
 const x=setup(t),first=await x.talk(project)
 const renamed=await x.talk(['改名为「海岸小队」，目标不变。','E|Claude|改名','海岸小队|另写一份导览文案|Claude|范德'],first)
 x.approve(renamed)
 const [p]=x.state().projects
 assert.deepEqual([p.name,p.goal],['海岸小队','完成三次海浪观测'])
})
test('重名提议不能覆盖已确认的项目或借用常住岗位身份',async t=>{
 const x=setup(t)
 x.approve(await x.talk(project))
 const existing=structuredClone(x.state().projects[0])
 const duplicate=await x.talk(['请建一个叫「潮声」的项目，目标是另写一份文案。','O|M5|项目','潮声|另写一份文案|Kimi|小邱'])
 assert.throws(()=>x.approve(duplicate),/重名/)
 assert.deepEqual(x.state().projects,[existing])
 const impersonation=await x.talk(['请登记一个叫「Claude」的校对岗位。','N|小邱|校对','Claude|记录校对|核实两条信息'])
 assert.throws(()=>x.approve(impersonation),/重复/)
 assert.equal(x.state().guests.length,0)
})
test('修改试岗人选昵称只动名字，授权后仍为候选且没有任何正式任务',async t=>{
 const x=setup(t),first=await x.talk(guest)
 const next=await x.talk(['改名为「海风」。','E|Claude|改名','海风|其他岗位|另一件试做任务'],first)
 assert.equal(next.action,'入职')
 assert.equal(x.state().guests.length,0)
 x.approve(next)
 const [g]=x.state().guests
 assert.deepEqual([g.name,g.role,g.goal,g.status],['海风','记录校对','核对两行数据并列出疑点','trial'])
 assert.equal(g.qualification,undefined)
 assert.equal(x.state().jobs.length,0)
})
test('停用期间不得确认，忘记、清空或过期的邀请不再有效',async t=>{
 let at=Date.now()
 t.mock.method(Date,'now',()=>at)
 const x=setup(t),settings=values=>x.act('settings',{values})
 for(const [disable,enable] of [[{paused:true},{paused:false}],[{islandLimit:0},{islandLimit:40}],[{limit:0},{limit:8}]]){
  const a=await x.talk(project),b=await x.talk(guest)
  settings(disable)
  assert.throws(()=>x.approve(a),{status:409})
  assert.throws(()=>x.approve(b),{status:409})
  // The HTTP host clears in-memory frames whenever a channel is disabled.
  x.island.clear()
  settings(enable)
  assert.throws(()=>x.approve(a),{status:409})
  assert.throws(()=>x.approve(b),{status:409})
 }
 const gone=await x.talk(project)
 x.island.forget({ids:[gone.id]})
 assert.throws(()=>x.approve(gone),{status:409})
 const stale=await x.talk(guest)
 at=stale.expires
 assert.throws(()=>x.approve(stale),{status:409})
 assert.equal(x.state().projects.length+x.state().guests.length,0)
})
test('咨询是否建项目或增加岗位不会创建可确认的写入请求',async t=>{
 const x=setup(t)
 for(const question of [['要不要建一个新的项目？','O|M5|项目'],['如何增加一位新伙伴？','N|小邱|岗位']]){
  const result=await x.talk(question)
  assert.notEqual(result.offer?.kind,'confirm')
  assert.throws(()=>x.approve(result),{status:409})
 }
 assert.equal(x.state().projects.length+x.state().guests.length,0)
})
test('明确指定第二位为负责人时，发言顺序和中英文空格不应改变牵头人',async t=>{
 const x=setup(t)
 const proposal=await x.talk(['请建一个叫「观潮」的项目，Claude 协作，由 Kimi 牵头，目标是核对三次记录。','O|M5|项目','观潮|核对三次记录|Kimi|Claude'])
 x.approve(proposal)
 assert.equal(x.state().projects[0].lead,'kimi-code')
})

for(const [name,message,goal] of [
 ['一百张街角','把『一百张街角』单独开个项目吧，接下来一个月我要拍齐一百家街边小店。','接下来一个月我要拍齐一百家街边小店'],
 ['河岸声音','新建「河岸声音」项目，未来 6 周，我要采集 12 种声音，最后剪成一段 5 分钟的音频。','未来 6 周，我要采集 12 种声音，最后剪成一段 5 分钟的音频'],
 ['木工档案','请立项，项目名称是木工档案。目标是七月底前访谈三十位木匠，整理成上、下两册。','七月底前访谈三十位木匠，整理成上、下两册'],
 ['M5，十年十问','建一个项目叫「M5，十年十问」吧，一个月内目标是回顾过去 10 个项目的经验。','一个月内回顾过去 10 个项目的经验'],
 ['街巷图鉴','开个项目《街巷图鉴》：先选出 1 条试点街区，年底前完成 25 个街区的图册。','先选出 1 条试点街区，年底前完成 25 个街区的图册'],
 ['旧地图','今年秋天之前走完四条老街，画成一张完整地图。给《旧地图》立个项。','今年秋天之前走完四条老街，画成一张完整地图']
]){
 test('项目建议原样保留名称和完整终点，不能被模型的第一步替代 · '+name,async t=>{
  const x=setup(t)
  const proposal=await x.talk([message,'O|M5|项目','首次采样|完成首条采样并记录原始信息|范德|Kimi'])
  assert.equal(proposal.offer.kind,'confirm')
  assert.ok(proposal.output.includes('「'+name+'」'),proposal.output)
  assert.ok(proposal.output.includes(goal),proposal.output)
  assert.doesNotMatch(proposal.output,/首次采样|完成首条/)
  assert.equal(x.state().projects.length,0)
  x.approve(proposal)
  const [p]=x.state().projects
  assert.deepEqual([p.name,p.goal,p.lead,p.team,p.tasks],[name,goal,'fande',['fande','kimi-code'],[]])
 })
}
test('只指定项目名与人选时仍可建议目标，不能把默认负责人和项目名写进目标',async t=>{
 const x=setup(t)
 const proposal=await x.talk(['请帮我建一个叫「试航」的项目，让 M5 牵头，Claude 协作。','O|M5|项目','另一个名字|先列出三条路线|范德|Kimi'])
 x.approve(proposal)
 const [p]=x.state().projects
 assert.deepEqual([p.name,p.goal,p.lead,p.team],['试航','先列出三条路线','codex-m5',['codex-m5','claude']])
})
test('改目标时引用的新书名不应改掉项目名，协作安排与目标分开',async t=>{
 const x=setup(t),first=await x.talk(project)
 const changed=await x.talk(['目标改为月底前整理三份访谈，做一本叫「潮汐表」的小册子。Claude 牵头，范德协助。','E|Claude|改目标','潮汐表|先做封面|Kimi|小邱'],first)
 x.approve(changed)
 const [p]=x.state().projects
 assert.deepEqual([p.name,p.goal,p.lead,p.team],['潮声','月底前整理三份访谈，做一本叫「潮汐表」的小册子','claude',['claude','fande']])
})
test('口语中的最后一道关是复核建议，保留岛主确认权',async t=>{
 const x=setup(t)
 const proposal=await x.talk(['下周我要办一场小型设计展，谁适合找作品，谁来盯现场，谁把最后一道关？','G|小邱|分工','范德|找作品|M5|盯现场|Kimi|最后一道关'])
 assert.deepEqual(proposal.offer.team,['fande','codex-m5','kimi-code'])
 assert.match(proposal.output,/范德\s+找作品/)
 assert.match(proposal.output,/M5\s+盯现场/)
 assert.match(proposal.output,/Kimi\s+最后把关，交岛主确认/)
 assert.equal(proposal.offer.kind,'meet')
 assert.equal(x.state().jobs.length,0)
})
test('复核或最终验收均交回岛主确认，不能代为批准或采纳',async t=>{
 const x=setup(t)
 for(const action of ['把关','最终验收','拍板','批准','采纳']){
  const proposal=await x.talk(['谁来记笔记，谁来'+action+'？','G|小邱|分工','小邱|记笔记|Kimi|'+action])
  assert.match(proposal.output,/Kimi\s+.+交岛主确认/)
  assert.equal(proposal.offer.kind,'meet')
  assert.throws(()=>x.approve(proposal),{status:409})
 }
 const restricted=await x.talk(['谁来记笔记，谁来直接采纳？','G|小邱|分工'])
 assert.equal(restricted.action,'许可')
 assert.throws(()=>x.approve(restricted),{status:409})
 assert.equal(x.state().jobs.length,0)
})

const critical=['请 Kimi 给刚才的提案挑错。','D|Kimi|反例','只记录一次，分不清瞬间的浪花和稳定水线。']
const relay=['请范德接着改写这份记录。','E|范德|改写','同样的位置各记录两次，再比较两条水线。']
const discussion=['让 Claude 和 Kimi 讨论这个方案。','F|小邱|讨论','先记录观察时刻。','需要控制风向不同的影响。']
test('挑错、接力、讨论都能回到用户选择的那一稿，收下才生成有向交接和一条时间轴事件',async t=>{
 const x=setup(t)
 const first=await x.talk(draft),source=x.keep(first)
 const other=await x.talk(['另拟一份展签。','C|小邱|展签','无关的第二份稿件。'])
 x.keep(other)
 assert.equal(x.transfers().length,0)
 for(const [scenario,action,who] of [[critical,'挑错','kimi-code'],[relay,'接力','fande'],[discussion,'讨论','kimi-code']]){
  const count=x.transfers().length
  const result=await x.talk(scenario,first)
  assert.equal(result.action,action)
  assert.ok(result.handoff)
  assert.ok(x.prompts.at(-1).prompt.includes(first.output))
  assert.ok(!x.prompts.at(-1).prompt.includes(other.output))
  assert.equal(x.transfers().length,count)
  assert.throws(()=>x.island.keep({id:result.id,parent:{id:'other',n:8,actors:['hermes']}}),{status:400})
  const kept=x.keep(result)
  assert.deepEqual(kept.parent,{id:source.id,n:1,actors:['claude']})
  assert.deepEqual([kept.owner,kept.status,kept.versions[0].output],[who,'ready',result.output])
  assert.throws(()=>x.keep(result),{status:409})
  const links=x.transfers().filter(e=>e.ref===kept.id)
  assert.equal(links.length,1)
  assert.equal(links[0].actor,'owner')
  assert.equal(x.transfers().length,count+1)
 }
 assert.deepEqual(transferTotals(handoffs(x.state())),{total:3,accepted:0})
 assert.deepEqual(x.job(source.id),source,'收下接续稿不能改变原稿')
 assert.ok(x.state().jobs.every(j=>j.status==='ready'))
})
test('讨论稿交给第三位时两位实际发言人都有去向，跨单合计仍只算一单',async t=>{
 const x=setup(t)
 const debate=await x.talk(discussion),source=x.keep(debate)
 const actors=debate.turns.map(v=>v.actor)
 assert.deepEqual(actors,['claude','kimi-code'])
 assert.equal(debate.handoff,false)
 const next=await x.talk(relay,debate)
 const kept=x.keep(next)
 assert.deepEqual(kept.parent,{id:source.id,n:1,actors})
 assert.equal(x.transfers().length,1)
 const pairs=handoffs(x.state())
 assert.deepEqual(pairs.map(({from,to})=>[from,to]).sort(),[['claude','fande'],['kimi-code','fande']])
 assert.deepEqual(transferTotals(pairs),{total:1,accepted:0})
 for(const invalid of [{actors:['hermes']},{actors:['claude','claude']},{n:7},{id:kept.id}]){
  const state=structuredClone(x.state())
  Object.assign(state.jobs.find(j=>j.id===kept.id).parent,invalid)
  assert.throws(()=>validate(state),'损坏的交接关系不能进入备份')
 }
})
test('备课的书架查询保留在可查步骤中，作为上游作者的是实际写稿者',async t=>{
 const x=setup(t)
 const found=await x.talk(['潮汐观察','B|Claude|潮汐观察','请先标记岸边水线[1]。'])
 const lesson=x.keep(found)
 assert.deepEqual(lesson.versions[0].steps.map(v=>v.actor),['fande','claude'])
 const result=await x.talk(critical,found)
 const review=x.keep(result)
 assert.deepEqual(review.parent,{id:lesson.id,n:1,actors:['claude']})
 assert.deepEqual(review.versions[0].sources,lesson.versions[0].sources)
 assert.equal(handoffs(x.state()).length,1)
})
test('只聊未收、事后补收与另起写作均不冒充跨单交接；浏览器不能注入父稿',async t=>{
 const x=setup(t)
 const first=await x.talk(draft)
 const critique=await x.talk(critical,first)
 assert.equal(critique.handoff,false)
 const later=x.keep(first)
 const kept=x.keep(critique)
 assert.equal(kept.parent,undefined)
 const unrelated=await x.talk(['请写一个与前文无关的活动标语。','C|Claude|活动','到海边去！'],first)
 assert.equal(unrelated.handoff,false)
 assert.equal(x.keep(unrelated).parent,undefined)
 await assert.rejects(()=>x.island.speak({message:'接着改',previous:first.id,parent:{id:later.id,n:1,actors:['claude']}}),{status:400})
 assert.deepEqual(handoffs(x.state()),[])
 assert.equal(x.transfers().length,0)
})
test('多次接力逐稿连接，撤回会话后原稿、接续和备份凭据都保留',async t=>{
 const x=setup(t)
 const first=await x.talk(draft),a=x.keep(first)
 const second=await x.talk(critical,first),b=x.keep(second)
 const third=await x.talk(relay,second),c=x.keep(third)
 x.island.forget({ids:[first.id,second.id,third.id]})
 assert.deepEqual(x.job(b.id).parent,{id:a.id,n:1,actors:['claude']})
 assert.deepEqual(x.job(c.id).parent,{id:b.id,n:1,actors:['kimi-code']})
 assert.equal(x.transfers().length,2)
 assert.deepEqual(transferTotals(handoffs(x.state())),{total:2,accepted:0})
 assert.deepEqual(x.state().islandUsage.map(turn=>turn.job),[a.id,b.id,c.id])
})
test('原单已经改到第二稿，接续仍精确引用当时读到的第一稿',async t=>{
 const revision='合成第二稿，在纸上标出岸线。'
 const x=setup(t,revision)
 const first=await x.talk(draft),source=x.keep(first)
 x.act('decision',{id:source.id,n:1,status:'ready',action:'changes',note:'换一种写法。'})
 const task={id:source.id,n:1,status:'changes'}
 const preview=x.act('preview',task)
 x.act('submit',{...task,confirmation:preview.key})
 for(let i=0;i<50&&x.job(source.id).status!=='ready';i++)await nextTurn()
 assert.equal(x.job(source.id).versions[1].output,revision)
 assert.deepEqual(x.ordinary,[{name:'qwen',prompt:preview.prompts[0].prompt}])
 const check=await x.talk(critical,first)
 assert.ok(x.prompts.at(-1).prompt.includes(first.output))
 assert.ok(!x.prompts.at(-1).prompt.includes(revision))
 const saved=x.keep(check)
 assert.deepEqual(saved.parent,{id:source.id,n:1,actors:['claude']})
 const [direction]=handoffs(x.state())
 assert.equal(direction.records[0].version.output,first.output)
 assert.equal(x.job(source.id).versions[1].status,'ready')
 assert.equal(saved.status,'ready')
})
