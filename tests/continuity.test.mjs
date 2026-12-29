// All fixtures are synthetic. No persistent journal, model or service is used.
import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {setImmediate as tick} from 'node:timers/promises'
import {mkdtempSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {createLibrary} from '../src/library/index.js'
import {createEngine} from '../src/runtime/engine.js'
import {openStore,backup,inspectBackup,validate} from '../src/runtime/store.js'
import {makeIsland} from '../src/island/mind.js'
import {bookable,venueAt,projectAt,bookmarkFor,resumeProject,continuityRequest} from '../src/shared/continuity.js'

const course={name:'合成课堂',lead:'hermes',team:['hermes','fande'],goal:'练习观察',due:''}
const draft={title:'今天的开场',goal:'观察光线',owner:'claude',output:'  先在纸上写下你的问题。\n',context:'只在已选版本中保留。'}
const done={usage:[{input:20,output:6}],stopped:false}
const question='未决问题，仅书签里可见'
const plot=(fields={})=>({slot:'center',name:'拾光',venueId:randomUUID(),kind:'library',color:'mint',action:'library',host:'fande',...fields})
const island=(name='水星岛',plots=[plot()])=>({id:randomUUID(),name,seed:654,biome:'coast',plots})
const conflict={status:409}

function lab(t,path=':memory:',shelf=[]){
 const store=openStore(path),library=createLibrary(shelf),prompts=[],notified=[]
 const engine=createEngine({store,library,providers:[{name:'qwen',ready:true}],notify:rev=>notified.push(rev),
  async model(provider,prompt){
   prompts.push(prompt)
   return {text:'修改后从树影说起。',usage:{input:18,output:10,usd:0}}
  }})
 const state=()=>engine.getState()
 const post=(action,b)=>engine.action(action,b)
 const project=id=>state().projects.find(p=>p.id===id)
 const create=(name=course.name)=>post('project',{action:'create',...course,name}).id
 const edit=(id,action,fields={})=>post('project',{action,id,updated:project(id).updated,...fields})
 const request=(action,fields)=>continuityRequest(state(),action,fields)
 const save=(action,fields)=>post('continuity',request(action,fields))
 const link=(venueId,projectId)=>save('link',{venueId,projectId})
 const build=(island,remove=false)=>engine.applyBuild({version:state().atlas.version,island,remove})
 const undo=()=>post('undo-build',{version:state().atlas.version})
 const token=()=>{const key=engine.beginIsland();engine.finishIsland(key,done);return key}
 const keep=(fields,body=draft)=>engine.keepIsland(token(),body,fields&&request('keep',fields)).id
 const snapshot=()=>backup(store.state)
 const restore=b=>post('restore',{backup:b,digest:b.digest,revision:state().revision})
 const rejected=(fn,expected=conflict)=>{
  const before=snapshot()
  assert.throws(fn,expected)
  assert.deepEqual(store.state,before.state)
 }
 let closed=false
 const close=()=>{
  if(closed)return
  closed=true
  engine.shutdown()
  try{validate(store.state)}finally{store.close()}
 }
 t.after(close)
 return {store,library,engine,state,post,build,undo,create,project,edit,request,save,link,keep,token,snapshot,restore,rejected,prompts,notified,close}
}

test('场所关联 · 原档只读，真场所按编号跨岛共享，改名互换与改建不改变项目',t=>{
 const x=lab(t),p=x.create(),q=x.create('第二个课题')
 const a=plot({slot:'left'}),b=plot({name:'同伴',kind:'studio'}),c=plot({kind:'workshop'})
 const main=island('海盐岛',[a,b]),next=island('薄荷岛',[c])
 x.build(main);x.build(next)
 const before=x.snapshot()
 assert.equal(before.state.continuity,undefined)
 assert.equal(projectAt(x.state(),a.venueId),null)
 assert.equal(venueAt(x.state(),undefined),null)
 x.link(a.venueId,p);x.link(b.venueId,q);x.link(c.venueId,p)
 for(const z of [a,c])assert.equal(projectAt(x.state(),z.venueId).id,p)
 assert.equal(projectAt(x.state(),b.venueId).id,q)
 assert.equal(x.state().continuity.links.length,3)
 assert.deepEqual(x.state().projects,before.state.projects)
 assert.deepEqual(x.state().atlas,before.state.atlas)
 x.build({...main,plots:[{...b,slot:'left'},{...a,host:'claude',name:'改建的书屋',kind:'cafe',slot:'north-left'}]})
 assert.equal(venueAt(x.state(),a.venueId).slot,'north-left')
 assert.equal(projectAt(x.state(),a.venueId).id,p)
 assert.equal(projectAt(x.state(),b.venueId).id,q)
 const view=x.state()
 view.continuity.links.length=0
 assert.equal(x.state().continuity.links.length,3)
 x.undo()
 assert.equal(projectAt(x.state(),a.venueId).id,p)
 assert.deepEqual(x.state().jobs,[])
 assert.deepEqual(x.state().memories,[])
 assert.deepEqual(x.prompts,[])
})


test('拆除仅停用入口，撤销保留书签更新，主动解绑和同名重建都不会复活旧关联',t=>{
 const x=lab(t),p=x.create(),a=plot(),land=island('木星岛',[a]),venueId=a.venueId
 x.build(land);x.link(venueId,p)
 const jobId=x.keep({projectId:p,venueId,question})
 x.build({...land,plots:[]})
 assert.equal(projectAt(x.state(),venueId),null)
 assert.equal(inspectBackup(x.snapshot()).venueLinks,1)
 const data={venueId,projectId:p,jobId,n:1,question:'另一句'}
 x.rejected(()=>x.save('bookmark',data))
 x.save('bookmark',{projectId:p,jobId,n:1,question:'手帐里的更新'})
 x.undo()
 assert.equal(projectAt(x.state(),venueId).id,p)
 assert.equal(bookmarkFor(x.state(),p).question,'手帐里的更新')
 x.build(land,true)
 assert.equal(projectAt(x.state(),venueId),null)
 x.rejected(()=>x.link(venueId,p))
 x.save('unlink',{venueId,projectId:p})
 x.undo()
 assert.equal(projectAt(x.state(),venueId),null)
 x.link(venueId,p)
 x.build({...land,plots:[]})
 const replacement=plot({name:a.name,slot:a.slot})
 x.build({...land,plots:[replacement]})
 assert.equal(projectAt(x.state(),replacement.venueId),null)
 assert.equal(x.state().continuity.links.length,0)
 x.undo()
 assert.equal(projectAt(x.state(),venueId),null)
 assert.equal(bookmarkFor(x.state(),p).jobId,jobId)
})

test('不猜旧岛编号，不以位置、招牌、撤销中的旧场所或未知字段替代真实入口',t=>{
 const x=lab(t),projectId=x.create()
 const {venueId,...old}=plot()
 const legacy=island('旧岛',[old])
 x.build(legacy)
 for(const id of [legacy.id,old.name,old.slot,venueId])x.rejected(()=>x.link(id,projectId))
 x.rejected(()=>x.link(undefined,projectId),{status:400})
 x.build({...legacy,plots:[{...old,venueId,name:'首改'}]})
 const link=x.request('link',{projectId,venueId})
 for(const extra of [{islandId:legacy.id},{slot:'center'},{name:'首改'},{question:'伪造'},{jobId:'123'},{venueId:42},{projectUpdated:'0'}]){
  x.rejected(()=>x.post('continuity',{...link,...extra}),{status:400})
 }
 x.post('continuity',link)
 x.rejected(()=>x.post('continuity',link))
 x.undo()
 assert.deepEqual(x.state().atlas.islands,[legacy])
 assert.equal(x.state().continuity.links.length,0)
 assert.equal(projectAt(x.state(),venueId),null)
})

test('临时原稿一次收进项目并留书签，失败不消费凭据，重放、伪造和过期请求都不落盘',t=>{
 const x=lab(t),p=x.create(),a=plot(),venueId=a.venueId
 x.build(island('海盐岛',[a]));x.link(venueId,p)
 const fields={projectId:p,venueId,question}
 const key=x.token(),keep=request=>x.engine.keepIsland(key,draft,request)
 const preview=x.request('keep',fields)
 x.rejected(()=>x.post('continuity',preview),{status:400})
 for(const extra of [{n:4},{jobId:'123'},{attach:true},{question:'长'.repeat(401)},{question:null},{action:'bookmark'},{actor:'owner'}]){
  x.rejected(()=>keep({...preview,...extra}),{status:400})
 }
 x.rejected(()=>keep({...preview,venueId:randomUUID()}))
 x.rejected(()=>keep({...preview,atlasVersion:0}))
 x.edit(p,'edit',{...course,goal:'已核对'})
 x.rejected(()=>keep(preview))
 assert.equal(x.state().jobs.length,0)
 assert.deepEqual(x.project(p).tasks,[])
 assert.equal(x.state().islandUsage[0].job,undefined)
 const rev=x.state().revision
 const {id}=keep(x.request('keep',fields))
 assert.equal(x.state().revision,rev+1)
 assert.equal(x.notified.at(-1),rev+1)
 assert.deepEqual(x.project(p).tasks,[id])
 assert.equal(x.state().islandUsage.length,1)
 assert.equal(x.state().islandUsage[0].job,id)
 assert.equal(x.state().islandCalls,1)
 assert.equal(x.state().calls,0)
 assert.equal(x.state().jobs.length,1)
 const r=resumeProject(x.state(),p)
 assert.equal(r.job.id,id)
 assert.equal(r.job.status,'ready')
 assert.equal(r.job.originFolder,undefined)
 assert.equal(r.version.decision,'')
 assert.equal(r.version.output,draft.output)
 assert.equal(r.bookmark.question,question)
 assert.equal(r.latest.n,r.version.n)
 assert.deepEqual(x.state().memories,[])
 assert.deepEqual(x.project(p).team,course.team)
 assert.deepEqual(x.prompts,[])
 assert.deepEqual(Object.keys(r.bookmark).sort(),['jobId','n','projectId','question','updated'])
 assert.ok(!JSON.stringify([x.state().events,x.state().islandUsage,x.state().atlas,x.state().jobs,x.state().projects]).includes(question))
 assert.ok(!JSON.stringify(x.state().continuity).includes(draft.output.trim()))
 x.rejected(()=>keep(x.request('keep',fields)))
 assert.ok(!JSON.stringify(x.snapshot()).includes(key))
})

test('一处切换项目、清除书签和重新绑定均使旧请求失效，另一个项目与原稿不受影响',t=>{
 const x=lab(t),p=x.create(),q=x.create('另一项目')
 const a=plot(),venueId=a.venueId
 x.build(island('近海岛',[a]))
 x.link(venueId,p)
 const f={projectId:p,venueId},g={projectId:q,venueId}
 const one=x.keep({...f,question})
 const stale=x.request('clear',f)
 x.link(venueId,q)
 const two=x.keep({...g,question:'第二个问题'})
 x.rejected(()=>x.post('continuity',stale))
 x.rejected(()=>x.save('clear',f))
 x.rejected(()=>x.save('unlink',f))
 x.rejected(()=>x.save('bookmark',{...f,jobId:one,n:1}))
 assert.equal(projectAt(x.state(),venueId).id,q)
 assert.equal(bookmarkFor(x.state(),p).jobId,one)
 assert.equal(bookmarkFor(x.state(),q).jobId,two)
 x.link(venueId,p)
 x.rejected(()=>x.post('continuity',stale))
 const staleUnlink=x.request('unlink',f)
 x.save('unlink',f)
 x.link(venueId,p)
 x.rejected(()=>x.post('continuity',staleUnlink))
 const old=x.request('bookmark',{...f,jobId:one,n:1,question:'已过期'})
 x.save('clear',f)
 x.rejected(()=>x.post('continuity',old))
 assert.equal(bookmarkFor(x.state(),p),null)
 assert.equal(bookmarkFor(x.state(),q).jobId,two)
 assert.equal(x.state().jobs.length,2)
 assert.equal(x.state().jobs.every(j=>j.status==='ready'),true)
 assert.deepEqual(x.project(p).tasks,[one])
 assert.deepEqual(x.project(q).tasks,[two])
})

test('已有正式稿须主动收录，跨项目引用不改变原始归属、分工和记忆范围',async t=>{
 const x=lab(t),p=x.create(),q=x.create('另一个项目')
 const body={projectId:p,projectUpdated:x.project(p).updated,type:'task',skill:'notes',provider:'local',
  title:'观察实验',context:'决定观察云朵。\n待办 制作记录卡。',goal:'分清结论和待办',owner:'hermes',team:course.team}
 const jobId=x.post('submit',body).id
 for(let i=0;i<50&&x.state().jobs[0].status!=='ready';i++)await tick()
 const before=structuredClone(x.state().jobs[0])
 assert.equal(before.status,'ready')
 assert.equal(before.originFolder,p)
 const selected={projectId:q,jobId,n:1,question}
 x.rejected(()=>x.save('bookmark',selected))
 x.rejected(()=>x.save('bookmark',{...selected,n:2,attach:true}))
 x.rejected(()=>x.save('bookmark',{...selected,n:0,attach:true}),{status:400})
 x.rejected(()=>x.save('bookmark',{...selected,attach:'true'}),{status:400})
 x.save('bookmark',{...selected,attach:true})
 assert.deepEqual(x.project(q).tasks,[jobId])
 assert.deepEqual(x.project(p).tasks,[jobId])
 assert.deepEqual(x.state().jobs,[before])
 assert.equal(bookmarkFor(x.state(),p),null)
 x.save('bookmark',{projectId:p,jobId,n:1,question:'只在原项目'})
 assert.equal(bookmarkFor(x.state(),q).question,question)
 x.edit(q,'detach',{job:jobId})
 assert.equal(bookmarkFor(x.state(),q),null)
 assert.equal(bookmarkFor(x.state(),p).question,'只在原项目')
 assert.equal(x.state().continuity.bookmarks.length,1)
 assert.deepEqual(x.state().jobs,[before])
 assert.deepEqual(x.state().memories,[])
})


test('版本选择 · 退修、改版和取消后仍指向原稿；新稿、状态变化与旧预览逐项核对',async t=>{
 const x=lab(t),projectId=x.create(),jobId=x.keep({projectId,question})
 const s=()=>resumeProject(x.state(),projectId)
 const old=x.request('bookmark',{projectId,jobId,n:1,question:'第一次更新'})
 x.post('decision',{id:jobId,n:1,status:'ready',action:'changes',note:'换一个开头'})
 x.rejected(()=>x.post('continuity',old))
 const second=x.request('bookmark',{projectId,jobId,n:1,question:'第二次更新'})
 const args={id:jobId,n:1,status:'changes',feedback:'从树影说起'}
 const preview=x.post('preview',args)
 assert.ok(!JSON.stringify(preview).includes(question))
 x.post('submit',{...args,confirmation:preview.key})
 for(let i=0;i<50&&s().latest.status!=='ready';i++)await tick()
 assert.equal(s().latest.status,'ready')
 assert.equal(s().latest.n,2)
 assert.equal(s().version.n,1)
 assert.equal(s().version.output,draft.output)
 assert.equal(s().bookmark.question,question)
 assert.equal(x.prompts.length,1)
 assert.ok(!x.prompts[0].includes(question))
 x.rejected(()=>x.post('continuity',second))
 x.rejected(()=>x.post('continuity',{...second,jobStatus:'ready'}))
 const latest=x.request('bookmark',{projectId,jobId,n:2})
 x.post('continuity',latest)
 assert.equal(s().bookmark.n,2)
 assert.equal(s().version.output,'修改后从树影说起。')
 assert.equal(s().bookmark.question,'')
 assert.equal(s().job.status,'ready')
 x.post('decision',{id:jobId,n:2,status:'ready',action:'changes',note:'换句'})
 x.post('decision',{id:jobId,n:2,status:'changes',action:'cancelled'})
 assert.equal(s().bookmark.n,2)
 assert.equal(s().version.output,'修改后从树影说起。')
 x.save('bookmark',{projectId,jobId,n:1,question})
 assert.equal(s().version.n,1)
 assert.equal(s().latest.n,2)
 assert.deepEqual(s().version.sources,[])
 assert.equal(x.prompts.length,1)
})

test('项目归档只读，解除和移除清除关联，撤销建设不恢复已删除项目',t=>{
 const x=lab(t),p=x.create(),q=x.create('留存项目'),a=plot(),b=plot({name:'雨窗',slot:'left'})
 const land=island('水滴岛',[b,a])
 x.build(land)
 x.link(a.venueId,p);x.link(b.venueId,p)
 const jobId=x.keep({projectId:p,question})
 x.save('bookmark',{projectId:q,jobId,n:1,attach:true})
 const original=structuredClone(x.state().jobs)
 const fields={projectId:p,venueId:a.venueId}
 const attempt=x.request('bookmark',{...fields,jobId,n:1})
 x.edit(p,'archive')
 x.rejected(()=>x.post('continuity',attempt))
 x.rejected(()=>x.save('bookmark',{...fields,jobId,n:1}))
 x.rejected(()=>x.save('clear',fields))
 const key=x.token()
 x.rejected(()=>x.engine.keepIsland(key,draft,x.request('keep',fields)))
 assert.equal(resumeProject(x.state(),p).version.output,draft.output)
 assert.equal(projectAt(x.state(),b.venueId).status,'archived')
 x.save('unlink',fields)
 x.rejected(()=>x.link(a.venueId,p))
 x.build(land,true)
 assert.equal(x.state().continuity.links.length,1)
 x.edit(p,'remove')
 x.undo()
 assert.equal(projectAt(x.state(),b.venueId),null)
 assert.equal(x.state().continuity.links.length,0)
 assert.equal(x.state().continuity.bookmarks.length,1)
 assert.equal(bookmarkFor(x.state(),p),null)
 assert.equal(bookmarkFor(x.state(),q).jobId,jobId)
 assert.deepEqual(x.state().jobs,original)
})

test('只读找回无需模型，刷新和反复查询不产生记录；本人选稿后不会自动带上书签或项目',async t=>{
 const x=lab(t),projectId=x.create('不传入模型的项目'),a=plot()
 x.build(island('通明岛',[a]));x.link(a.venueId,projectId)
 const jobId=x.keep({projectId,question})
 const before=x.snapshot()
 for(let i=0;i<10;i++){
  const view=x.state()
  const selected=resumeProject(view,projectAt(view,a.venueId).id)
  assert.equal(selected.version.output,draft.output)
  assert.ok(bookable(selected.job,selected.version))
 }
 assert.deepEqual(x.store.state,before.state)
 const prompts=[]
 const talk=makeIsland({engine:x.engine,library:x.library,available:()=>true,async infer(prompt,_,options){
  prompts.push(prompt)
  return {text:options.grammar?.startsWith('root ::= action ')?'C|Claude|欢迎词':'欢迎到海岸来，先看看哪一朵浪花最特别。',usage:{input:12,output:9,usd:0}}
 }})
 t.after(()=>talk.clear())
 const brought=talk.bring({id:jobId,n:1})
 assert.equal(brought.output.includes(draft.output.trim()),true)
 for(const word of [question,a.venueId,projectId,'不传入模型的项目'])assert.ok(!JSON.stringify(brought).includes(word))
 const response=await talk.speak({message:'给海岸社团写一句欢迎词。'})
 assert.equal(response.canKeep,true)
 for(const value of [question,a.venueId,projectId,'不传入模型的项目',draft.context,draft.output.trim()]){
  assert.ok(!JSON.stringify(prompts).includes(value))
 }
 assert.equal(x.state().jobs.length,1)
 const id=response.id,continuity=x.request('keep',{projectId,venueId:a.venueId,question:'用哪句'})
 x.rejected(()=>talk.keep({id,continuity,output:'偷偷替换'}),{status:400})
 x.rejected(()=>talk.keep({id,continuity:{...continuity,parent:{id:jobId,n:1}}}),{status:400})
 x.rejected(()=>talk.keep({id,continuity:{...continuity,version:0}}))
 const count=prompts.length
 const result=talk.keep({id,continuity})
 assert.equal(prompts.length,count)
 assert.equal(x.state().jobs.length,2)
 assert.equal(bookmarkFor(x.state(),projectId).jobId,result.id)
 assert.equal(bookmarkFor(x.state(),projectId).question,'用哪句')
 assert.equal(resumeProject(x.state(),projectId).version.output,response.output)
 x.rejected(()=>talk.keep({id,continuity}))
 const pending=await talk.speak({message:'给海岸社团写一句欢迎词。'})
 x.post('settings',{values:{paused:true}})
 x.rejected(()=>talk.keep({id:pending.id,continuity:x.request('keep',{projectId})}))
 assert.equal(resumeProject(x.state(),projectId).version.output,response.output)
 assert.equal(x.state().jobs.length,2)
 assert.equal(x.state().memories.length,0)
})

test('备份先核原始摘要，重启可还原撤销入口，旧档、回滚和空书签都使历史请求过期',t=>{
 const dir=mkdtempSync(join(tmpdir(),'yi-continuity-'))
 t.after(()=>rmSync(dir,{recursive:true,force:true}))
 const db=join(dir,'fixture.sqlite'),x=lab(t,db)
 const p=x.create(),jobId=x.keep(),a=plot(),land=island('浮光岛',[a])
 x.edit(p,'attach',{job:jobId})
 const first=x.request('bookmark',{projectId:p,jobId,n:1,question})
 const old=x.snapshot()
 assert.ok(!Object.hasOwn(old.state,'continuity'))
 assert.equal(inspectBackup(old).bookmarks,0)
 const original=structuredClone(old)
 x.restore(old)
 x.rejected(()=>x.post('continuity',first))
 assert.deepEqual(old,original)
 x.post('settings',{values:{paused:false}})
 x.build(land)
 x.link(a.venueId,p)
 x.save('bookmark',{projectId:p,jobId,n:1,question})
 const stale=x.request('clear',{projectId:p})
 x.build(land,true)
 const removed=x.snapshot()
 assert.equal(inspectBackup(removed).venueLinks,1)
 assert.equal(inspectBackup(removed).bookmarks,1)
 x.close()
 const y=lab(t,db)
 assert.equal(projectAt(y.state(),a.venueId),null)
 assert.equal(resumeProject(y.state(),p).version.output,draft.output)
 y.undo()
 assert.equal(projectAt(y.state(),a.venueId).id,p)
 assert.equal(bookmarkFor(y.state(),p).question,question)
 const prior=y.request('clear',{projectId:p})
 y.restore(old)
 assert.deepEqual(old,original)
 assert.equal(y.state().settings.paused,true)
 assert.equal(bookmarkFor(y.state(),p),null)
 assert.equal(projectAt(y.state(),a.venueId),null)
 const rollback=y.post('rollbackInfo',{})
 y.post('rollback',{digest:rollback.digest,revision:y.state().revision})
 assert.equal(projectAt(y.state(),a.venueId).id,p)
 assert.equal(bookmarkFor(y.state(),p).question,question)
 for(const request of [stale,first,prior])y.rejected(()=>y.post('continuity',request))
 const copy=structuredClone(removed)
 y.restore(removed)
 assert.deepEqual(removed,copy)
 assert.equal(projectAt(y.state(),a.venueId),null)
 y.undo()
 assert.equal(projectAt(y.state(),a.venueId).id,p)
})

test('备份与写入都拒绝伪造的引用、失效项目、重复书签、演练稿、空白稿和已失效的撤销入口',t=>{
 const x=lab(t),p=x.create(),a=plot(),land=island('晴空岛',[a])
 x.build(land)
 x.link(a.venueId,p)
 x.keep({projectId:p,question})
 const current=x.snapshot().state
 for(const mutate of [
  s=>s.continuity=null,
  s=>s.continuity.version=0,
  s=>s.continuity.version='2',
  s=>s.continuity.extra=true,
  s=>s.continuity.links.push(s.continuity.links[0]),
  s=>s.continuity.links[0].venueId=land.id,
  s=>s.continuity.links[0].projectId='missing',
  s=>s.continuity.links[0].slot='center',
  s=>delete s.atlas.islands[0].plots[0].venueId,
  s=>s.continuity.bookmarks.push(s.continuity.bookmarks[0]),
  s=>s.continuity.bookmarks[0].projectId='missing',
  s=>s.continuity.bookmarks[0].jobId='missing',
  s=>s.continuity.bookmarks[0].n=0,
  s=>s.continuity.bookmarks[0].n='1',
  s=>s.continuity.bookmarks[0].n=2,
  s=>s.continuity.bookmarks[0].question='大'.repeat(401),
  s=>s.continuity.bookmarks[0].question=null,
  s=>s.continuity.bookmarks[0].output='替身',
  s=>s.continuity.bookmarks[0].updated=-1,
  s=>s.jobs[0].demo=true,
  s=>s.jobs[0].versions[0].steps=[],
  s=>s.jobs[0].versions[0].flags=['核对失败'],
  s=>s.projects[0].tasks=[],
  s=>s.atlas.islands[0].plots=[]
 ]){
  const s=structuredClone(current)
  mutate(s)
  assert.throws(()=>inspectBackup(backup(s)),{status:400},String(mutate))
  x.rejected(()=>x.restore(backup(s)),{status:400})
 }
 assert.deepEqual(x.store.state,current)
 const original=backup(current)
 original.state.continuity.bookmarks[0].question='摘要不匹配'
 assert.throws(()=>inspectBackup(original),/完整性/)
 const {job,version}=resumeProject(current,p)
 for(const bad of [{trial:true},{pair:{}},{simulated:true},{test:true},{type:'chat'},{demo:true}]){
  assert.equal(bookable({...job,...bad},version),false)
 }
 assert.equal(bookable(job,{...version,n:42}),false)
})


test('重启后能读原稿、出处、步骤和问题，失效的来源挡在带稿与推理之前',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'yi-continuity-source-'))
 t.after(()=>rmSync(dir,{recursive:true,force:true}))
 const db=join(dir,'fixture.sqlite')
 const shelf=[{id:'cloud',title:'找树影',kind:'书章',source:'合成书架',summary:'树影实验。',text:'每天同一刻描出树影，使用同一把尺子。',url:'https://example.invalid/tree'}]
 const x=lab(t,db,shelf),p=x.create(),key=x.token(),request=x.request('keep',{projectId:p,question})
 const citation=x.library.cite('cloud','尺子')
 const output='请先拿出同一把尺子来。[1]'
 const contributions=[
  {actor:'fande',tool:'本机书架 · 检索与原文定位',output:'找到了树影实验。'},
  {actor:'claude',tool:'本机千问 · 写作',output}
 ]
 const edited={...draft,output,contributions}
 x.rejected(()=>x.engine.keepIsland(key,{...edited,sources:[{...citation,excerpt:'这句不在书中'}]},request),{status:400})
 const {id}=x.engine.keepIsland(key,{...edited,sources:[citation]},request)
 assert.equal(x.state().islandCalls,1)
 const select={id,n:1},message='这一稿再短一点。'
 const open=(owner,library)=>makeIsland({engine:owner.engine,library,available:()=>true,infer:async()=>{
  owner.prompts.push('不应调用模型')
  assert.fail('失效的引用不应进入提示')
 }})
 // Review can happen in one window and a question in another turn.
 // No excerpt or private bookmark goes to the client as part of the selection.
 let visible=true
 const first=open(x,{...x.library,verify:item=>visible&&x.library.verify(item)})
 t.after(()=>first.clear())
 const page=first.bring(select)
 assert.equal(page.output,output)
 assert.deepEqual(page.sources,[])
 visible=false
 const prior=x.snapshot()
 await assert.rejects(first.speak({message,previous:page.id}),{status:409,message:/出处|来源|书架/})
 assert.deepEqual(x.store.state,prior.state)
 assert.deepEqual(x.prompts,[])
 x.close()
 const y=lab(t,db)
 const {project,version,bookmark,job}=resumeProject(y.state(),p)
 assert.deepEqual(project.tasks,[id])
 assert.equal(job.id,id)
 assert.equal(version.output,output)
 assert.deepEqual(version.sources,[citation])
 assert.deepEqual(version.steps.map(({actor,tool,output})=>({actor,tool,output})),contributions)
 assert.equal(bookmark.question,question)
 assert.ok(!JSON.stringify(y.state().continuity).includes(citation.excerpt))
 assert.equal(y.library.verify(citation),false)
 const after=open(y,y.library)
 t.after(()=>after.clear())
 y.rejected(()=>after.bring(select),{status:409,message:/出处|来源|书架/})
 y.rejected(()=>y.post('decision',{id,n:1,status:'ready',action:'accepted'}),{status:400})
 assert.equal(y.state().jobs[0].status,'ready')
 assert.deepEqual(y.prompts,[])
})

