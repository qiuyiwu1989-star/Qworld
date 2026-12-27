// No network, disk database, client processes or private snapshots. All replies,
// shelf records, handoffs and memory entries in this suite are synthetic.
import test from 'node:test'
import assert from 'node:assert/strict'
import {setImmediate as nextTurn} from 'node:timers/promises'
import {createEngine} from '../src/runtime/engine.js'
import {openStore,backup,inspectBackup,validate} from '../src/runtime/store.js'
import {dayKey,latest,stats} from '../src/shared/catalog.js'
import {decodeReply} from '../src/bridge/text.js'
import {createLibrary} from '../src/library/index.js'
import {makeHistory} from '../server.mjs'

const record={id:'paper-1',kind:'笔记',title:'观察位置',source:'合成课堂',summary:'观察位置会改变看到的景色。',url:'https://qiuyiwu.com/example/'}
const conversation={type:'chat',owner:'hermes',provider:'codex',title:'这个角度还可以看到什么？'}
const circle={type:'round',owner:'hermes',team:['hermes','fande'],provider:'codex',title:'怎样做一次观察？',goal:'给出一个可以尝试的步骤'}
const local={type:'task',owner:'fande',provider:'local',skill:'research',title:'观察位置',goal:'核对来源'}
function scenario(t,reply=async()=>({text:'合成回复'})){
  const store=openStore(':memory:'),sends=[]
  let engine
  function boot(entries){
    engine?.shutdown()
    engine=createEngine({
      store,library:createLibrary(entries),providers:[{name:'codex',ready:true},{name:'claude',ready:true}],
      model:async(provider,prompt,signal)=>{
        sends.push({provider,prompt,signal})
        return reply(sends.length)
      },
    })
  }
  boot([record])
  const job=id=>store.state.jobs.find(j=>j.id===id)
  const post=(type,b)=>engine.action(type,b)
  function dispatch(b){
    const {key}=post('preview',b)
    return post('submit',{...b,confirmation:key}).id
  }
  async function until(id,status){
    for(let i=0;i<32;i++){
      if(job(id)?.status===status)return job(id)
      await nextTurn()
    }
    assert.fail('未达到 '+status+'，实际为 '+job(id)?.status+' '+latest(job(id))?.error)
  }
  t.after(()=>{
    try{validate(store.state)}finally{engine.shutdown();store.close()}
  })
  return {post,dispatch,store,job,sends,until,boot,state:()=>engine.getState(),fault:()=>engine.queueFault}
}

test('取消后立刻重提，第一稿迟到不能覆盖第二稿或清除它的发送凭据',async t=>{
  const old=Promise.withResolvers()
  const {dispatch,post,until,sends,store}=scenario(t,n=>n===1?old.promise:{text:'第二稿已完成'})
  const id=dispatch(conversation)
  await until(id,'running')
  post('decision',{id,n:1,action:'cancelled'})
  assert.equal(sends[0].signal.aborted,true)
  assert.equal(dispatch({id,n:1,title:'第二次询问'}),id)
  old.resolve({text:'已取消的内容'})
  const j=await until(id,'ready')
  assert.equal(store.calls,2)
  assert.equal(sends.length,2)
  assert.match(sends[1].prompt,/第二次询问/)
  assert.deepEqual(j.versions.map(v=>[v.status,v.output]),[['cancelled',''],['ready','第二稿已完成']])
  assert.equal(j.versions[0].steps.length,0)
})

test('排队的圆桌提前占用预算，改低上限后只能完成已发出的一步',async t=>{
  const first=Promise.withResolvers()
  const {dispatch,post,until,sends,store}=scenario(t,()=>first.promise)
  post('settings',{values:{limit:2}})
  const id=dispatch(circle)
  assert.throws(()=>post('preview',conversation),/上限/)
  await until(id,'running')
  assert.equal(store.calls,1)
  assert.throws(()=>post('preview',conversation),/上限/)
  post('settings',{values:{limit:1}})
  first.resolve({text:'第一个岗位的观点'})
  const stopped=await until(id,'blocked')
  assert.equal(sends.length,1)
  assert.equal(latest(stopped).steps.length,1)
  assert.equal(latest(stopped).output,'')
  assert.throws(()=>post('decision',{id,n:1,action:'accepted'}))
  assert.equal(store.calls,1)
  const offline=post('submit',local)
  await until(offline.id,'ready')
  assert.equal(store.calls,1)
})

