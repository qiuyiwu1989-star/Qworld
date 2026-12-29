import {DatabaseSync} from 'node:sqlite'
import {randomUUID,createHash} from 'node:crypto'
import {chmodSync,mkdirSync} from 'node:fs'
import {dirname} from 'node:path'
import {active,latest,dayKey,roster,skill,unique,statuses,issueLabels,suggestions,pairedText,textProviders} from '../shared/catalog.js'
import {checkAtlas,restoreAtlas} from './atlas.js'
import {checkContinuity,pruneContinuity,restoreContinuity} from '../projects/continuity.js'

export const now=()=>Date.now()
export class InputError extends Error {
 constructor(message,status=400){super(message);this.status=status}
}
export const fail=(msg,status)=>{throw new InputError(msg,status)}
export const must=(ok,msg='资料不完整，请检查输入',status=400)=>{if(!ok)fail(msg,status)}
export const plain=v=>v&&typeof v==='object'&&!Array.isArray(v)
export const string=(v,max=100,required=true)=>{
 must(typeof v==='string'&&v.length<=max&&(!required||v.trim()),'请填写有效内容，最多 '+max+' 字')
 return v.trim()
}
export const member=(v,allowed,label='选项')=>{must(allowed.includes(v),label+' 无效');return v}
export const deadline=date=>{
 if(!date)return ''
 must(typeof date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(date)&&Number.isFinite(+new Date(date+'T12:00:00'))&&dayKey(date+'T12:00:00')===date,'无效日期')
 return date
}
export const ids=(v,limit=6)=>{
 must(Array.isArray(v)&&v.length<=limit,'最多可选 '+limit+' 项')
 return unique(v.map(id=>string(id,160)))
}
export const ticket=()=>randomUUID()
export const fresh=()=>({
 version:1,revision:0,updated:now(),created:now(),
 settings:{paused:false,limit:8,islandLimit:40,quiet:false,time:'auto',season:'auto',weather:'clear',motion:true,decor:'mint',plants:0,desk:'今天我想弄清什么？',pins:[],visited:[],stamps:[],team:[],sound:0,music:0},
 projects:[],todos:[],checkins:[],pickedCases:[],jobs:[],events:[],memories:[],guests:[],ignored:[],read:[],usage:[],islandUsage:[]
})
export function record(s,kind,label,ref='',actor='owner',trial=false){
 const e={id:ticket(),at:now(),kind,label,ref,actor,trial:!!trial}
 const job=ref&&s.jobs.find(j=>j.id===ref)
 if(job?.versions?.length)e.n=latest(job).n
 if(job?.demo)e.demo=true
 s.events.unshift(e)
 return e
}
function checkSettings(a,guests=[]){
 must(plain(a),'缺少设置')
 const choices={time:['auto','day','night'],season:['auto','spring','summer','autumn','winter'],weather:['clear','rain','cloudy','snow'],decor:['mint','sunset','ocean']}
 for(const [k,list] of Object.entries(choices))member(a[k],list,k)
 for(const [k,max] of Object.entries({limit:50,plants:8,sound:100,music:100}))must(Number.isInteger(a[k])&&a[k]>=0&&a[k]<=max,'偏好设置数值超出范围')
 if(a.islandLimit!==undefined)must(Number.isInteger(a.islandLimit)&&a.islandLimit>=0&&a.islandLimit<=200,'岛上对话每日上限须在 0 至 200 之间')
 for(const key of ['paused','quiet','motion'])must(typeof a[key]==='boolean')
 string(a.desk,400,false)
 const team=ids(a.team)
 must(team.length===a.team.length&&team.every(id=>roster.some(r=>r.id===id)||guests.some(g=>g.id===id&&g.status==='active')),'请选择常住居民或已转正的在岗成员')
 for(const key of ['stamps','visited'])for(const id of ids(a[key]))must(roster.some(r=>r.id===id),'名册中没有对应居民')
 ids(a.pins,60)
}
export function patch(s,delta){
 must(plain(delta)&&Object.keys(delta).length>0&&Object.keys(delta).every(k=>Object.hasOwn(s.settings,k)),'设置不存在')
 let next={...s.settings,...delta}
 checkSettings(next,s.guests)
 s.settings=next
}
export const validPlanId=id=>typeof id==='string'&&/^(0[1-9]|[1-5][0-9]|6[0-4]|Q0[1-7])$/.test(id)
export const fieldLimit=319999
const safeStrings=(v,depth=0)=>{
 must(depth<14,'存档嵌套过深')
 if(typeof v==='string')must(v.length<=fieldLimit,'存档字段过长')
 else if(v&&typeof v==='object'){
  for(const k in v){
   must(!['__proto__','prototype','constructor'].includes(k),'存档字段不支持')
   safeStrings(v[k],depth+1)
  }
 }
}
function rows(array){
 must(Array.isArray(array)&&array.every(a=>plain(a)&&typeof a.id==='string'&&/^[A-Za-z0-9_-]{1,90}$/.test(a.id))&&new Set(array.map(a=>a.id)).size===array.length,'记录或编号重复')
 return array
}
const validTime=t=>Number.isSafeInteger(t)&&t>=0&&t<=8640000000000000
export function checkIslandMeter(usage){
 must(Array.isArray(usage)&&usage.length<=3,'岛上对话每轮最多三次本机推理')
 for(const row of usage)must(plain(row)&&Object.keys(row).length===2&&['input','output'].every(k=>
  Object.hasOwn(row,k)&&Number.isSafeInteger(row[k])&&row[k]>=0),'岛上对话用量无效')
}
function checkIslandRecords(records){
 for(const item of rows(records)){
  const {day,at,ended,usage,stopped,job}=item
  must(Object.keys(item).every(k=>['id','day','at','ended','usage','stopped','job'].includes(k)),'岛上对话计数不能包含对话内容')
  must(validTime(at)&&typeof day==='string'&&day&&deadline(day)&&typeof stopped==='boolean','岛上对话记录不完整')
  checkIslandMeter(usage)
  if(ended===undefined)must(!usage.length&&!stopped,'未结束的岛上对话记录不完整')
  else must(validTime(ended)&&(stopped||usage.length>0),'岛上对话缺少完成凭据')
  // Device usage survives a restore, so a linked job may no longer be in the journal.
  if(job!==undefined)must(ended!==undefined&&!stopped&&typeof job==='string'&&/^[A-Za-z0-9_-]{1,90}$/.test(job),'岛上对话收稿记录不完整')
 }
}
export function parentOf(s,raw){
 must(plain(raw),'交接线索不完整')
 const source=s.jobs.find(j=>j.id===raw.id&&j.type!=='chat'&&!j.trial&&!j.pair)
 const v=source?.versions.find(v=>v.n===raw.n)
 must(v?.output?.trim(),'交接的原稿不存在或尚未交回')
 const actors=ids(raw.actors)
 must(actors.length>0&&actors.length===raw.actors.length&&actors.every(actor=>v.steps.some(r=>r.actor===actor&&r.output?.trim())),'请选择原稿中有产出的岗位')
 return {id:source.id,n:v.n,actors}
}
function checkBrief(b){
 must(plain(b),'存档缺少委托快照')
 for(const k of ['title','goal','context','prior','due'])string(b[k],24000,k==='title')
 deadline(b.due)
 // An old version can refer to a note, chat or book no longer present.
 ids(b.sourceIds,8);ids(b.memoryIds,5);ids(b.history,6)
}
function checkVersion(j,v,i){
 must(plain(v)&&v.n===i+1&&Array.isArray(v.steps)&&Array.isArray(v.sources)&&validTime(v.at),'委托版本不完整')
 checkBrief(v.brief)
 member(v.status,Object.keys(statuses),'版本状态')
 if(i<j.versions.length-1)member(v.status,['blocked','changes','cancelled'],'历史稿状态')
 for(const k of ['output','feedback','decision','error','check'])must(typeof v[k]==='string')
 for(const k of ['started','ended'])if(v[k]!==undefined)must(validTime(v[k]))
 if(v.reflectionVersion!==undefined)must(Number.isSafeInteger(v.reflectionVersion)&&v.reflectionVersion>0,'复盘版次错误')
 if(v.reflection!==undefined){string(v.reflection,1800);must(validTime(v.reflected))}
 if(v.cancellation!==undefined){string(v.cancellation,1800);must(v.status==='cancelled')}
 if(v.pastDecision!==undefined)must(typeof v.pastDecision==='string')
 if(v.startedCalls!==undefined)must(Number.isInteger(v.startedCalls)&&v.startedCalls>=0&&v.startedCalls<=j.team.length)
 if(v.actor!==undefined)member(v.actor,j.team,'执行成员')
 // Unfinished and interrupted drafts do not have a review yet.
 if(v.flags!==undefined)must(Array.isArray(v.flags)&&v.flags.every(x=>typeof x==='string'),'交付检查结果不完整')
 if(['ready','accepted','changes','rejected'].includes(v.status))must(v.output.trim(),'缺少交付内容')
 for(const a of v.sources){
  must(plain(a)&&['title','id','excerpt','url','kind'].every(k=>typeof a[k]==='string'),'出处信息不完整')
  for(const k of ['source','field','matched'])if(a[k]!==undefined)must(typeof a[k]==='string')
 }
 for(const a of v.steps){
  must(plain(a)&&validTime(a.at)&&typeof a.output==='string'&&typeof a.tool==='string','委托步骤不完整')
  member(a.actor,j.team,'步骤经办人')
 }
}
export function validate(s){
 must(plain(s)&&s.version===1&&Number.isSafeInteger(s.revision)&&validTime(s.updated)&&validTime(s.created),'存档版本不兼容')
 safeStrings(s);must(Array.isArray(s.guests));checkSettings(s.settings,s.guests)
 if(Object.hasOwn(s,'atlas'))checkAtlas(s.atlas,must)
 for(const a of rows(s.guests)){
  must(a.id.startsWith('guest-')&&Array.isArray(a.capabilities)&&a.capabilities.every(t=>typeof t==='string'))
  for(const key of ['name','role','goal','permission','status'])string(a[key],500)
  member(a.status,['trial','active','retired'])
 }
 const members=[...roster,...s.guests].map(x=>x.id)
 for(const j of rows(s.jobs)){
  member(j.type,['chat','task','round'])
  member(j.status,Object.keys(statuses));member(j.provider,['local',...textProviders],'执行通道')
  must(validTime(j.created)&&validTime(j.updated)&&Array.isArray(j.versions)&&j.versions.length>0&&j.versions.length<=100)
  must(j.type==='chat'||skill(j.skill))
  must(typeof j.trial==='boolean'&&(j.demo===undefined||typeof j.demo==='boolean'))
  if(j.originFolder!==undefined)string(j.originFolder,90)
  if(j.pair!==undefined){
   must(plain(j.pair)&&typeof j.pair.from==='string'&&j.pair.from.length<=90&&j.demo&&!j.trial&&j.type==='task'&&textProviders.includes(j.provider)&&j.skill==='write'&&j.owner==='kimi-code'&&j.team.length===1&&j.versions.length===1,'对照练习格式错误')
   must(!j.originFolder&&!j.parent&&!j.prior&&!j.history.length&&!j.memoryIds.length&&!j.sourceIds.length&&!j.due,'对照练习包含额外资料')
   must(hash(pairedText(j))===j.pair.stamp&&hash(pairedText(latest(j).brief))===j.pair.stamp,'对照题目发生变化')
   member(j.status,['queued','running','blocked','cancelled','tested'],'对照进度')
   if(j.status==='tested')must(latest(j).output?.trim()&&latest(j).steps.length===1,'缺少对照练习答复')
  }else must(j.status!=='tested','没有对应的通道对照')
  if(j.important!==undefined)must(typeof j.important==='boolean')
  if(j.type==='chat'||j.trial||j.demo)must(!j.important&&!j.retests?.length,'试岗或对话不能标记为重要或包含复验')
  if(j.reflection!==undefined){string(j.reflection,1800);must(validTime(j.reflected))}
  if(j.retests!==undefined)for(const item of rows(j.retests)){
   must(validTime(item.at)&&Number.isInteger(item.n)&&item.n>=1&&item.n<=j.versions.length,'复验时间或版本号不完整')
   for(const k of ['question','dissent','before','after','outcome'])string(item[k],1200)
  }
  checkBrief(j)
  member(j.owner,members);must(ids(j.team).includes(j.owner)&&unique(j.team).length===j.team.length)
  for(const i of j.team)member(i,members)
  j.versions.forEach((v,i)=>checkVersion(j,v,i))
  must(latest(j).status===j.status)
 }
 const before=new Set(),paired=new Set()
 for(const g of s.guests)if(g.qualification!==undefined){
  const evidence=g.qualification
  must(plain(evidence)&&validTime(evidence.at)&&g.status!=='trial','转正凭据无效')
  const job=s.jobs.find(j=>j.id===evidence.job)
  const version=job?.versions.find(v=>v.n===evidence.n)
  must(job?.trial&&job.type==='task'&&job.owner===g.id&&!job.demo&&version&&(version.status==='accepted'||Object.hasOwn(version,'pastDecision')),'转正所凭的试岗记录不完整')
 }
 for(let i=s.jobs.length-1;i>=0;i--){
  const j=s.jobs[i]
  if(j.pair?.from){
   const first=s.jobs.find(r=>r.id===j.pair.from)
   must(before.has(j.pair.from)&&first?.pair?.from===''&&first.status==='tested'&&first.provider!==j.provider&&first.pair.stamp===j.pair.stamp,'对照题的第一份答复不匹配')
   if(active(j.status)||j.status==='tested'){
    must(!paired.has(first.id),'同一次对照有重复的答复')
    paired.add(first.id)
   }
  }
  // A handoff always refers to a prior job. A restored snapshot cannot invent a cycle.
  if(j.parent!==undefined){
   must(!j.trial&&j.type==='task','只允许正式委托接续已有产物')
   const parent=parentOf(s,j.parent)
   must(before.has(parent.id),'交接顺序不完整')
  }
  before.add(j.id)
 }
 if(s.projects!==undefined){
  const allowed=new Set(s.jobs.filter(j=>!j.trial&&!j.pair&&j.type!=='chat').map(j=>j.id))
  must(rows(s.projects).length<=200,'存档中的项目过多')
  const names=new Set()
  for(const p of s.projects){
   const label=string(p.name,70).toLowerCase()
   must(!names.has(label),'项目重名，请核对备份')
   names.add(label)
   must(validTime(p.created)&&validTime(p.updated)&&p.updated>=p.created,'项目时间无效')
   member(p.status,['open','archived'])
   string(p.goal,800);deadline(p.due)
   must(ids(p.team).length>0&&unique(p.team).length===p.team.length&&p.team[0]===p.lead,'项目负责人不完整')
   for(const id of p.team){member(id,members,'项目成员');must(!s.guests.some(g=>g.id===id&&g.status==='trial'),'项目成员不能处于试岗期')}
   must(ids(p.tasks,1000).length===p.tasks.length&&p.tasks.every(id=>allowed.has(id)),'项目中存在未找到的委托')
  }
 }
 checkContinuity(s,must)
 for(const a of rows(s.events))must(validTime(a.at)&&['actor','ref','kind','label'].every(k=>typeof a[k]==='string'))
 for(const a of rows(s.memories)){
  member(a.scope,['resident','personal','project','team','folder'])
  must(validTime(a.created)&&validTime(a.updated)&&typeof a.withdrawn==='boolean','记忆时间或状态无效')
  for(const k of ['text','owner','job','source','until'])string(a[k],4000,k==='text'||k==='job'&&a.scope==='project')
  deadline(a.until)
  if(a.scope==='resident')member(a.owner,members,'记忆所属成员')
  else must(!a.owner,'此记忆范围不能指定单一成员')
  const team=ids(a.team)
  if(a.scope==='folder')string(a.folder,90)
  else must(!a.folder,'此范围不可带入项目夹')
  if(a.scope==='team'||a.scope==='folder'){
   must(team.length>=(a.scope==='team'?2:1)&&team.length===a.team.length,'请检查记忆分工范围')
   for(const id of a.team)member(id,members,'记忆小队成员')
  }else must(!team.length,'此记忆范围不能指定小队')
 }
 must(Array.isArray(s.usage)&&s.usage.every(a=>plain(a)&&typeof a.day==='string'&&validTime(a.at)))
 // Legacy daily counters may not name a provider. They still consume quota.
 for(const entry of s.usage)if(entry.provider!==undefined)member(entry.provider,textProviders,'用量通道')
 if(s.islandUsage!==undefined)checkIslandRecords(s.islandUsage)
 if(s.pickedCases!==undefined){
  must(rows(s.pickedCases).length<=200,'固定验收题过多')
  for(const item of s.pickedCases){
   must(validTime(item.updated)&&/^[A-Z][0-9]{2,3}$/.test(item.id),'验收题编号无效')
   string(item.definition,8000)
  }
 }
 if(s.checkins!==undefined){
  must(rows(s.checkins).length<=3000,'试用记录过多')
  const jobs=new Set()
  for(const entry of s.checkins){
   must(validTime(entry.at)&&validPlanId(entry.item),'试用任务编号或时间无效')
   member(entry.mark,['pass','fix','later'])
   string(entry.text,1400)
   if(entry.job!==undefined){
    const job=s.jobs.find(j=>j.id===entry.job)
    must(entry.mark==='fix'&&job?.type==='task'&&!job.trial&&!job.demo&&!jobs.has(entry.job),'试用意见关联的改进委托无效')
    jobs.add(entry.job)
   }
  }
 }
 if(s.todos!==undefined){
  const keys=new Set()
  must(rows(s.todos).length<=1000,'本机待办过多')
  for(const t of s.todos){
   const type=member(t.type,['memory','job'])
   must(validTime(t.created)&&validTime(t.updated)&&typeof t.done==='boolean','待办时间或状态无效')
   member(t.kind,Object.keys(issueLabels))
   must((type==='memory')===['expiring','expired'].includes(t.kind),'待办来源有误')
   const source=(type==='job'?s.jobs:s.memories).find(x=>x.id===t.ref)
   must(source&&Number.isInteger(t.n)&&(type==='job'?t.n>=1&&t.n<=source.versions.length:t.n===0),'待办关联的原件不存在')
   string(t.key,160)
   must(!keys.has(t.key)&&t.key.startsWith(t.ref+'_'+t.n+'_')&&t.key.endsWith('_'+t.kind),'待办重复或来源有误')
   keys.add(t.key)
  }
 }
 ids(s.ignored,2000);ids(s.read,20000)
 return s
}
export const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex')
export function backup(s){
 return {format:'YiVerse-local-1',when:now(),digest:hash(s),state:structuredClone(s)}
}
export function inspectBackup(b){
 must(plain(b)&&b.format==='YiVerse-local-1'&&plain(b.state)&&hash(b.state)===b.digest,'存档格式或完整性校验失败')
 const s=validate(b.state)
 return {digest:b.digest,jobs:s.jobs.length,memories:s.memories.length,events:s.events.length,updated:s.updated,projects:s.projects?.length||0,checkins:s.checkins?.length||0,todos:s.todos?.filter(x=>!x.done).length||0,islands:s.atlas?.islands.length??0,
  bookmarks:s.continuity?.bookmarks.length??0,venueLinks:s.continuity?.links.length??0}
}
function interrupt(s){
 for(const row of s.islandUsage)if(row.ended===undefined){row.stopped=true;row.ended=now()}
 for(const j of s.jobs){
  if(!active(j.status))continue
  const v=latest(j);j.status=v.status='blocked';j.updated=v.ended=now()
  v.error='上次执行未正常结束。已停止，请核对后手动再试。'
  record(s,'blocked','委托被中断，未自动重发',j.id,v.actor||'system',j.trial)
 }
}
export function openStore(path){
 const disk=path!==':memory:'
 if(disk)mkdirSync(dirname(path),{recursive:true,mode:0o700})
 const db=new DatabaseSync(path)
 if(disk)chmodSync(path,0o600)
 db.exec('PRAGMA busy_timeout=3000; PRAGMA synchronous=FULL; PRAGMA secure_delete=ON; CREATE TABLE IF NOT EXISTS records (id TEXT PRIMARY KEY, data TEXT NOT NULL);')
 const read=id=>{const row=db.prepare('SELECT data FROM records WHERE id=?').get(id);return row?JSON.parse(row.data):null}
 const persist=(id,v)=>{const json=JSON.stringify(v);must(Buffer.byteLength(json)<48*1024*1024,'存档过大，请先导出并整理历史',413);db.prepare('INSERT OR REPLACE INTO records(id,data) VALUES (?,?)').run(id,json)}
 function atomic(fn){
  db.exec('BEGIN IMMEDIATE')
  try{const result=fn();db.exec('COMMIT');return result}catch(e){db.exec('ROLLBACK');throw e}
 }
 const initial=atomic(()=>{
  const old=read('world')
  const s=old?validate(old):fresh()
  // Migrate only the live store, never a backup being verified by digest.
  s.settings.islandLimit??=40
  s.islandUsage??=[]
  if(s.jobs.some(j=>active(j.status))||s.islandUsage.some(r=>r.ended===undefined)){interrupt(s);s.revision++;s.updated=now()}
  persist('world',s);return s
 })
 let state=initial,islandEpoch=0
 function edit(fn,expected=null){
  const draft=structuredClone(state)
  if(expected!==null)must(draft.revision===expected,'岛上已有新变化，请刷新再操作',409)
  const value=fn(draft)
  draft.revision++;draft.updated=now()
  atomic(()=>{must(read('world').revision===state.revision,'另一实例更新了存档，请重开',409);persist('world',draft)})
  if(draft.settings.paused||!draft.settings.limit||!draft.settings.islandLimit)islandEpoch++
  state=draft
  return value
 }
 function restore(b,expected){
  must(expected===state.revision,'恢复预览已过期',409)
  must(!state.jobs.some(j=>active(j.status)),'请先完成或取消运行中的任务')
  inspectBackup(b)
  const next=structuredClone(b.state)
  restoreAtlas(next,state,must)
  restoreContinuity(next,state,must)
  next.islandUsage=structuredClone(state.islandUsage)
  next.settings.islandLimit=state.settings.islandLimit
  interrupt(next)
  next.revision=state.revision+1;next.updated=now();next.settings.paused=true
  // A restore can never reset the current device's daily allowance.
  next.usage=state.usage
  next.settings.limit=state.settings.limit
  record(next,'restored','恢复存档，委托已暂停')
  atomic(()=>{must(read('world').revision===state.revision,'另一实例已更新',409);persist('rollback',backup(state));persist('world',next)})
  islandEpoch++
  state=next
 }
 return {
  get state(){return state},edit,restore,rollback:()=>read('rollback'),close:()=>db.close(),
  purgeRollback:()=>db.prepare("DELETE FROM records WHERE id='rollback'").run(),
  get hasRollback(){return !!db.prepare("SELECT 1 FROM records WHERE id='rollback'").get()},
  get islandEpoch(){return islandEpoch},
  get islandCalls(){const day=dayKey();return state.islandUsage.filter(r=>r.day===day).length},
  get calls(){return state.usage.filter(a=>a.day===dayKey()).length}
 }
}

