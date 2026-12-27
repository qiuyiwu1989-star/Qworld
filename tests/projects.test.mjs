// Disposable ledgers, synthetic responses and shelf only. No external clients.
import test from 'node:test'
import assert from 'node:assert/strict'
import {setImmediate as turn} from 'node:timers/promises'
import {mkdtempSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {createLibrary} from '../src/library/index.js'
import {createEngine} from '../src/runtime/engine.js'
import {openStore,backup,inspectBackup,validate} from '../src/runtime/store.js'
import {collaborations} from '../src/projects/view.js'
import {latest,suggestions} from '../src/shared/catalog.js'
import {measure} from '../src/progress/stats.js'

const project={name:'合成观察课',goal:'本机专用项目目标',lead:'hermes',team:['hermes','fande'],due:'2032-06-02'}
const notes={type:'task',skill:'notes',owner:'hermes',team:project.team,title:'课堂记录',context:'决定观察云朵。\n待办 制作记录卡。',goal:'分清结论和待办',provider:'local'}
const round={type:'round',owner:'hermes',team:project.team,title:'如何避免只看颜色？',goal:'给出可复核的观察方法',provider:'codex',prior:'私有初判留在手帐'}
const exercise={question:'换成观察树影，要记录什么？',before:'先比较颜色。',dissent:'天气也会改变颜色。',after:'保持观察时间和位置相同。',outcome:'对比同一把尺子量到的长度。'}
function lab(t,{reply=async()=>({text:'合成岗位答复'}),disk=false}={}){
  const root=disk?mkdtempSync(join(tmpdir(),'yi-projects-')):null
  const sent=[]
  let engine,store
  const close=()=>{engine?.shutdown();store?.close();store=null;engine=null}
  function start(){
    close()
    store=openStore(root?join(root,'synthetic.sqlite'):':memory:')
    engine=createEngine({store,library:createLibrary([]),providers:[{name:'codex',ready:true}],model:async(provider,prompt,signal)=>{
      sent.push({provider,prompt,signal})
      return reply(sent.length)
    }})
  }
  start()
  t.after(()=>{
    try{validate(store.state)}finally{close();if(root)rmSync(root,{recursive:true,force:true})}
  })
  const state=()=>store.state
  const post=(kind,body)=>engine.action(kind,body)
  const job=id=>state().jobs.find(j=>j.id===id)
  const folder=id=>state().projects?.find(p=>p.id===id)
  const create=(data={})=>post('project',{action:'create',...project,...data}).id
  const edit=(id,action,extra={})=>post('project',{action,id,updated:folder(id).updated,...extra})
  const linked=(id,b=notes)=>({...b,projectId:id,projectUpdated:folder(id).updated})
  const submit=b=>{
    const {key}=post('preview',b)
    return post('submit',{...b,confirmation:key}).id
  }
  const decide=(id,action,note='')=>post('decision',{id,n:job(id).versions.length,status:job(id).status,action,note})
  async function until(id,status='ready'){
    for(let i=0;i<32;i++){
      if(job(id)?.status===status)return job(id)
      await turn()
    }
    assert.fail('预期 '+status+'，实际 '+job(id)?.status+' '+latest(job(id)).error)
  }
  return {state,post,job,folder,create,edit,linked,submit,decide,until,sent,restart:start}
}

test('项目分工只保存在本机，调整负责人后拒绝旧编辑、旧委托和旧预览凭据',async t=>{
  const x=lab(t),id=x.create()
  const original=x.folder(id)
  assert.deepEqual(original.team,['hermes','fande'])
  const plan=x.linked(id,round)
  const {key}=x.post('preview',plan)
  x.edit(id,'edit',{...project,lead:'fande',goal:'已改为核对步骤'})
  assert.deepEqual(x.folder(id).team,['fande','hermes'])
  assert.ok(x.folder(id).updated>original.updated)
  const revision=x.state().revision
  assert.throws(()=>x.post('project',{...project,action:'edit',id,updated:original.updated}),{status:409})
  assert.throws(()=>x.post('preview',plan),{status:409})
  assert.throws(()=>x.post('submit',{...plan,confirmation:key}),{status:409})
  assert.throws(()=>x.post('submit',{...x.linked(id,round),confirmation:key}),{status:409})
  assert.equal(x.state().revision,revision)
  assert.deepEqual(x.folder(id).tasks,[])
  assert.equal(x.state().usage.length,0)
  assert.equal(x.sent.length,0)
  const task=x.submit(x.linked(id,round))
  await x.until(task)
  assert.deepEqual(x.folder(id).tasks,[task])
  assert.equal(x.folder(id).lead,'fande')
  assert.equal(x.job(task).owner,'hermes')
  for(const s of x.sent)assert.doesNotMatch(s.prompt,/合成观察课|本机专用项目目标|已改为核对步骤|私有初判/)
})

test('从项目派单必须限定在当前小队，成员资格不授予记忆访问权',async t=>{
  const x=lab(t),id=x.create()
  const note=x.post('memory',{scope:'resident',owner:'hermes',text:'仅个人可见的小记'})
  const pair=x.post('memory',{scope:'team',team:['fande','hermes'],text:'选中这一条才共享'})
  assert.throws(()=>x.post('preview',x.linked(id,{...round,team:['hermes','claude']})),/项目/)
  assert.throws(()=>x.post('preview',x.linked(id,{...round,memoryIds:[note.id]})),/范围/)
  assert.throws(()=>x.post('preview',x.linked(id,{...round,owner:'claude'})),/项目/)
  const task=x.submit(x.linked(id,{...round,memoryIds:[pair.id]}))
  await x.until(task)
  assert.equal(x.sent.length,2)
  for(const s of x.sent){
    assert.ok(s.prompt.includes('选中这一条才共享'))
    assert.ok(!s.prompt.includes('仅个人可见的小记'))
  }
  const original=structuredClone(x.job(task))
  x.edit(id,'edit',{...project,lead:'claude',team:['claude']})
  assert.deepEqual(x.job(task),original)
  assert.deepEqual(x.folder(id).tasks,[task])
  assert.throws(()=>x.post('preview',x.linked(id,round)),/项目/)
  assert.equal(x.sent.length,2)
})

test('分工变更与收录同用版本检查，取消后才能归档，重开和移除都保留原件',async t=>{
  const held=Promise.withResolvers()
  t.after(()=>held.resolve({text:'已取消的合成回执'}))
  const x=lab(t,{disk:true,reply:()=>held.promise}),id=x.create()
  const stale=x.folder(id).updated
  const live=x.submit(x.linked(id,round))
  await x.until(live,'running')
  assert.throws(()=>x.edit(id,'archive'),/在途/)
  assert.throws(()=>x.post('project',{id,updated:stale,action:'edit',...project}),{status:409})
  x.decide(live,'cancelled')
  held.resolve({text:'已取消的合成回执'})
  await turn()
  const done=x.submit(notes)
  await x.until(done)
  x.decide(done,'accepted','看过原话')
  x.edit(id,'attach',{job:done})
  assert.throws(()=>x.edit(id,'attach',{job:done}),/已在/)
  x.edit(id,'detach',{job:live})
  assert.deepEqual(x.folder(id).tasks,[done])
  const jobs=structuredClone(x.state().jobs)
  assert.throws(()=>x.edit(id,'remove'),/归档/)
  x.edit(id,'archive')
  x.restart()
  assert.equal(x.folder(id).status,'archived')
  for(const action of ['edit','attach','detach'])assert.throws(()=>x.edit(id,action,{...project,job:done}),/归档/)
  assert.throws(()=>x.post('preview',x.linked(id)),{status:409})
  x.edit(id,'reopen')
  assert.equal(x.folder(id).status,'open')
  x.edit(id,'archive')
  x.edit(id,'remove')
  x.restart()
  assert.equal(x.folder(id),undefined)
  assert.deepEqual(x.state().jobs,jobs)
  assert.equal(x.sent.length,1)
})

test('试岗和聊天不能参与正式分工统计、归入项目、设为重要或复验',async t=>{
  const x=lab(t),id=x.create()
  const guest=x.post('guest',{name:'助教',role:'观察记录',goal:'合成试岗'}).id
  assert.throws(()=>x.create({name:'试岗负责人',lead:guest}),/负责人/)
  assert.throws(()=>x.edit(id,'edit',{...project,team:[guest]}),/成员/)
  const trial=x.submit({...notes,skill:'write',owner:guest,team:[guest],provider:'codex'})
  await x.until(trial)
  x.decide(trial,'accepted')
  const chat=x.submit({type:'chat',owner:'hermes',provider:'codex',title:'如何整理观察？'})
  await x.until(chat)
  for(const key of [trial,chat]){
    assert.throws(()=>x.edit(id,'attach',{job:key}),/正式/)
    assert.throws(()=>x.post('importance',{id:key,n:1,important:true}),/正式/)
    assert.throws(()=>x.post('retest',{id:key,n:1,count:0,...exercise}),/正式/)
    for(const invalid of [{important:true},{retests:[{id:'synth',at:Date.now(),n:1,...exercise}]}]){
      const copy=structuredClone(x.state())
      Object.assign(copy.jobs.find(j=>j.id===key),invalid)
      assert.throws(()=>inspectBackup(backup(copy)),{status:400})
    }
  }
  const compatible=structuredClone(x.state())
  for(const j of compatible.jobs)Object.assign(j,{important:false,retests:[]})
  assert.equal(inspectBackup(backup(compatible)).jobs,2)
  assert.deepEqual(collaborations(x.state()),[])
  const corrupted=structuredClone(x.state())
  corrupted.projects[0].team.push(guest)
  assert.throws(()=>inspectBackup(backup(corrupted)),/试岗/)
  x.post('guest',{id:guest,action:'activate'})
  x.edit(id,'edit',{...project,team:[guest]})
  assert.deepEqual(x.folder(id).team,['hermes',guest])
  x.post('guest',{id:guest,action:'retire'})
  assert.equal(inspectBackup(backup(x.state())).projects,1)
  assert.throws(()=>x.edit(id,'edit',{...project,team:[guest]}),/成员/)
})

test('旧手帐缺少项目夹和待办仍可恢复，新增项目与待办后预览计数能随归档、复原变化',async t=>{
  const x=lab(t)
  const id=x.submit({...notes,due:'2000-01-01'})
  await x.until(id)
  const legacy=structuredClone(x.state())
  delete legacy.projects;delete legacy.todos
  const old=backup(legacy)
  const info=x.post('inspect',{backup:old})
  assert.equal(info.projects,0)
  assert.equal(info.todos,0)
  x.post('restore',{backup:old,digest:info.digest,revision:x.state().revision})
  const folder=x.create()
  x.edit(folder,'attach',{job:id})
  const issue=suggestions(x.state()).find(s=>s.ref===id)
  assert.ok(issue)
  const todo=x.post('todo',{action:'add',key:issue.key})
  x.edit(folder,'archive')
  const saved=backup(x.state()),preview=inspectBackup(saved)
  assert.equal(preview.projects,1)
  assert.equal(preview.todos,1)
  x.post('todo',{action:'done',id:todo.id,updated:x.state().todos[0].updated})
  assert.equal(inspectBackup(backup(x.state())).todos,0)
  x.edit(folder,'remove')
  assert.equal(inspectBackup(backup(x.state())).projects,0)
  x.post('restore',{backup:saved,digest:preview.digest,revision:x.state().revision})
  assert.equal(x.folder(folder).status,'archived')
  assert.deepEqual(x.folder(folder).tasks,[id])
  x.edit(folder,'reopen')
  assert.equal(x.state().todos[0].done,false)
  assert.equal(x.sent.length,0)
})

test('恢复前拦住空队伍、无负责人、重复成员、无效日期和失联的任务引用',t=>{
  const x=lab(t),id=x.create()
  const original=x.state().revision
  for(const change of [
    p=>{p.team=[];delete p.lead},p=>{delete p.lead},p=>p.team.reverse(),
    p=>p.team.push(p.lead),p=>p.team.push('unknown'),p=>p.tasks.push('missing-job'),
    p=>{p.due='2027-02-30'},p=>{p.status='unknown'},p=>{p.updated=0},
  ]){
    const copy=structuredClone(x.state())
    change(copy.projects[0])
    const bad=backup(copy)
    assert.throws(()=>x.post('inspect',{backup:bad}),{status:400})
    assert.throws(()=>x.post('restore',{backup:bad,digest:bad.digest,revision:original}),{status:400})
  }
  assert.equal(x.state().revision,original)
  assert.equal(x.folder(id).status,'open')
  const copy=structuredClone(x.state())
  copy.projects[0].name='课堂 A'
  copy.projects.push({...copy.projects[0],id:'another-folder',name:'  课堂 a '})
  assert.throws(()=>inspectBackup(backup(copy)),{status:400})
})

test('重要性、个人复盘和独立复验留在对应稿，重交与并发复验不覆盖旧记录',async t=>{
  const x=lab(t),folder=x.create()
  const id=x.submit(x.linked(folder))
  await x.until(id)
  const once={id,n:1,count:0,...exercise}
  assert.throws(()=>x.post('retest',once),/先采纳/)
  x.post('importance',{id,n:1,important:true})
  assert.throws(()=>x.post('importance',{id,n:1,important:true}),{status:409})
  x.decide(id,'accepted','已查看原稿')
  for(const key of Object.keys(exercise))assert.throws(()=>x.post('retest',{...once,[key]:' '}))
  assert.throws(()=>x.post('retest',{...once,question:'  '+notes.title+'  '}),/新问题/)
  x.post('retest',once)
  assert.throws(()=>x.post('retest',{...once,question:'来自另一窗口'}),{status:409})
  x.decide(id,'reflect','保留第一稿的复盘')
  const before=measure(x.state()).current
  assert.equal(before.important.length,1)
  assert.equal(before.retests.length,1)
  assert.equal(before.reflected.length,1)
  x.decide(id,'reopen','增加一条记录')
  assert.equal(measure(x.state()).current.accepted.length,0)
  assert.throws(()=>x.post('retest',{...once,count:1}),/先采纳/)
  assert.equal(x.submit({id,n:1,title:'第二份课堂记录'}),id)
  const next=await x.until(id)
  assert.equal(next.important,true)
  assert.equal(next.retests[0].n,1)
  assert.equal(next.retests[0].before,exercise.before)
  assert.equal(next.versions[0].reflection,'保留第一稿的复盘')
  assert.ok(!next.reflection)
  assert.deepEqual(x.folder(folder).tasks,[id])
  x.decide(id,'accepted')
  assert.throws(()=>x.post('retest',{...once,count:1}),{status:409})
  x.post('retest',{...once,n:2,count:1,question:'换成测量温度呢？'})
  const final=measure(x.state()).current
  assert.equal(final.retests.length,2)
  assert.equal(final.unreviewed.length,1)
  assert.deepEqual(x.job(id).retests.map(r=>r.n),[1,2])
  assert.equal(x.state().memories.length,0)
  assert.equal(x.sent.length,0)
  assert.equal(inspectBackup(backup(x.state())).jobs,1)
})

test('组织网络只按同稿有实质输出的步骤连线，分工、聊天、试岗和空步骤均不计',async t=>{
  const x=lab(t),folder=x.create()
  assert.deepEqual(collaborations(x.state()),[])
  const id=x.submit(x.linked(folder))
  await x.until(id)
  x.decide(id,'changes','追加观察时长')
  x.submit({id,n:1,context:notes.context+'\n观察一分钟。'})
  await x.until(id)
  const evidence=collaborations(x.state())
  assert.equal(evidence.length,1)
  assert.deepEqual([evidence[0].from,evidence[0].to],['hermes','fande'])
  assert.deepEqual(evidence[0].records.map(r=>r.n),[1,2])
  assert.ok(evidence[0].records.every(r=>r.job.id===id&&r.mode.includes('复查')))
  const j=structuredClone(x.job(id))
  j.versions[0].steps[0].output=' '
  j.versions[1].steps.push(structuredClone(latest(j).steps[1]))
  const other=['trial','test','demo','simulated'].map(k=>({...j,id:k,[k]:true}))
  const rows=collaborations({jobs:[j,...other,{...j,id:'chat',type:'chat'}]})
  assert.equal(rows.length,1)
  assert.deepEqual(rows[0].records.map(r=>r.n),[2])
  j.versions[1].steps=j.versions[1].steps.slice(0,1)
  assert.deepEqual(collaborations({jobs:[j]}),[])
})

test('同两人轮换主责共用一条协作线，每份证据仍能回查当时的主责和稿次',async t=>{
  const x=lab(t)
  const first=x.submit(notes)
  await x.until(first)
  const second=x.submit({...round,owner:'fande',team:['fande','hermes']})
  await x.until(second)
  for(const jobs of [x.state().jobs,[...x.state().jobs].reverse()]){
    const pairs=collaborations({jobs})
    assert.equal(pairs.length,1)
    const [pair]=pairs
    assert.deepEqual([pair.from,pair.to],['hermes','fande'])
    assert.equal(pair.records.length,2)
    const evidence=new Map(pair.records.map(r=>[r.job.id,[r.job.owner,r.n]]))
    assert.deepEqual(evidence.get(first),['hermes',1])
    assert.deepEqual(evidence.get(second),['fande',1])
  }
})