test('恢复旧档和撤销恢复都保留当天已耗预算，恢复前的预览不再生效',async t=>{
  const {store,until,dispatch,post,sends}=scenario(t)
  const before=backup(store.state)
  const draft=post('preview',conversation)
  const id=dispatch(conversation)
  await until(id,'ready')
  post('settings',{values:{limit:2}})
  const {digest}=post('inspect',{backup:before})
  post('restore',{backup:before,digest,revision:store.state.revision})
  assert.equal(store.state.settings.paused,true)
  assert.equal(store.state.settings.limit,2)
  assert.equal(store.calls,1)
  assert.equal(store.state.jobs.length,0)
  post('settings',{values:{paused:false}})
  assert.throws(()=>post('submit',{...conversation,confirmation:draft.key}),/预览/)
  post('rollback',{digest:post('rollbackInfo',{}).digest,revision:store.state.revision})
  assert.equal(store.calls,1)
  assert.equal(store.state.settings.paused,true)
  assert.equal(store.state.jobs[0].id,id)
  assert.equal(sends.length,1)
})

test('只使用选中的小队记忆，不带初判；更换通道或参会者必须重新确认',async t=>{
  const {post,until,sends}=scenario(t)
  const team=post('memory',{scope:'team',team:['fande','hermes'],text:'共用观察材料',until:dayKey()})
  post('memory',{scope:'team',team:['fande','hermes'],text:'另一次小队经历'})
  const expired=post('memory',{scope:'personal',text:'过期材料',until:'2000-01-01'})
  const req={...circle,memoryIds:[team.id],prior:'独立的个人初判'}
  assert.throws(()=>post('preview',{...req,team:['hermes','claude']}),/范围/)
  assert.throws(()=>post('preview',{...req,memoryIds:[expired.id]}),/过期/)
  const {key,prompts}=post('preview',req)
  assert.throws(()=>post('submit',{...req,provider:'claude',confirmation:key}),/预览/)
  const {id}=post('submit',{...req,confirmation:key})
  const job=await until(id,'ready')
  assert.equal(sends.length,2)
  assert.deepEqual(sends.map(s=>s.prompt),prompts.map(p=>p.prompt))
  for(const {prompt,provider} of sends){
    assert.equal(provider,'codex')
    assert.ok(prompt.includes('共用观察材料'))
    assert.ok(!prompt.includes('另一次小队经历'))
    assert.ok(!prompt.includes('独立的个人初判'))
  }
  assert.deepEqual(latest(job).steps.map(x=>x.actor),req.team)
  assert.throws(()=>post('submit',{...req,confirmation:key}),/预览/)
})

test('项目材料只随该项目返工，不传给同一居民的下一次委托',async t=>{
  const {dispatch,post,until,sends}=scenario(t)
  const id=dispatch(circle)
  await until(id,'ready')
  const {id:note}=post('memory',{scope:'project',job:id,text:'项目特定的约束'})
  assert.throws(()=>post('preview',{...circle,memoryIds:[note]}),/范围/)
  post('decision',{id,n:1,action:'changes',note:'逐项说明'})
  dispatch({id,n:1,memoryIds:[note]})
  const j=await until(id,'ready')
  assert.equal(j.versions.length,2)
  assert.equal(sends.length,4)
  assert.ok(sends.slice(0,2).every(s=>!s.prompt.includes('项目特定的约束')))
  assert.ok(sends.slice(2).every(s=>s.prompt.includes('项目特定的约束')&&s.prompt.includes('逐项说明')))
})