test('查明意图后失去出处，停在起草前，只计已经发生的路由调用',async t=>{
 const x=lab(t,':memory:',[{id:'tide',title:'水面',kind:'书章',source:'合成书架',summary:'量水线。',text:'先找水线，再做记号。',url:'https://example.invalid/tide'}])
 const sources=[x.library.cite('tide','水线')],output='先找水线，再做记号。[1]'
 const projectId=x.create(),id=x.keep({projectId,question},{...draft,output,sources})
 let visible=true
 const library={...x.library,verify:item=>visible&&x.library.verify(item)}
 const mind=makeIsland({engine:x.engine,library,available:()=>true,async infer(prompt){
  x.prompts.push(prompt)
  visible=false
  return {text:'C|Claude|改稿',usage:{input:12,output:9,usd:0}}
 }})
 t.after(()=>mind.clear())
 const page=mind.bring({id,n:1}),old=x.state().islandCalls
 await assert.rejects(mind.speak({message:'这一稿缩短一些。',previous:page.id}),{status:409,message:/出处/})
 assert.equal(x.prompts.length,1)
 assert.ok(!x.prompts[0].includes(output)&&!x.prompts[0].includes(question))
 assert.equal(x.state().islandCalls,old+1)
 assert.equal(x.state().jobs.length,1)
 assert.equal(resumeProject(x.state(),projectId).version.output,output)
})

test('两实例争用同一本临时手帐，落盘冲突连同收录、书签和凭据用量关联一并回滚',t=>{
 const dir=mkdtempSync(join(tmpdir(),'yi-continuity-conflict-'))
 t.after(()=>rmSync(dir,{recursive:true,force:true}))
 const db=join(dir,'fixture.sqlite')
 const a=lab(t,db),p=a.create(),jobId=a.keep({projectId:p,question})
 const key=a.token(),preview=a.request('keep',{projectId:p,question:'过时的第二次收稿'})
 const b=lab(t,db)
 b.save('bookmark',{projectId:p,jobId,n:1,question:'另一个窗口的选择'})
 a.rejected(()=>a.engine.keepIsland(key,{...draft,output:'不该写入的新稿'},preview))
 a.close();b.close()
 const c=lab(t,db)
 assert.equal(c.state().jobs.length,1)
 assert.equal(c.state().islandUsage.length,2)
 assert.equal(c.state().islandUsage.at(-1).job,undefined)
 assert.deepEqual(c.project(p).tasks,[jobId])
 assert.equal(bookmarkFor(c.state(),p).question,'另一个窗口的选择')
 assert.ok(!JSON.stringify(c.snapshot()).includes('不该写入的新稿'))
})
