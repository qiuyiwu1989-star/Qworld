import {bookable,questionLimit,venueAt} from '../shared/continuity.js'

// The journal owns these relationships. No record in here belongs in a
// blueprint, a guest's visit, a project prompt or an actor's memory.
const empty=()=>({version:0,links:[],bookmarks:[]})
const exact=(v,keys)=>v!==null&&typeof v==='object'&&Object.getPrototypeOf(v)===Object.prototype&&
 Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k))
const stamp=n=>Number.isSafeInteger(n)&&n>=0
const list=(items,max)=>Array.isArray(items)&&items.length<=max&&Object.keys(items).length===items.length&&
 Array.from(items.keys()).every(i=>Object.hasOwn(items,i))
const validQuestion=text=>typeof text==='string'&&text.length<=questionLimit&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/u.test(text)
function advance(c,must){
 must(stamp(c.version+1),'书签版本已超出范围，请核对存档')
 c.version++
}
function placesIn(atlas,recoverable){
 const plots=(atlas?.islands||[]).flatMap(island=>island.plots)
 if(recoverable&&atlas?.undo?.before)plots.push(...atlas.undo.before.plots)
 return new Set(plots.map(p=>p.venueId).filter(Boolean))
}

// Validate references only after the atlas (including its undo), jobs and
// folders have been checked. Older journals have no continuity field at all.
export function checkContinuity(s,must){
 if(!Object.hasOwn(s,'continuity'))return
 const c=s.continuity
 const error='场所关联或项目书签无效，请核对备份'
 must(exact(c,['version','links','bookmarks'])&&stamp(c.version),error)
 const places=placesIn(s.atlas,true),projects=new Map((s.projects||[]).map(p=>[p.id,p]))
 must(list(c.links,places.size)&&list(c.bookmarks,projects.size),error)
 must(c.version>0||!c.links.length&&!c.bookmarks.length,error)
 for(const link of c.links){
  must(exact(link,['venueId','projectId'])&&places.delete(link.venueId)&&projects.has(link.projectId),error)
 }
 for(const b of c.bookmarks){
  must(exact(b,['projectId','jobId','n','question','updated'])&&validQuestion(b.question)&&
   b.question===b.question.trim()&&stamp(b.updated)&&b.updated<=8640000000000000,error)
  const project=projects.get(b.projectId)
  must(project?.tasks.includes(b.jobId),error)
  const job=s.jobs.find(j=>j.id===b.jobId)
  must(bookable(job,job?.versions.find(v=>v.n===b.n)),error)
  projects.delete(b.projectId) // only one personal bookmark per project
 }
}

// Normal construction discards the previous undo snapshot. Its deleted
// venues lose their links before considering any newly built venues. An undo
// instead retains only links still present on the restored island.
export function pruneContinuity(s,must,recoverable=true){
 const c=s.continuity
 if(!c)return
 const places=placesIn(s.atlas,recoverable)
 const projects=new Map((s.projects||[]).map(p=>[p.id,p]))
 const links=c.links.filter(l=>places.has(l.venueId)&&projects.has(l.projectId))
 const bookmarks=c.bookmarks.filter(b=>projects.get(b.projectId)?.tasks.includes(b.jobId))
 if(links.length===c.links.length&&bookmarks.length===c.bookmarks.length)return
 advance(c,must)
 c.links=links
 c.bookmarks=bookmarks
}

export function restoreContinuity(next,previous,must){
 // Even a first bookmark may have been previewed before the restore.
 if(!next.continuity&&!previous.continuity&&!next.projects?.length&&!previous.projects?.length)return
 const c=next.continuity??=empty()
 c.version=Math.max(c.version,previous.continuity?.version??0)
 advance(c,must)
}