test('只从合成客户端事件中提取已完成答复和用量，不保留过程文本',()=>{
  const log=[
    {type:'thread.started',thread_id:'session'},
    {type:'item.completed',item:{type:'agent_message',text:'草稿'}},
    {type:'item.completed',item:{type:'agent_message',text:'正式结果'}},
    {type:'turn.completed',usage:{input_tokens:9,output_tokens:6}},
  ]
  const encode=xs=>xs.map(v=>JSON.stringify(v)).join('\n')
  assert.deepEqual(decodeReply('codex',encode(log)),{text:'正式结果',usage:{input:9,output:6}})
  assert.throws(()=>decodeReply('codex',encode(log.slice(0,-1))))
  assert.throws(()=>decodeReply('codex',encode([...log,{type:'turn.failed'}])))
  const item={subtype:'success',result:'文字稿',session_id:'test',usage:{input_tokens:12,output_tokens:3},total_cost_usd:.001}
  assert.deepEqual(decodeReply('claude',JSON.stringify(item)),{text:'文字稿',usage:{input:12,output:3,usd:.001}})
  assert.throws(()=>decodeReply('claude',JSON.stringify({...item,is_error:true})))
  const usage={input_tokens:{detail:'合成诊断内容'},output_tokens:-10}
  assert.deepEqual(decodeReply('claude',JSON.stringify({...item,usage,total_cost_usd:'成本明细'})).usage,{input:0,output:0,usd:null})
  assert.deepEqual(decodeReply('codex',encode([...log.slice(0,-1),{type:'turn.completed',usage}])).usage,{input:0,output:0})
})

test('协作索引仅保留摘要和岗位关系，旧收件箱与实际经办人分开',()=>{
  const item={id:'synthetic',topic:'一次跨端协作',from:'claude',by:'codex-m5',to:'codex',
    ts:'2026-12-02T12:23:01+08:00',last:'2026-12-03T02:40:15+08:00',state:'done',
    body:'合成任务正文',path:'设备路径',content:'调试文本',raw:{extra:'额外数据'}}
  assert.deepEqual(makeHistory({at:'today',rows:[item]}),{at:'today',items:[{
    id:'synthetic',topic:'一次跨端协作',from:'claude',by:'codex-m5',to:'codex',date:'2026-12-02',last:'2026-12-03',state:'done',
  }]})
})

test('换书架或恢复旧任务后，采纳前重新核对摘录，保留旧稿并允许退改',async t=>{
  const {post,until,store,boot,job}=scenario(t)
  const {id}=post('submit',{...local,sourceIds:[record.id]})
  const old=latest(await until(id,'ready'))
  assert.deepEqual(old.flags,[])
  assert.equal(old.sources[0].excerpt,record.summary)
  const first=backup(store.state)
  const changed={...record,summary:'另一段观察位置的案例。'}
  boot([changed])
  post('restore',{backup:first,digest:first.digest,revision:store.state.revision})
  post('settings',{values:{paused:false}})
  const revision=store.state.revision
  assert.throws(()=>post('decision',{id,n:1,action:'accepted'}),/来源|摘录/)
  assert.equal(store.state.revision,revision)
  assert.equal(job(id).status,'ready')
  assert.deepEqual(latest(job(id)),old)
  boot([])
  assert.throws(()=>post('decision',{id,n:1,action:'accepted'}),/来源|摘录/)
  post('decision',{id,n:1,action:'changes',note:'请按新书架复核'})
  boot([changed])
  post('submit',{id,n:1})
  await until(id,'ready')
  post('decision',{id,n:2,action:'accepted'})
  assert.equal(job(id).status,'accepted')
  assert.deepEqual(job(id).versions.map(v=>v.sources[0].excerpt),[record.summary,changed.summary])
})

