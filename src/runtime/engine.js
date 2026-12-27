import {setImmediate as nextTurn} from 'node:timers/promises'
import {roster,role,active,dayKey,latest,skill,providerName,memoryAvailable,unique} from '../shared/catalog.js'
import {now,ticket,must,member,ids,string,record,plain,hash,patch,inspectBackup} from './store.js'
import {collect,runSkill,taskPrompt,verifyEvidence,localStep,skillTitle} from './work.js'
import {complete} from '../bridge/text.js'
const jobBy=(s,id)=>{let j=s.jobs.find(item=>item.id===id);must(j,'没有这份委托',404);return j}
const getRole=(s,id)=>{const r=role(id,s.guests);must(r&&r.status!=='retired','未找到该角色，或该成员已暂停');return r}
const deadline=date=>{
 if(!date)return ''
 must(typeof date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(date)&&Number.isFinite(+new Date(date+'T12:00:00'))&&dayKey(date+'T12:00:00')===date,'无效日期')
 return date
}
const noActive=s=>must(!s.jobs.some(j=>active(j.status)),'先取消或等待当前工作结束',409)
const reason=msg=>string(msg??'',1800,false)
const userFields=['title','context','goal','prior','sourceIds','memoryIds','history','due']
function buildJob(s,raw){
 must(plain(raw))
 const type=member(raw.type||'task',['task','round','chat'])
 const name=type==='round'?'round':type==='chat'?'chat':string(raw.skill)
 const settings=skill(name),provider=member(raw.provider,['local','codex','claude'])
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
  id:ticket(),type,owner,team,skill:name,trial,provider,created:now(),updated:now(),versions:[],
  title:string(raw.title,type==='chat'?4000:220),goal:type==='chat'?'':string(raw.goal,800),
  context:string(raw.context??'',16000,false),prior:string(raw.prior??'',2000,false),due:deadline(raw.due),
  sourceIds:ids(raw.sourceIds??[],8),memoryIds:ids(raw.memoryIds??[],5),
  history:ids(raw.history??[],6),status:'queued'
 }
 for(const id of j.history){
  const c=jobBy(s,id)
  must(type==='chat'&&c.owner===owner&&c.type==='chat'&&c.status==='ready','只能引用与当前居民已完成的对话')
 }
 if(provider==='local'&&name!=='research')must(j.context,'请附上要处理的材料')
 return j
}
function memoriesFor(s,j){
 return j.memoryIds.map(id=>{
  let m=s.memories.find(x=>x.id===id)
  must(m&&memoryAvailable(m,j.owner,j.team,j.id),'记忆已撤回、已过期或不属于此范围，请重新选择')
  return m
 })
}
function makeVersion(j,feedback,sources){
 return {n:j.versions.length+1,at:now(),status:'queued',feedback,steps:[],sources,output:'',decision:'',error:'',check:'',
  brief:Object.fromEntries(userFields.map(k=>[k,structuredClone(j[k])]))}
}
function mark(j,status){
 j.updated=now();j.status=latest(j).status=status
 if(!active(status))latest(j).ended=j.updated
}
function checkRevision(j,body){
 must(body.n===j.versions.length&&(!body.status||body.status===j.status),'这份委托的状态已改变，请刷新',409)
}
function approveInputs(s,job,lib,feedback){
 const memories=memoriesFor(s,job)
 const sources=job.sourceIds.length||job.skill==='research'?collect(lib,job.title,job.sourceIds,feedback):[]
 const prompts=job.provider==='local'?[]:job.team.map(id=>({actor:id,prompt:taskPrompt(s,job,id,sources,memories,feedback)}))
 must(prompts.every(r=>r.prompt.length<=24000),'每次输入上限 24000 字，请减少材料')
 return {prompts,sources,memories}
}
function prepared(s,b,lib){
 must(!s.settings.paused,'已暂停接单。可在设置中恢复。',409)
 let j,feedback=''
 if(b.id){
  const last=jobBy(s,b.id);checkRevision(last,b)
  must(['blocked','changes','cancelled'].includes(last.status),'当前不能重新交付',409)
  must(last.versions.length<100,'此任务已到版本上限，请新建')
  const fresh=buildJob(s,{...last,...Object.fromEntries(userFields.filter(k=>b[k]!==undefined).map(k=>[k,b[k]]))})
  j={...fresh,id:last.id,created:last.created,versions:last.versions,trial:last.trial}
  feedback=reason(b.feedback??latest(last).decision)
 }else j=buildJob(s,b)
 const ctx=approveInputs(s,j,lib,feedback)
 return {j,feedback,...ctx}
}
function confirmation(plan){
 const {j,prompts,feedback,sources}=plan
 return hash({owner:j.owner,team:j.team,provider:j.provider,prompts,sourceIds:sources.map(x=>x.id),type:j.type,feedback})
}
const readableError=e=>e.status||e.safe?String(e.message).slice(0,340):'执行未完成，请检查输入或稍后重试'
export function createEngine({store,library,model=complete,providers=[],notify=()=>{}}){
 let working=false,controller=null,current='',disposed=false
 const ctx=new Map(),previewKeys=new Map()
 const update=(fn,revision)=>{const v=store.edit(fn,revision);notify(store.state.revision);return v}
 const getState=()=>({...store.state,hasRollback:store.hasRollback,providers,calls:store.calls})
 function checkAvailability(j){
  if(j.provider!=='local'){
   must(providers.some(p=>p.name===j.provider&&p.ready),'所选文字通道暂不可用，请刷新通道状态。',409)
   const pending=store.state.jobs.filter(x=>active(x.status)&&x.provider!=='local').reduce((a,x)=>a+x.team.length-(latest(x).startedCalls||0),0)
   must(store.calls+j.team.length+pending<=store.state.settings.limit,'今日模型调用上限不足，请缩小队伍或调整设置',409)
  }
 }
 function preview(b){
  const plan=prepared(store.state,b,library)
  checkAvailability(plan.j)
  for(const [key,v] of previewKeys)if(v.expires<now())previewKeys.delete(key)
  if(previewKeys.size>50)previewKeys.delete(previewKeys.keys().next().value)
  const key=ticket()
  previewKeys.set(key,{sig:confirmation(plan),expires:now()+5*60000})
  return {key,provider:plan.j.provider,team:plan.j.team,prompts:plan.prompts,sources:plan.sources,feedback:plan.feedback}
 }
 function submit(b){
  const plan=prepared(store.state,b,library),{j,feedback,sources,prompts}=plan
  checkAvailability(j)
  must(!store.state.jobs.some(x=>active(x.status)&&x.title===j.title&&x.owner===j.owner),'已有同题委托在处理',409)
  if(j.provider!=='local'){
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
   record(s,'submitted',job.type==='chat'?'已发起对话':'已交出第 '+job.versions.length+' 稿委托',job.id,'owner',job.trial)
  })
  ctx.set(job.id,prompts)
  setImmediate(pump)
  return {id:job.id}
 }
 function cancelJob(s,j,label){
  mark(j,'cancelled');latest(j).error=label
  record(s,'cancelled',label,j.id,'owner',j.trial)
 }
 function stop(id){
  ctx.delete(id);if(current===id)controller?.abort()
 }
 async function pump(){
  if(disposed||working||store.state.settings.paused)return
  const j=store.state.jobs.slice().reverse().find(v=>v.status==='queued')
  if(!j)return
  const {id,provider}=j,n=j.versions.length
  working=true;current=id;controller=new AbortController()
  const {signal}=controller
  const valid=()=>{
   const job=store.state.jobs.find(x=>x.id===id)
   return !disposed&&!signal.aborted&&job&&job.versions.length===n&&active(job.status)
  }
  const advance=fn=>{
   if(!valid())return false
   update(s=>{const job=jobBy(s,id);fn(s,job,latest(job))})
   return true
  }
  const emit=(actor,tool,output,usage)=>advance((s,j,v)=>{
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
    const stored=memoriesFor(store.state,j)
    const material=[j.context,...stored.map(m=>m.text)].filter(Boolean).join('\n')
    const effective={...j,context:material}
    if(j.skill==='research')must(sources.length,'找不到可核对的资料。请缩短题目或指定资料后重新提交。')
    output=runSkill(store.state,effective,sources).slice(0,48000)
    emit(j.owner,'本机 · '+skillTitle(j.skill),output)
    for(const actor of j.team.slice(1)){
     await nextTurn()
     if(!valid())return
     emit(actor,'本机 · 岗位复查',localStep(actor,j,output,sources,library).slice(0,4000))
    }
   }else{
    const prompts=ctx.get(id)
    must(prompts?.length===j.team.length,'文字预览已失效，需重新确认')
    const drafts=[]
    for(const {actor,prompt} of prompts){
     if(!valid())return
     memoriesFor(store.state,j)
     must(!store.state.settings.paused&&store.calls<store.state.settings.limit,'暂停或额度不足')
     const callId=ticket()
     advance((s,j,v)=>{
      s.usage.push({id:callId,day:dayKey(),at:now(),provider,job:id})
      v.startedCalls=(v.startedCalls||0)+1
      v.actor=actor
     })
     let result
     try{result=await model(provider,prompt,signal)}catch(e){e.safe=true;throw e}
     if(!valid())return
     must(typeof result.text==='string'&&result.text.trim(),'文字服务未返回内容')
     advance(s=>{const call=s.usage.find(c=>c.id===callId);if(call)call.usage=result.usage||null})
     if(!emit(actor,providerName[provider],result.text,result.usage))return
     drafts.push((prompts.length>1?'【'+getRole(store.state,actor).name+' · 同通道分岗作答】\n':'')+result.text)
    }
    output=drafts.join('\n\n')
   }
   if(!valid())return
   const review=verifyEvidence(library,sources,output)
   advance((s,j,v)=>{
    v.output=output
    v.check=review.message
    v.flags=review.issues
    if(j.skill==='research'&&sources.length<3)v.check+='\n实际只有 '+sources.length+' 条材料，未满三条。'
    if(v.n>1&&j.versions.at(-2).output===output)v.check+='\n与上一稿完全相同。请核对修改要求，必要时调整输入。'
    mark(j,'ready')
    record(s,'ready',j.type==='chat'?'收到了回答':'第 '+v.n+' 稿已交付，待你验收',id,j.owner,j.trial)
   })
  }catch(e){
   advance((s,j,v)=>{mark(j,'blocked');v.error=readableError(e);record(s,'blocked','需你处理 · 查看原因',id,j.owner,j.trial)})
  }finally{working=false;controller=null;current='';ctx.delete(id);if(!disposed)setImmediate(pump)}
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
    j.reflection=note;j.reflected=now()
    record(s,'reflection','记录了一次复盘',j.id,'owner',j.trial);return
   }
   if(next==='reopen'){
    must(j.status==='accepted'&&note,'请填写撤回原因')
    v.pastDecision=v.decision;v.decision=note;mark(j,'changes')
    record(s,'changes','已撤回采纳，移出展馆',j.id,'owner',j.trial);return
   }
   must(j.status==='ready','不能跳过交付或重复验收',409)
   must(next==='accepted'||note,'请说明原因')
   if(next==='accepted')must(v.output.trim()&&!v.flags?.length,'引用检查有未处理项，请退回修订')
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
   if(['limit','paused','desk','decor','plants','team'].some(k=>Object.hasOwn(b.values,k)))record(s,'settings','已调整 '+Object.keys(b.values).map(k=>({paused:'接单状态',limit:'调用上限',desk:'今日心愿',decor:'布置',plants:'种植',team:'小队'})[k]||'偏好').join('、'))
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
    if(b.action==='delete'){s.memories=s.memories.filter(a=>a.id!==b.id);record(s,'forget','已删除一条记忆');return}
    if(['withdraw','renew'].includes(b.action)){
     m.withdrawn=b.action==='withdraw';m.updated=Math.max(now(),m.updated+1);record(s,'memory',m.withdrawn?'已停用记忆':'已恢复记忆',m.id);return
    }
   }
   const scope=member(b.scope,['personal','resident','team','project'])
   const until=deadline(b.until)
   const team=scope==='team'?ids(b.team):[]
   if(scope==='team'){must(team.length>=2,'至少选择两位成员');team.forEach(id=>getRole(s,id))}
   const owner=scope==='resident'?getRole(s,b.owner).id:''
   if(scope==='project'||b.job)jobBy(s,b.job)
   const r={id:mId,scope,owner,team,until,job:b.job||'',text:string(b.text,3000),source:string(b.source||'亲自记录',250),withdrawn:m?.withdrawn||false,created:m?.created||now(),updated:Math.max(now(),(m?.updated||0)+1)}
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
     must(g.status==='trial'&&s.jobs.some(j=>j.trial&&j.owner===b.id&&j.status==='accepted'),'需本人采纳一次试岗成果')
     g.status='active'
    }else{must(b.action==='retire','请选择有效操作');g.status='retired'}
   }
   record(s,'guest',b.id?(b.action==='activate'?'岗位转正':'岗位停用'):'登记试岗',id)
  })
  return {id}
 }
 function action(kind,b){
  must(plain(b))
  switch(kind){
   case 'preview':return preview(b)
   case 'submit':return submit(b)
   case 'decision':return decide(b)
   case 'settings':return setting(b)
   case 'guest':return guest(b)
   case 'memory':return memory(b)
   case 'read':return update(s=>{s.read=unique([...s.read,...ids(b.ids,250)]).slice(-18000)})
   case 'dismiss':return update(s=>{s.ignored=unique([...s.ignored,string(b.id,160)]).slice(-1800)})
   case 'deleteChat':return update(s=>{
    const j=jobBy(s,b.id)
    must(j.type==='chat'&&!active(j.status)&&!s.jobs.some(j=>active(j.status)&&j.history.includes(b.id)),'请先停止正在进行的对话')
    s.jobs=s.jobs.filter(v=>v.id!==j.id)
    record(s,'forget','删除一条对话')
   })
   case 'inspect':return inspectBackup(b.backup)
   case 'restore':
   case 'rollback':{
    noActive(store.state)
    const backup=kind==='rollback'?store.rollback():b.backup
    must(backup&&backup.digest===b.digest,'请先核对恢复预览')
    store.restore(backup,b.revision);previewKeys.clear();notify(store.state.revision);return
   }
   case 'rollbackInfo':return inspectBackup(store.rollback())
   case 'purgeRollback':store.purgeRollback();return
   default:must(false,'不支持的操作',404)
  }
 }
 return {getState,action,shutdown(){disposed=true;controller?.abort();ctx.clear();previewKeys.clear()}}
}