// An organization folder groups existing work. It grants no access to a channel,
// a team's other drafts, memories or files. A job's actual actors never change.
export function projectEdit(s,b){
 s.projects??=[]
 const action=member(b.action,['create','edit','archive','reopen','attach','detach','remove'])
 const fresh=action==='create',id=fresh?ticket():string(b.id,90)
 const item=fresh?{id,created:now(),tasks:[],status:'open'}:s.projects.find(p=>p.id===id)
 must(item,'项目已移除，请重新选择',404)
 must(fresh||item.updated===b.updated,'项目已更新，请重新打开再操作',409)
 if(['edit','archive','remove','detach'].includes(action)){
  const inUse=s.jobs.some(j=>j.originFolder===id&&active(j.status)&&(action!=='detach'||j.id===b.job)&&s.memories.some(m=>m.scope==='folder'&&m.folder===id&&j.memoryIds.includes(m.id)))
  must(!inUse,'有委托正在使用项目记忆，请先结束或停止该委托',409)
 }
 if(action==='create'||action==='edit'){
  must(item.status==='open','归档后需先恢复项目')
  if(fresh)must(s.projects.length<200,'项目较多，请先整理项目夹')
  const name=string(b.name,70)
  must(!s.projects.some(p=>p.id!==id&&p.name.trim().toLowerCase()===name.toLowerCase()),'项目重名，请加上不同的说明')
  const members=[...roster,...s.guests.filter(g=>g.status==='active')].map(r=>r.id)
  const lead=member(b.lead,members,'项目负责人')
  const team=unique([lead,...ids(b.team||[])])
  must(team.length<=6,'每个项目最多六个岗位')
  for(const actor of team)member(actor,members,'项目成员')
  Object.assign(item,{name,lead,team,goal:string(b.goal,800),due:deadline(b.due)})
  if(fresh)s.projects.unshift(item)
 }else if(action==='attach'||action==='detach'){
  must(item.status==='open','归档后需先恢复项目')
  const job=s.jobs.find(j=>j.id===b.job&&!j.trial&&!j.pair&&j.type!=='chat')
  must(job,'只可收录正式委托或圆桌')
  if(action==='attach'){
   must(!item.tasks.includes(job.id),'已在当前项目内')
   must(item.tasks.length<1000,'单个项目最多收录 1000 份委托')
   item.tasks.unshift(job.id)
  }else{
   must(item.tasks.includes(job.id),'这份委托已移出项目')
   item.tasks=item.tasks.filter(x=>x!==job.id)
  }
 }else if(action==='archive'){
  must(item.status==='open','已归档')
  must(!s.jobs.some(j=>item.tasks.includes(j.id)&&active(j.status)),'请先完成或停下在途工作')
  item.status='archived'
 }else if(action==='reopen'){
  must(item.status==='archived','项目仍在进行')
  item.status='open'
 }else{
  must(item.status==='archived','只能移除已归档的项目夹')
  s.projects=s.projects.filter(x=>x.id!==id)
 }
 item.updated=Math.max(now(),(item.updated||0)+1)
 if(action==='detach'||action==='remove')pruneContinuity(s,must)
 const label={create:'新建项目夹',edit:'调整项目分工',archive:'归档项目',reopen:'恢复项目',attach:'收录一份委托',detach:'移出一份委托',remove:'移除项目夹'}[action]
 record(s,'project',label,id)
 return {id}
}