const fields=['action','version','atlasVersion','projectId','projectUpdated']
function checkRequest(b,kept,must){
 const error='请核对本人选择的项目、场所和稿号'
 must(b&&typeof b==='object'&&(kept?b.action==='keep':['link','unlink','bookmark','clear'].includes(b.action)),error)
 const keys=[...fields]
 if(['link','unlink'].includes(b.action)||Object.hasOwn(b,'venueId')){
  keys.push('venueId')
  must(typeof b.venueId==='string'&&b.venueId,error)
 }
 if(b.action==='bookmark'){
  keys.push('jobId','n','jobN','jobStatus','attach')
  must(typeof b.attach==='boolean'&&typeof b.jobId==='string'&&stamp(b.n)&&b.n>0&&stamp(b.jobN)&&typeof b.jobStatus==='string',error)
 }
 if(kept||b.action==='bookmark'){
  keys.push('question')
  must(validQuestion(b.question),'只留一条未决问题，最多 '+questionLimit+' 字')
 }
 must(exact(b,keys)&&stamp(b.version)&&stamp(b.atlasVersion)&&stamp(b.projectUpdated)&&typeof b.projectId==='string',error)
}

// Only the server's one-time island receipt path can supply keptId. A browser
// action for an existing job must reference its exact version and also attest
// to the latest revision and status that were shown when it was selected.
export function editContinuity(s,b,{must,now,projectEdit,record},keptId){
 const kept=keptId!==undefined
 checkRequest(b,kept,must)
 const c=s.continuity??=empty()
 const {action,projectId,venueId}=b
 const project=s.projects?.find(p=>p.id===projectId)
 must(c.version===b.version&&(s.atlas?.version??0)===b.atlasVersion,'场所或书签已变化，请刷新后核对。',409)
 must(project&&project.updated===b.projectUpdated,'项目或分工已变化，请重新选择。',409)
 must(action==='unlink'||project.status==='open','项目已归档，只能阅读或解除场所关联。',409)
 const link=c.links.find(l=>l.venueId===venueId)
 if(venueId){
  // An explicitly unlinked, temporarily removed venue stays unlinked on undo.
  must(action==='unlink'||venueAt(s,venueId),'这处场所未落成、已移除或还没有稳定编号。',409)
  must(action==='link'||link?.projectId===projectId,'这里关联的项目已变化，请重新核对。',409)
 }
 const result={projectId}
 let label
 if(action==='link'){
  must(link?.projectId!==projectId,'这里已关联该项目。',409)
  if(link)link.projectId=projectId
  else c.links.push({venueId,projectId})
  label='关联自建场所与项目'
 }else if(action==='unlink'){
  c.links=c.links.filter(l=>l.venueId!==venueId)
  label='解除场所关联'
 }else if(action==='clear'){
  must(c.bookmarks.some(a=>a.projectId===projectId),'书签已清除，请刷新。',409)
  c.bookmarks=c.bookmarks.filter(a=>a.projectId!==projectId)
  label='清除项目书签'
 }else{
  const jobId=kept?keptId:b.jobId,n=kept?1:b.n
  const job=s.jobs.find(j=>j.id===jobId)
  must(job&&(kept||job.versions.at(-1).n===b.jobN&&job.status===b.jobStatus),'委托版次或状态已变化，请重新选稿。',409)
  must(bookable(job,job.versions.find(v=>v.n===n)),'请选择已有正文、经手人和已核对依据的正式稿件。',409)
  if(!project.tasks.includes(jobId)){
   must(kept||b.attach,'这份稿件还不在项目中，请先明确收录。',409)
   projectEdit(s,{action:'attach',id:projectId,job:jobId,updated:b.projectUpdated})
  }
  const prior=c.bookmarks.find(a=>a.projectId===projectId)
  const question=b.question.trim()
  must(!prior||prior.jobId!==jobId||prior.n!==n||prior.question!==question,'这一稿和问题已经留在桌上。',409)
  const entry={projectId,jobId,n,question,updated:now()}
  if(prior)Object.assign(prior,entry)
  else c.bookmarks.push(entry)
  Object.assign(result,{jobId,n})
  label='留下项目书签'
 }
 advance(c,must)
 record(s,'continuity',label,projectId)
 return {...result,version:c.version}
}
