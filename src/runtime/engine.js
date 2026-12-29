import {setImmediate as nextTurn} from 'node:timers/promises'
import {roster,role,active,dayKey,latest,skill,providerName,textProviders,memoryAvailable,unique,definition,pairedText} from '../shared/catalog.js'
import {now,ticket,must,member,ids,string,record,plain,hash,patch,inspectBackup,deadline,fieldLimit,InputError,projectEdit,todoEdit,removeLinks,validPlanId,parentOf} from './store.js'
import {collect,runSkill,taskPrompt,reviewDelivery,localStep,skillTitle} from './work.js'
import {complete,TextServiceError} from '../bridge/text.js'
import {createIslandTurns} from './island-turn.js'
import {editAtlas,emptyAtlas} from './atlas.js'
import {editContinuity} from '../projects/continuity.js'
const jobBy=(s,id)=>{let j=s.jobs.find(item=>item.id===id);must(j,'没有这份委托',404);return j}
const getRole=(s,id)=>{const r=role(id,s.guests);must(r&&r.status!=='retired','未找到该角色，或该成员已暂停');return r}
const noActive=s=>must(!s.jobs.some(j=>active(j.status)),'先取消或等待当前工作结束',409)
const reason=msg=>string(msg??'',1800,false)
const userFields=['title','context','goal','prior','sourceIds','memoryIds','history','due']
function buildJob(s,raw){
 must(plain(raw))
 const type=member(raw.type||'task',['task','round','chat'])
 const name=type==='round'?'round':type==='chat'?'chat':string(raw.skill)
 const settings=skill(name),provider=member(raw.provider,['local',...textProviders],'执行通道')
 const owner=string(raw.owner)
 const team=unique([owner,...ids(raw.team||[])])
 must(team.length<=6,'最多六人')
 if(type==='chat')must(team.length===1,'对话只支持一位居民')
 if(type==='round')must(team.length>=2,'圆桌至少要有两位参与者')
 if(provider==='local'){
  must(type==='task'&&settings&&settings.lead===owner&&name!=='write'&&name!=='round','本机工具需交给对应岗位')
  must(team.every(id=>roster.some(r=>r.id===id)),'候选岗位需用文字通道试岗')
 }else must(type==='chat'||!!settings,'请选择工作类型')
 if(type==='task')must(name!=='round','请使用圆桌入口')
 const profile=team.map(id=>getRole(s,id))
 const trial=profile.some(r=>r.status==='trial')
 must(!trial||team.length===1,'试岗只能单独开展')
 const j={
  id:ticket(),type,owner,team,skill:name,trial,demo:raw.demo===true,provider,created:now(),updated:now(),versions:[],
  title:string(raw.title,type==='chat'?4000:220),goal:type==='chat'?'':string(raw.goal,800),
  context:string(raw.context??'',16000,false),prior:string(raw.prior??'',2000,false),due:deadline(raw.due),
  sourceIds:ids(raw.sourceIds??[],8),memoryIds:ids(raw.memoryIds??[],5),
  history:ids(raw.history??[],6),status:'queued'
 }
 for(const id of j.history){
  const c=jobBy(s,id)
  must(type==='chat'&&c.owner===owner&&c.type==='chat'&&c.status==='ready','只能引用与当前居民已完成的对话')
 }
 if(provider==='local'){
  must(!j.memoryIds.length,'本机工具仅使用明示材料，请移除记忆选择')
  if(name!=='research'){
   must(!j.sourceIds.length,'只有本机找资料工具可使用书架出处，请移除选择')
   must(j.context,'请附上要处理的材料')
  }
 }
 return j
}
function folderOf(s,j){
 const folder=j.originFolder&&s.projects?.find(p=>p.id===j.originFolder)
 if(!folder||j.versions.length&&!folder.tasks.includes(j.id))return null
 return folder
}
function memoriesFor(s,j){
 const folder=folderOf(s,j)
 return j.memoryIds.map(id=>{
  let m=s.memories.find(x=>x.id===id)
  must(m&&memoryAvailable(m,j.owner,j.team,j.id,now(),folder),'记忆已撤回、已过期或不属于此范围，请重新选择')
  return m
 })
}
function makeVersion(j,feedback,sources){
 return {n:j.versions.length+1,at:now(),status:'queued',feedback,steps:[],sources,output:'',decision:'',error:'',check:'',
  brief:Object.fromEntries(userFields.map(k=>[k,structuredClone(j[k])]))}
}
function checkedSources(library,sources){
 return sources.map(a=>{
  must(plain(a)&&typeof library?.verify==='function','原稿来源未能对上本机索引，请核对出处。')
  const item={}
  for(const key of ['id','title','kind','source','url','field','excerpt','matched'])if(a[key]!==undefined){
   string(a[key],fieldLimit,false)
   item[key]=a[key]
  }
  must(library.verify(item),'原稿来源未能对上本机索引，请核对出处。')
  return item
 })
}
// A completed offline answer enters the same review flow as an ordinary
// delivery. Reusing the evidence here must never enqueue a second model call.
function saveIslandDraft(s,draft,library){
 must(plain(draft),'缺少待保留的原稿')
 const {owner,title,goal,context,output}=draft
 const residents=roster.map(r=>r.id)
 member(owner,residents,'原稿作者')
 string(output,fieldLimit)
 const {sources=[]}=draft
 must(Array.isArray(sources)&&sources.length<=8,'最多可以保留八条原稿来源。')
 const citations=checkedSources(library,sources)
 const steps=draft.contributions===undefined?[{actor:owner,tool:providerName.qwen,output}]:draft.contributions
 must(Array.isArray(steps)&&steps.length&&steps.every(plain)&&steps.some(a=>a.actor===owner),'请保留原稿作者的工作记录')
 const actors=steps.map(a=>member(a.actor,residents,'原稿经办人'))
 const j=buildJob(s,{type:'task',skill:'write',provider:'qwen',owner,team:unique(actors),title,goal,context,sourceIds:citations.map(a=>a.id)})
 if(draft.parent!==undefined)j.parent=parentOf(s,draft.parent)
 const review=reviewDelivery(library,j,citations,output)
 must(review.ok,'无法收稿，请检查出处。'+(review.issues[0]||''))
 const v=makeVersion(j,'',citations)
 v.output=output;v.check=review.message;v.flags=review.issues
 v.steps=steps.map(a=>{
  string(a.output,fieldLimit)
  return {actor:a.actor,tool:string(a.tool,160),at:now(),output:a.output,usage:null}
 })
 j.versions.push(v)
 s.jobs.unshift(j)
 if(j.parent)record(s,'handover','从第 '+j.parent.n+' 稿接续岛上对话',j.id,'owner')
 record(s,'submitted','从岛上对话收进手帐',j.id,'owner')
 for(const step of v.steps)record(s,'step',step.tool+' · 已交回',j.id,step.actor)
 mark(j,'ready')
 record(s,'ready','原稿已保留，待你验收',j.id,j.owner)
 return j.id
}
function mark(j,status){
 j.updated=now();j.status=latest(j).status=status
 if(!active(status))latest(j).ended=j.updated
}
function checkRevision(j,body){
 must(body.n===j.versions.length&&(!body.status||body.status===j.status),'这份委托的状态已改变，请刷新',409)
}
const promptLimit=24000
function approveInputs(s,job,lib,feedback,selected){
 const memories=memoriesFor(s,job)
 // A preview must show the same excerpt that the reader saw on the island.
 // Re-searching by the title of the new job can silently select another paragraph.
 const sources=selected??(job.sourceIds.length||job.skill==='research'?collect(lib,job.title,job.sourceIds,feedback):[])
 const prompts=job.provider==='local'?[]:job.team.map(id=>({actor:id,prompt:job.pair?pairedText(job):taskPrompt(s,job,id,sources,memories,feedback)}))
 return {prompts,sources,memories}
}
function prepared(s,b,lib){
 must(!s.settings.paused,'已暂停接单。可在设置中恢复。',409)
 let j,feedback=''
 if(b.id){
  const last=jobBy(s,b.id);checkRevision(last,b)
  must(!last.pair&&b.pair===undefined,'通道对照不可改稿，请重新核对题目')
  must(b.provider===undefined||b.provider===last.provider,'原单的执行通道不能更换，请另起委托。')
  must(['blocked','changes','cancelled'].includes(last.status),'当前不能重新交付',409)
  must(last.versions.length<100,'此任务已到版本上限，请新建')
  const fresh=buildJob(s,{...last,...Object.fromEntries(userFields.filter(k=>b[k]!==undefined).map(k=>[k,b[k]]))})
  j={...fresh,id:last.id,created:last.created,versions:last.versions,originFolder:last.originFolder,parent:last.parent,trial:last.trial,important:last.important===true,retests:last.retests||[]}
  feedback=reason(b.feedback??(Object.hasOwn(latest(last),'pastDecision')?'':latest(last).decision))
 }else{
  j=buildJob(s,b)
  if(b.pair!==undefined){
   must(typeof b.pair==='string'&&j.demo&&j.type==='task'&&j.skill==='write'&&j.owner==='kimi-code'&&j.team.length===1&&textProviders.includes(j.provider)&&!j.trial,'同题对照只使用独立的一次文字演练')
   must(!b.projectId&&b.parent===undefined&&!b.improvement&&!j.history.length&&!j.sourceIds.length&&!j.memoryIds.length&&!j.due&&!j.prior&&!b.feedback,'只允许本次输入的问题、标准和材料')
   j.pair={from:b.pair,stamp:hash(pairedText(j))}
   if(b.pair){
    const first=jobBy(s,b.pair)
    must(first.pair?.from===''&&first.status==='tested'&&first.provider!==j.provider,'请先完成第一份答复，再使用另一条通道')
    must(j.pair.stamp===first.pair.stamp,'两次题目不一致，请重新起题')
    must(!s.jobs.some(x=>x.pair?.from===first.id&&(x.status==='tested'||active(x.status))),'这次对照已经发出或完成',409)
   }
  }
  if(b.parent!==undefined){
   must(j.type==='task'&&!j.trial,'只有正式委托可以接续原稿')
   j.parent=parentOf(s,b.parent)
   if(jobBy(s,j.parent.id).demo)j.demo=true
  }
 }
 let improvement=null
 if(b.improvement!==undefined){
  const link=b.improvement
  must(plain(link)&&validPlanId(link.item)&&!b.id&&!b.parent&&!j.demo&&!j.trial&&j.type==='task','请从试用意见新建一份正式委托')
  const record=s.checkins?.find(e=>e.item===link.item)
  must(record&&record.mark==='fix'&&record.id===link.id,'试用意见已变化，请回建设手帐重新核对。',409)
  must(!record.job,'这条意见已有改进委托，请打开原单。',409)
  improvement={item:record.item,id:record.id}
 }
 let project=null
 if(b.projectId){
  must(!b.id&&j.type!=='chat'&&!j.trial,'只能从项目发起新的正式委托')
  project=s.projects?.find(item=>item.id===b.projectId)
  must(project?.status==='open'&&project.updated===b.projectUpdated,'项目分工已变化，请重新打开项目。',409)
  must(j.team.every(id=>project.team.includes(id)),'有成员不在本项目小队，请先调整项目分工或另起委托。')
  j.originFolder=project.id
 }
 let selected
 if(b.islandSources!==undefined){
  must(!b.id&&!j.pair&&!j.demo&&j.type==='task'&&j.skill==='write'&&j.provider!=='local'&&Array.isArray(b.islandSources)&&b.islandSources.length===j.sourceIds.length&&b.islandSources.length<=3,'复核只接收这次交谈选定的材料。')
  selected=checkedSources(lib,b.islandSources)
  must(selected.every((r,i)=>r.id===j.sourceIds[i]),'请按原稿顺序核对摘录。')
 }
 const ctx=approveInputs(s,j,lib,feedback,selected)
 return {j,feedback,project,improvement,scope:folderOf(s,j),...ctx}
}
function confirmation(plan){
 const {j,prompts,feedback,sources}=plan
 const p=plan.scope
 return hash({pair:j.pair,improvement:plan.improvement,demo:j.demo,parent:j.parent,project:p&&[p.id,p.updated,p.lead,p.team,p.goal],id:j.versions.length?j.id:undefined,n:j.versions.length,skill:j.skill,owner:j.owner,team:j.team,provider:j.provider,prompts,sourceIds:sources.map(x=>x.id),type:j.type,feedback})
}
const readableError=e=>e instanceof InputError||e instanceof TextServiceError?e.message:'执行未完成，请检查输入或稍后重试'
const checkLength=text=>must(text.length<=fieldLimit,'结果过长，无法完整保存。请拆分材料或缩小任务范围后重试。')
export function createEngine({store,library,model=complete,providers=[],benchmarks=[],notify=()=>{}}){
 let working=false,controller=null,current='',disposed=false,queueFault=''
 const ctx=new Map(),previewKeys=new Map()
 const update=(fn,revision)=>{const v=store.edit(fn,revision);notify(store.state.revision);return v}
 const continuityTools={must,now,projectEdit,record}
 const island=createIslandTurns({store,update,save:(s,draft,continuity)=>{
  const id=saveIslandDraft(s,draft,library)
  if(continuity!==undefined)editContinuity(s,continuity,continuityTools,id)
  return id
 }})
 const getState=()=>({...store.state,atlas:store.state.atlas?structuredClone(store.state.atlas):emptyAtlas(),
  ...(store.state.continuity?{continuity:structuredClone(store.state.continuity)}:{}),
  hasRollback:store.hasRollback,providers,calls:store.calls,islandCalls:store.islandCalls,queueFault})
 function build(b,undo){
  must(!disposed,'服务已停止',409)
  return update(s=>{
   if(!undo){
    must(!s.settings.paused,'已暂停接单，请先在设置中恢复。',409)
    must(s.settings.limit>0&&s.settings.islandLimit>0,'岛上对话已关闭，请检查每日上限。',409)
   }
   const result=editAtlas(s,b,undo,must)
   record(s,undo?'undo-build':'build',undo?'撤销了上一次建造':result.removed?'移除了一座岛':s.atlas.undo.before?'改建了一座岛':'建成了一座岛')
   return result
  })
 }
 function checkAvailability({j,prompts}){
  if(j.provider==='local')return
  // Check on both preview and submit. A probe can change availability while
  // the user reviews the text. Duplicate entries never supply a second seat.
  const ready=new Map()
  for(const p of providers)if(p.ready===true&&textProviders.includes(p.name)){
   const limit=Number.isInteger(p.maxChars)?p.maxChars:promptLimit
   ready.set(p.name,Math.min(ready.get(p.name)??promptLimit,limit))
  }
  const first=j.pair?.from===''
  if(first)must(ready.size>=2,'目前不足两条可用的文字通道，没有发出试题',409)
  must(ready.has(j.provider),'所选文字通道暂不可用，请刷新通道状态。',409)
  // Each actor gets an independent prompt. A paired exercise requires an
  // alternative that can take the exact question without truncation.
  const length=Math.max(...prompts.map(p=>p.prompt.length)),limit=ready.get(j.provider)
  must(length<=limit,providerName[j.provider]+' 每份输入上限 '+limit+' 字符，含提示语最长一份共 '+length+' 字符，请缩短材料后重新预览。')
  if(first){
   ready.delete(j.provider)
   const other=Math.max(...ready.values())
   must(length<=other,'能完整接收本题的通道不足两条。含提示语共 '+length+' 字符，其他可用通道最多接收 '+other+' 字符，请缩短材料后重新预览。',409)
  }
  const pending=store.state.jobs.filter(x=>active(x.status)&&textProviders.includes(x.provider)).reduce((a,x)=>a+x.team.length-(latest(x).startedCalls||0),0)
  must(store.calls+j.team.length+pending+(first?1:0)<=store.state.settings.limit,'今日模型调用上限不足，请缩小队伍或调整设置',409)
 }
 function preview(b){
  must(!queueFault,queueFault,503)
  const plan=prepared(store.state,b,library)
  checkAvailability(plan)
  for(const [key,v] of previewKeys)if(v.expires<now())previewKeys.delete(key)
  if(previewKeys.size>50)previewKeys.delete(previewKeys.keys().next().value)
  const key=ticket()
  previewKeys.set(key,{sig:confirmation(plan),expires:now()+5*60000})
  return {key,demo:plan.j.demo,provider:plan.j.provider,team:plan.j.team,prompts:plan.prompts,sources:plan.sources,feedback:plan.feedback}
 }
 function submit(b){
  must(!queueFault,queueFault,503)
  const plan=prepared(store.state,b,library),{j,feedback,sources,prompts}=plan
  checkAvailability(plan)
  must(!store.state.jobs.some(x=>active(x.status)&&x.title===j.title&&x.owner===j.owner),'已有同题委托在处理',409)
  if(j.provider!=='local'||b.confirmation!==undefined){
   const token=previewKeys.get(b.confirmation)
   must(token&&token.expires>=now()&&token.sig===confirmation(plan),'请重新预览本次发出的文字，再确认发送',409)
   previewKeys.delete(b.confirmation)
  }
  const job=structuredClone(j)
  job.versions.push(makeVersion(job,feedback,sources))
  job.updated=now()
  update(s=>{
   if(b.id)s.jobs[s.jobs.findIndex(x=>x.id===job.id)]=job
   else s.jobs.unshift(job)
   if(plan.improvement){
    const note=s.checkins.find(r=>r.id===plan.improvement.id)
    note.job=job.id
    record(s,'checkin','来自建设手帐第 '+note.item+' 项的改进委托',job.id)
   }
   if(plan.project)projectEdit(s,{action:'attach',id:plan.project.id,updated:plan.project.updated,job:job.id})
   if(job.parent&&!b.id)record(s,'handover','从第 '+job.parent.n+' 稿拟定下一单',job.id,'owner')
   record(s,'submitted',job.type==='chat'?'已发起对话':'已交出第 '+job.versions.length+' 稿委托',job.id,'owner',job.trial)
  })
  ctx.set(job.id,prompts)
  setImmediate(pump)
  return {id:job.id}
 }
 function cancelJob(s,j,label){
  const v=latest(j)
  if(v.error||v.decision)v.cancellation=label
  else v.error=label
  mark(j,'cancelled')
  record(s,'cancelled',label,j.id,'owner',j.trial)
 }
 function stop(id){
  ctx.delete(id);if(current===id)controller?.abort()
 }
 async function pump(){
  if(disposed||queueFault||working||store.state.settings.paused)return
  const j=store.state.jobs.slice().reverse().find(v=>v.status==='queued')
  if(!j)return
  const {id,provider}=j,n=j.versions.length
  working=true;current=id;controller=new AbortController()
  const {signal}=controller,prompts=ctx.get(id)
  const valid=()=>{
   const job=store.state.jobs.find(x=>x.id===id)
   return !disposed&&!signal.aborted&&job&&job.versions.length===n&&active(job.status)
  }
  const advance=fn=>{
   if(!valid())return false
   update(s=>{const job=jobBy(s,id);fn(s,job,latest(job))})
   return true
  }
  let processor=j.owner
  const emit=(actor,tool,output,usage)=>advance((s,j,v)=>{
   checkLength(output)
   const at=now();v.steps.push({actor,tool,at,output,usage:usage||null});j.updated=at
   record(s,'step',tool+' · 已交回第 '+v.steps.length+' 步',id,actor,j.trial)
  })
  try{
   advance((s,j,v)=>{mark(j,'running');v.started=now();record(s,'started',providerName[provider]+' 已领取',id,j.owner,j.trial)})
   const sources=latest(j).sources
   let output=''
   if(provider==='local'){
    await nextTurn()
    if(!valid())return
    if(j.skill==='research')must(sources.length,'找不到可核对的资料。请缩短题目或指定资料后重新提交。')
    output=runSkill(store.state,j,sources)
    emit(j.owner,'本机 · '+skillTitle(j.skill),output)
    for(const actor of j.team.slice(1)){
     processor=actor
     await nextTurn()
     if(!valid())return
     emit(actor,'本机 · 岗位复查',localStep(actor,j,output,sources,library))
    }
   }else{
    must(prompts?.length===j.team.length,'文字预览已失效，需重新确认')
    const drafts=[]
    for(const {actor,prompt} of prompts){
     processor=actor
     if(!valid())return
     memoriesFor(store.state,j)
     must(!store.state.settings.paused&&store.calls<store.state.settings.limit,'暂停或额度不足')
     const callId=ticket()
     advance((s,j,v)=>{
      s.usage.push({id:callId,day:dayKey(),at:now(),provider,job:id})
      v.startedCalls=(v.startedCalls||0)+1
      v.actor=actor
     })
     const result=await model(provider,prompt,signal)
     if(!valid())return
     must(typeof result?.text==='string'&&result.text.trim(),'文字服务未返回内容')
     advance(s=>{const call=s.usage.find(c=>c.id===callId);if(call)call.usage=result.usage||null})
     if(!emit(actor,providerName[provider],result.text,result.usage))return
     drafts.push((prompts.length>1?'【'+getRole(store.state,actor).name+' · 同通道分岗作答】\n':'')+result.text)
    }
    output=drafts.join('\n\n')
   }
   if(!valid())return
   checkLength(output)
   const review=reviewDelivery(library,j,sources,output)
   advance((s,j,v)=>{
    v.output=output
    v.check=review.message
    v.flags=review.issues
    if(j.skill==='research'&&!j.sourceIds.length&&sources.length<3)v.check+='\n实际只有 '+sources.length+' 条材料，未满三条。'
    if(v.n>1&&j.versions.at(-2).output===output)v.check+='\n与上一稿完全相同。请核对修改要求，必要时调整输入。'
    checkLength(v.check)
    if(j.pair){
     mark(j,'tested')
     record(s,'tested',providerName[j.provider]+' 已交回对照练习',id,j.owner)
     return
    }
    mark(j,'ready')
    record(s,'ready',j.type==='chat'?'收到了回答':'第 '+v.n+' 稿已交付，待你验收',id,j.owner,j.trial)
   })
  }catch(e){
   try{
    advance((s,j,v)=>{mark(j,'blocked');v.actor=processor;v.error=readableError(e);record(s,'blocked','需你处理 · 查看原因',id,processor,j.trial)})
   }catch{
    // Even marking this job blocked failed. Leave the durable revision untouched;
    // a restart will interrupt pending jobs without dispatching them again.
    queueFault='存档写入失败，已停止派发。请检查磁盘空间和是否有多个服务在运行，重开服务后核对未完成的委托。'
    ctx.clear();previewKeys.clear()
   }
  }finally{
   working=false;controller=null;current=''
   if(ctx.get(id)===prompts)ctx.delete(id)
   if(!disposed&&!queueFault)setImmediate(pump)
  }
 }
 function decide(b){
  const next=member(b.action,['cancelled','changes','accepted','rejected','reflect','reopen'])
  let note=reason(b.note)
  update(s=>{
   const j=jobBy(s,b.id);checkRevision(j,b)
   const v=latest(j)
   if(next==='cancelled'){must(active(j.status)||['blocked','changes'].includes(j.status),'此委托已结束',409);cancelJob(s,j,'已手动取消');return}
   must(j.type!=='chat','聊天无需验收')
   if(next==='reflect'){
    must(j.status==='accepted'&&note,'请先验收，并写下复盘')
    const previous=v.reflectionVersion??(j.reflection?1:0)
    must((b.expectedReflection??0)===previous,'复盘已在另一窗口更改，请先核对',409)
    v.reflectionVersion=previous+1
    j.reflection=note;j.reflected=now()
    record(s,'reflection','记录了一次复盘',j.id,'owner',j.trial);return
   }
   if(next==='reopen'){
    must(j.status==='accepted'&&note,'请填写撤回原因')
    if(j.reflection){v.reflection=j.reflection;v.reflected=j.reflected;delete j.reflection;delete j.reflected}
    v.pastDecision=v.decision;v.decision=note;mark(j,'changes')
    record(s,'changes','已撤回采纳，移出展馆',j.id,'owner',j.trial);return
   }
   must(j.status==='ready','不能跳过交付或重复验收',409)
   must(next==='accepted'||note,'请说明原因')
   if(next==='accepted'){
    must(!v.flags?.length,'引用检查有未处理项，请退回修订')
    // A restored or older draft may refer to a previous edition of the shelf.
    const check=reviewDelivery(library,j,v.sources,v.output)
    must(check.ok,'当前引用核验失败，'+check.issues[0]+'。请退回修订后重新提交。')
   }
   mark(j,next);v.decision=note
   record(s,next,{changes:'退回修改',accepted:'本人采纳',rejected:'已驳回'}[next]+' · 第 '+v.n+' 稿',j.id,'owner',j.trial)
  })
  if(next==='cancelled')stop(b.id)
 }
 function setting(b){
  const kill=[]
  update(s=>{
   if(b.values?.paused&&!s.settings.paused)for(const j of s.jobs.filter(j=>active(j.status))){cancelJob(s,j,'已暂停，未继续派发');kill.push(j.id)}
   patch(s,b.values)
   if(['limit','islandLimit','paused','desk','decor','plants','team'].some(k=>Object.hasOwn(b.values,k)))record(s,'settings','已调整 '+Object.keys(b.values).map(k=>({paused:'接单状态',limit:'调用上限',islandLimit:'岛上对话上限',desk:'今日心愿',decor:'布置',plants:'种植',team:'小队'})[k]||'偏好').join('、'))
  })
  kill.forEach(stop)
 }
 function memory(b){
  const mId=b.id||ticket()
  update(s=>{
   const m=s.memories.find(x=>x.id===b.id)
   if(b.id){
    must(m,'记录已移除',409)
    must(m.updated===b.updated,'记录已变化，请重新打开',409)
    must(!s.jobs.some(j=>active(j.status)&&j.memoryIds.includes(b.id)),'正在使用这条记忆，先停止该委托')
    if(b.action==='delete'){s.memories=s.memories.filter(a=>a.id!==b.id);removeLinks(s,b.id);record(s,'forget','已删除一条记忆');return}
    if(['withdraw','renew'].includes(b.action)){
     m.withdrawn=b.action==='withdraw';m.updated=Math.max(now(),m.updated+1);record(s,'memory',m.withdrawn?'已停用记忆':'已恢复记忆',m.id);return
    }
   }
   const scope=member(b.scope,['personal','resident','team','project','folder'])
   const until=deadline(b.until)
   const folder=scope==='folder'&&s.projects?.find(p=>p.id===b.folder)
   if(scope==='folder'){
    must(folder&&folder.status==='open'&&b.folderUpdated===folder.updated,'项目或分工已改变，请重新核对引用范围',409)
    for(const id of folder.team)must(getRole(s,id).status!=='trial','试岗成员暂不可读取项目记忆')
   }
   const team=scope==='folder'?[...folder.team]:scope==='team'?ids(b.team):[]
   if(scope==='team'){must(team.length>=2,'至少选择两位成员');team.forEach(id=>getRole(s,id))}
   const owner=scope==='resident'?getRole(s,b.owner).id:''
   if(scope==='project'||b.job)must(jobBy(s,b.job).type!=='chat','请选择一份委托或圆桌')
   const r={id:mId,scope,owner,team,until,folder:folder?.id||'',job:b.job||'',text:string(b.text,3000),source:string(b.source||'亲自记录',250),withdrawn:m?.withdrawn||false,created:m?.created||now(),updated:Math.max(now(),(m?.updated||0)+1)}
   if(m)Object.assign(m,r);else s.memories.unshift(r)
   record(s,'memory',m?'已更正记忆':'本人保留了一条记忆',mId)
  })
  return {id:mId}
 }
 function guest(b){
  const id=b.id||'guest-'+ticket()
  update(s=>{
   if(!b.id){
    const name=string(b.name,18)
    must(![...roster,...s.guests].some(x=>x.name.toLowerCase()===name.toLowerCase()),'成员名重复')
    must(s.guests.length<100,'最多登记 100 位')
    s.guests.push({id,name,role:string(b.role,50),status:'trial',goal:string(b.goal,500),permission:'仅本人选中的本次文字，不操作设备',created:now(),capabilities:[]})
   }else{
    const g=s.guests.find(v=>v.id===b.id)
    must(g,'找不到这位候选')
    must(!s.jobs.some(j=>active(j.status)&&j.team.includes(id)),'请先结束在办事项')
    if(b.action==='activate'){
     const trial=s.jobs.find(j=>j.type==='task'&&j.trial&&!j.demo&&j.owner===b.id&&j.status==='accepted'&&(!b.job||j.id===b.job))
     must(g.status==='trial'&&trial&&(!b.job||b.n===latest(trial).n),'需要本人采纳本岗的试岗成果。演练示例不能用于转正。')
     g.qualification={job:trial.id,n:latest(trial).n,at:now()}
     g.status='active'
    }else{
     must(b.action==='retire'&&g.status!=='retired','请选择有效操作')
     g.status='retired'
     s.settings.team=s.settings.team.filter(x=>x!==g.id)
    }
   }
   record(s,'guest',b.id?(b.action==='activate'?'岗位转正':'岗位停用'):'登记试岗',id)
  })
  return {id}
 }
 function action(kind,b){
  must(plain(b))
  switch(kind){
   case 'undo-build':return build(b,true)
   case 'preview':return preview(b)
   case 'submit':return submit(b)
   case 'decision':return decide(b)
   case 'benchmark':return update(s=>{
    const card=benchmarks.find(t=>t.id===b.id)
    must(card&&definition(card)===b.definition,'验收题已更新，请重新打开题库',409)
    s.pickedCases??=[]
    const prior=s.pickedCases.find(t=>t.id===card.id)
    must((prior?.updated??null)===b.updated,'选择已变化，请重新核对',409)
    member(b.action,['keep','remove'])
    if(b.action==='remove'){
     must(prior,'这道题还没有选用')
     s.pickedCases=s.pickedCases.filter(t=>t.id!==card.id)
    }else{
     must(prior?.definition!==b.definition,'已纳入固定题',409)
     const record={id:card.id,definition:b.definition,updated:Math.max(now(),(prior?.updated||0)+1)}
     if(prior)Object.assign(prior,record);else s.pickedCases.push(record)
    }
    record(s,'benchmark',(b.action==='keep'?'纳入固定验收题 ':'移出固定验收题 ')+card.id,card.id)
   })
   case 'checkin':return update(s=>{
    s.checkins??=[]
    must(validPlanId(b.item),'无效的计划编号')
    const current=s.checkins.find(r=>r.item===b.item)
    must((current?.id||'')===b.latest,'这项已有新的试用记录，请重新核对',409)
    if(b.action==='remove'){
     const i=s.checkins.findIndex(r=>r.id===b.id&&r.item===b.item)
     must(i>=0,'没有这条试用记录')
     s.checkins.splice(i,1)
     record(s,'checkin','删除一条试用记录','plan-'+b.item)
     return
    }
    must(b.action==='add'&&s.checkins.length<3000,'请先整理试用记录')
    const entry={id:ticket(),item:b.item,at:now(),mark:member(b.mark,['pass','fix','later']),text:string(b.text,1400)}
    s.checkins.unshift(entry)
    record(s,'checkin','记录第 '+b.item+' 项试用结果','plan-'+b.item)
    return {id:entry.id}
   })
   case 'project':return update(s=>projectEdit(s,b))
   case 'continuity':
    must(!disposed,'服务已停止',409)
    return update(s=>editContinuity(s,b,continuityTools))
   case 'todo':return update(s=>todoEdit(s,b))
   case 'importance':return update(s=>{
    const j=jobBy(s,b.id);checkRevision(j,b)
    must(j.type!=='chat'&&!j.trial&&!j.demo&&typeof b.important==='boolean','仅正式委托可标记为重要')
    must((j.important===true)!==b.important,'已设置，请刷新后查看',409)
    j.important=b.important
    record(s,'importance',j.important?'列为重要委托':'取消重要标记',j.id)
   })
   case 'retest':return update(s=>{
    const j=jobBy(s,b.id);checkRevision(j,b)
    must(j.status==='accepted'&&j.type!=='chat'&&!j.trial&&!j.demo,'请先采纳正式委托')
    j.retests??=[]
    must(b.count===j.retests.length,'复验已变化，请刷新查看',409)
    const t={id:ticket(),n:b.n,at:now()}
    for(const k of ['question','dissent','before','after','outcome'])t[k]=string(b[k],1200)
    must(t.question!==j.title,'请用一个不同于原委托的新问题复验')
    j.retests.push(t)
    record(s,'retest','对第 '+t.n+' 稿完成一次判断复验',j.id)
   })
   case 'settings':return setting(b)
   case 'guest':return guest(b)
   case 'memory':return memory(b)
   case 'read':return update(s=>{s.read=unique([...s.read,...ids(b.ids,250)]).slice(-18000)})
   case 'dismiss':return update(s=>{s.ignored=unique([...s.ignored,string(b.id,160)]).slice(-1800)})
   case 'deleteChat':return update(s=>{
    const j=jobBy(s,b.id)
    must(j.type==='chat'&&!active(j.status)&&!s.jobs.some(j=>active(j.status)&&j.history.includes(b.id)),'请先停止正在进行的对话')
    s.jobs=s.jobs.filter(v=>v.id!==j.id)
    removeLinks(s,b.id)
    record(s,'forget','删除一条对话')
   })
   case 'inspect':return inspectBackup(b.backup)
   case 'restore':
   case 'rollback':{
    noActive(store.state)
    const backup=kind==='rollback'?store.rollback():b.backup
    must(backup&&backup.digest===b.digest,'请先核对恢复预览')
    store.restore(backup,b.revision);island.reset();previewKeys.clear();notify(store.state.revision);return
   }
   case 'rollbackInfo':return inspectBackup(store.rollback())
   case 'purgeRollback':store.purgeRollback();return
   default:must(false,'不支持的操作',404)
  }
 }
 return {getState,get queueFault(){return queueFault},action,
  applyBuild:b=>build(b,false),
  beginIsland:island.beginIsland,finishIsland:island.finishIsland,keepIsland:island.keepIsland,
  shutdown(){disposed=true;island.shutdown();controller?.abort();ctx.clear();previewKeys.clear()}}
}