test('本机工具保留原话中的方括号数字，各岗位复查一致，模型仍需有效的引用编号',async t=>{
  const {post,dispatch,until,store}=scenario(t,()=>({text:'结论来自 [42]'}))
  const note={...local,owner:'hermes',team:['hermes','codex-iMacm5','kimi-code'],skill:'notes',context:'会议编号 [42]\n决定周四试讲。'}
  const {id}=post('submit',note)
  const v=latest(await until(id,'ready'))
  assert.match(v.output,/会议编号 \[42\]/)
  assert.deepEqual(v.flags,[])
  assert.ok(v.steps.slice(1).every(s=>!s.output.includes('没有对应来源')))
  post('decision',{id,n:1,action:'accepted'})
  assert.equal(store.calls,0)
  const remote=dispatch({...note,provider:'codex',team:['hermes'],sourceIds:[record.id]})
  const reply=latest(await until(remote,'ready'))
  assert.ok(reply.flags.some(s=>s.includes('[42]')))
  assert.throws(()=>post('decision',{id:remote,n:1,action:'accepted'}),/引用/)
})

test('恢复预览逐稿校验委托、步骤和记忆范围，兼容空数组和采纳后的复盘、撤回与重交',async t=>{
  const {post,until,store,job}=scenario(t)
  const {id}=post('submit',local)
  const check=()=>inspectBackup(backup(store.state))
  assert.equal(check().jobs,1)
  await until(id,'ready')
  post('decision',{id,n:1,action:'accepted'})
  post('decision',{id,n:1,action:'reflect',note:'增加一条不同来源'})
  assert.equal(check().jobs,1)
  post('decision',{id,n:1,action:'reopen',note:'核对一次'})
  assert.equal(check().jobs,1)
  post('submit',{id,n:1,title:'再查观察位置'})
  await until(id,'ready')
  post('decision',{id,n:2,action:'rejected',note:'已改用其他资料'})
  post('memory',{scope:'resident',owner:'fande',text:'本轮的观察记录'})
  post('memory',{scope:'team',team:['hermes','fande'],text:'小队共享记录'})
  post('memory',{scope:'project',job:id,text:'仅限本轮'})
  assert.equal(check().memories,3)
  assert.equal(job(id).versions.length,2)
  const revision=store.state.revision
  for(const [label,change] of Object.entries({
    '第一稿任务快照为空':s=>{s.jobs[0].versions[0].brief=null},
    '第一稿材料类型错误':s=>{s.jobs[0].versions[0].brief.context=[]},
    '交付检查不是列表':s=>{latest(s.jobs[0]).flags='错误'},
    '交付检查项目不是文本':s=>{latest(s.jobs[0]).flags=[{}]},
    '其他岗位的步骤':s=>{latest(s.jobs[0]).steps[0].actor='hermes'},
    '无效的早期版本状态':s=>{s.jobs[0].versions[0].status='running'},
    '记忆更正时间无效':s=>{s.memories[0].updated=null},
    '项目范围遗漏项目':s=>{s.memories[0].job=''},
    '小队范围成员缺失':s=>{s.memories[1].team=['hermes']},
    '个人岗位不存在':s=>{s.memories[2].owner='absent'},
    '记忆到期日无效':s=>{s.memories[2].until='2026-02-30'},
  })){
    const s=structuredClone(store.state)
    change(s)
    const bad=backup(s)
    assert.throws(()=>post('inspect',{backup:bad}),{status:400},label)
    assert.throws(()=>post('restore',{backup:bad,digest:bad.digest,revision}),{status:400},label)
    assert.equal(store.state.revision,revision)
    assert.equal(store.hasRollback,false)
  }
})