// Save a link, never a duplicate of a private note or chat.
export function todoEdit(s,b){
 s.todos??=[]
 const action=member(b.action,['add','done','reopen','remove'])
 let task
 if(action==='add'){
  const issue=suggestions(s).find(x=>x.key===b.key)
  must(issue&&!s.todos.some(t=>t.key===issue.key),'这条建议已变化或已记入待办',409)
  must(s.todos.length<1000,'请先整理已完成的待办')
  task={...issue,id:ticket(),created:now(),updated:now(),done:false}
  s.todos.unshift(task)
 }else{
  task=s.todos.find(t=>t.id===b.id)
  must(task&&task.updated===b.updated,'这条待办已变化，请重新打开',409)
  if(action==='remove')s.todos=s.todos.filter(t=>t.id!==b.id)
  else{
   must(task.done!==(action==='done'),'这项已经更新，请刷新后查看',409)
   task.done=action==='done';task.updated=Math.max(task.updated+1,now())
  }
 }
 const e=record(s,'todo',({add:'记下一条待办',done:'完成一条待办',reopen:'重开一条待办',remove:'移除一条待办'})[action],task.ref)
 if(task.n)e.n=task.n
 return {id:task.id}
}
export function removeLinks(s,id){
 if(s.todos)s.todos=s.todos.filter(t=>t.ref!==id)
 s.ignored=s.ignored.filter(k=>!k.startsWith(id+'_')&&!k.startsWith(id+'-'))
}