test('启动任务写入连续失败时停止派发，保留最后的有效存档，重开前不能自动重派',async t=>{
  const {post,dispatch,state,fault,store,sends,job,boot,until}=scenario(t)
  const id=post('submit',local).id
  const later=dispatch(conversation)
  const saved=structuredClone(store.state)
  const edit=store.edit
  let attempts=0
  store.edit=(...args)=>{
    if(++attempts<=2)throw Object.assign(new Error('合成写入冲突，模拟内部路径'),{status:409})
    return edit(...args)
  }
  for(let i=0;i<7;i++)await nextTurn()
  assert.equal(attempts,2)
  assert.equal(sends.length,0)
  assert.equal(store.calls,0)
  assert.deepEqual(store.state,saved)
  assert.match(state().queueFault,/存档/)
  assert.doesNotMatch(state().queueFault,/内部路径/)
  assert.equal(state().queueFault,fault())
  assert.throws(()=>post('preview',conversation),{status:503})
  assert.throws(()=>post('submit',local),{status:503})
  store.edit=edit
  post('settings',{values:{paused:true}})
  assert.equal(job(id).status,'cancelled')
  assert.equal(job(later).status,'cancelled')
  assert.equal(inspectBackup(backup(store.state)).jobs,2)
  boot([record])
  assert.equal(state().queueFault,'')
  post('settings',{values:{paused:false}})
  await until(post('submit',local).id,'ready')
  assert.equal(sends.length,0)
})

test('通道已发送后若结果与故障记录都无法落盘，仍保留调用预算且不继续发下一岗',async t=>{
  const first=Promise.withResolvers()
  const {dispatch,until,store,state,sends,job}=scenario(t,()=>first.promise)
  const id=dispatch(circle)
  await until(id,'running')
  assert.equal(store.calls,1)
  const edit=store.edit
  let attempts=0
  store.edit=(...args)=>{
    if(++attempts<=2)throw new Error('合成写入失败')
    return edit(...args)
  }
  first.resolve({text:'合成结果'})
  for(let i=0;i<5;i++)await nextTurn()
  assert.equal(attempts,2)
  assert.match(state().queueFault,/存档/)
  assert.equal(store.calls,1)
  assert.equal(sends.length,1)
  assert.equal(latest(job(id)).steps.length,0)
  assert.equal(latest(job(id)).output,'')
})

test('试岗返工不进入正式工作统计，正式委托退回仍然计数',async t=>{
  const {post,dispatch,until,store}=scenario(t)
  const guest=post('guest',{name:'试讲员',role:'试讲',goal:'合成课件'}).id
  const trial=dispatch({...local,skill:'write',owner:guest,provider:'codex'})
  await until(trial,'ready')
  post('decision',{id:trial,n:1,action:'changes',note:'补充条目'})
  const formal=post('submit',local).id
  await until(formal,'ready')
  post('decision',{id:formal,n:1,action:'changes',note:'增加材料'})
  const report=stats(store.state,7)
  assert.deepEqual(report.created.map(j=>j.id),[formal])
  assert.deepEqual(report.returned,[formal])
})

test('本机工具只处理明示输入，预览和提交均拒绝隐藏的记忆及不适用的书架条目',async t=>{
  const {post,until,sends,store}=scenario(t)
  const {id}=post('memory',{scope:'personal',text:'仅限本人选定的记录'})
  const item={...local,skill:'check',owner:'codex-iMacm5',context:'{"id":"demo"}'}
  for(const bad of [{...item,memoryIds:[id]},{...local,memoryIds:[id]},{...item,sourceIds:[record.id]}]){
    assert.throws(()=>post('preview',bad),/记忆|出处/)
    assert.throws(()=>post('submit',bad),/记忆|出处/)
  }
  assert.equal(store.state.jobs.length,0)
  const task=post('submit',{...item,memoryIds:[],sourceIds:[]})
  assert.match(latest(await until(task.id,'ready')).output,/已解析 1 个对象/)
  post('decision',{id:task.id,n:1,action:'changes',note:'再试一稿'})
  assert.throws(()=>post('submit',{id:task.id,n:1,memoryIds:[id]}),/记忆/)
  await until(post('submit',{...local,sourceIds:[record.id]}).id,'ready')
  assert.equal(sends.length,0)
})

test('恢复带在途任务的旧档时只保留已完成步骤，迟到结果不写回、也不触发重发',async t=>{
  const hold=Promise.withResolvers()
  const {post,dispatch,store,sends,job}=scenario(t,n=>n===1?{text:'第一岗已完成'}:hold.promise)
  const id=dispatch(circle)
  for(let i=0;i<8&&sends.length<2;i++)await nextTurn()
  assert.equal(sends.length,2)
  assert.equal(latest(job(id)).steps.length,1)
  const running=backup(store.state)
  const preview=post('inspect',{backup:running})
  post('decision',{id,n:1,action:'cancelled'})
  post('restore',{backup:running,digest:preview.digest,revision:store.state.revision})
  const restored=backup(store.state)
  assert.equal(job(id).status,'blocked')
  assert.equal(store.state.settings.paused,true)
  assert.equal(latest(job(id)).flags,undefined)
  assert.deepEqual(latest(job(id)).steps.map(s=>s.output),['第一岗已完成'])
  assert.equal(inspectBackup(restored).jobs,1)
  hold.resolve({text:'迟到的第二岗'})
  for(let i=0;i<4;i++)await nextTurn()
  assert.equal(sends.length,2)
  assert.equal(store.calls,2)
  assert.deepEqual(store.state,restored.state)
})

test('删除历史对话与记忆后，已交付的旧稿仍可备份和恢复，不重新读取已删除的正文',async t=>{
  const {post,dispatch,store,until,job}=scenario(t)
  const first=dispatch({...conversation,title:'仅出现在旧对话中的合成问题'})
  await until(first,'ready')
  const note=post('memory',{scope:'resident',owner:conversation.owner,text:'即将删除的合成记录'})
  const next=dispatch({...conversation,history:[first],memoryIds:[note.id]})
  await until(next,'ready')
  post('deleteChat',{id:first})
  post('memory',{id:note.id,action:'delete',updated:store.state.memories[0].updated})
  const saved=backup(store.state)
  assert.equal(inspectBackup(saved).jobs,1)
  assert.equal(saved.state.memories.length,0)
  assert.doesNotMatch(JSON.stringify(saved),/仅出现在旧对话中的合成问题|即将删除的合成记录/)
  post('restore',{backup:saved,digest:saved.digest,revision:store.state.revision})
  assert.equal(job(next).status,'ready')
  assert.equal(latest(job(next)).output,'合成回复')
  assert.equal(job(first),undefined)
})

test('同岗位跨通道时只带手选的旧问答，实际经办人与所用通道分别保留',async t=>{
  const {post,dispatch,until,sends,job}=scenario(t,n=>({text:['可引用旧答','未选旧答','新答'][n-1]}))
  const selected=dispatch({...conversation,title:'可引用旧问'})
  await until(selected,'ready')
  const other=dispatch({...conversation,title:'未选旧问'})
  await until(other,'ready')
  const next={...conversation,provider:'claude',history:[selected]}
  assert.throws(()=>post('preview',{...next,owner:'fande'}),/当前居民/)
  const preview=post('preview',next)
  assert.ok(preview.prompts[0].prompt.includes('可引用旧问'))
  assert.ok(preview.prompts[0].prompt.includes('可引用旧答'))
  assert.doesNotMatch(preview.prompts[0].prompt,/未选旧问|未选旧答/)
  const {id}=post('submit',{...next,confirmation:preview.key})
  await until(id,'ready')
  assert.equal(sends[2].prompt,preview.prompts[0].prompt)
  assert.equal(sends[2].provider,'claude')
  assert.deepEqual([selected,id].map(k=>{
    const step=latest(job(k)).steps[0]
    return [step.actor,step.tool]
  }),[['hermes','Codex CLI'],['hermes','Claude CLI']])
})

test('长笔记按行完整交付，最后一行随主稿和步骤一起保留到备份',async t=>{
  const {post,until,store,sends}=scenario(t)
  const context='观察\n'.repeat(5200)+'收尾记录'
  const {id}=post('submit',{...local,owner:'hermes',skill:'notes',context})
  const draft=latest(await until(id,'ready'))
  assert.ok(draft.output.length>48000)
  assert.ok(draft.output.endsWith('第 5201 行　收尾记录'))
  assert.equal(draft.steps[0].output,draft.output)
  post('decision',{id,n:1,action:'accepted'})
  const saved=backup(store.state)
  assert.equal(inspectBackup(saved).jobs,1)
  assert.equal(latest(saved.state.jobs[0]).output,draft.output)
  assert.equal(sends.length,0)
})

test('两个通道保留跨过旧长度上限的完整末句，末尾引用照常核验',async t=>{
  const answer='文'.repeat(15999)+'🌿 保留最后一句 [42]'
  const codex=[
    {type:'item.completed',item:{type:'agent_message',text:answer}},
    {type:'turn.completed',usage:{input_tokens:10,output_tokens:21000}},
  ].map(v=>JSON.stringify(v)).join('\n')
  const claude=JSON.stringify({subtype:'success',result:answer})
  assert.equal(decodeReply('codex',codex).text.endsWith('🌿 保留最后一句 [42]'),true)
  assert.equal(decodeReply('claude',claude).text.endsWith('🌿 保留最后一句 [42]'),true)
  const {post,dispatch,until}=scenario(t,()=>decodeReply('codex',codex))
  const id=dispatch({...local,owner:'claude',provider:'codex',skill:'write'})
  const v=latest(await until(id,'ready'))
  assert.equal(v.output,answer)
  assert.equal(v.steps[0].output,answer)
  assert.ok(v.flags.some(f=>f.includes('[42]')))
  assert.throws(()=>post('decision',{id,n:1,action:'accepted'}),/引用/)
})

test('单条产物或汇总超出可保存长度时停止交付，保留已完成岗位与实际调用次数',async t=>{
  const lengths=[320000,160000,160000,319999]
  const {post,dispatch,until,store}=scenario(t,n=>({text:'文'.repeat(lengths[n-1])}))
  const task=dispatch({...local,provider:'codex',skill:'write'})
  const v=latest(await until(task,'blocked'))
  assert.match(v.error,/过长/)
  assert.equal(v.output,'')
  assert.equal(v.steps.length,0)
  assert.equal(store.calls,1)
  const id=dispatch(circle)
  const summary=latest(await until(id,'blocked'))
  assert.match(summary.error,/过长/)
  assert.equal(summary.output,'')
  assert.deepEqual(summary.steps.map(x=>x.output.length),[160000,160000])
  assert.equal(store.calls,3)
  assert.throws(()=>post('decision',{id,n:1,action:'accepted'}))
  const context=JSON.stringify([{['列'.repeat(8000)]:1},...Array.from({length:48},(_,id)=>({id}))])
  const check=post('submit',{...local,owner:'codex-iMacm5',skill:'check',context})
  const result=latest(await until(check.id,'blocked'))
  assert.match(result.error,/过长/)
  assert.equal(result.steps.length,0)
  assert.equal(store.calls,3)
  const atLimit=dispatch(conversation)
  assert.equal(latest(await until(atLimit,'ready')).output.length,319999)
  assert.equal(store.calls,4)
  assert.equal(inspectBackup(backup(store.state)).jobs,4)
})

test('异常信息仅保留明确给用户的提示，底层诊断、状态码和不规范异常不会写入存档',async t=>{
  const {post,dispatch,until,store,state}=scenario(t,n=>{
    if(n===1)throw new Error('合成内部路径和诊断')
    if(n===2)throw Object.assign(new Error('合成未公开异常'),{status:503,safe:true})
    if(n===3)throw null
    return decodeReply('codex',JSON.stringify({type:'turn.failed',error:'合成原始错误详情'}))
  })
  for(let i=0;i<4;i++){
    const id=dispatch({...conversation,title:'模拟输入 '+i})
    const v=latest(await until(id,'blocked'))
    assert.ok(v.error)
    if(i===3)assert.match(v.error,/Codex 未完成回答/)
  }
  const broken=post('submit',{...local,skill:'check',owner:'codex-iMacm5',context:'[说明]'})
  assert.match(latest(await until(broken.id,'blocked')).error,/无法解析 JSON/)
  assert.doesNotMatch(JSON.stringify(backup(store.state)),/合成内部路径|合成未公开异常|合成原始错误详情/)
  assert.equal(store.calls,4)
  assert.equal(state().queueFault,'')
})
