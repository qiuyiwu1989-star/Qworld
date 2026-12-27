import {DatabaseSync} from 'node:sqlite'
import {randomUUID,createHash} from 'node:crypto'
import {chmodSync,mkdirSync} from 'node:fs'
import {dirname} from 'node:path'
import {active,latest,dayKey,roster,skill,unique,statuses} from '../shared/catalog.js'

export const now=()=>Date.now()
export const fail=(msg,status=400)=>{throw Object.assign(new Error(msg),{status})}
export const must=(ok,msg='资料不完整，请检查输入',status=400)=>{if(!ok)fail(msg,status)}
export const plain=v=>v&&typeof v==='object'&&!Array.isArray(v)
export const string=(v,max=100,required=true)=>{
 must(typeof v==='string'&&v.length<=max&&(!required||v.trim()),'请填写有效内容，最多 '+max+' 字')
 return v.trim()
}
export const member=(v,allowed,label='选项')=>{must(allowed.includes(v),label+' 无效');return v}
export const ids=(v,limit=6)=>{
 must(Array.isArray(v)&&v.length<=limit,'最多可选 '+limit+' 项')
 return unique(v.map(id=>string(id,160)))
}
export const ticket=()=>randomUUID()
export const fresh=()=>({
 version:1,revision:0,updated:now(),created:now(),
 settings:{paused:false,limit:8,quiet:false,time:'auto',season:'auto',weather:'clear',motion:true,decor:'mint',plants:0,desk:'今天我想弄清什么？',pins:[],visited:[],stamps:[],team:[],sound:0,music:0},
 jobs:[],events:[],memories:[],guests:[],ignored:[],read:[],usage:[]
})
export function record(s,kind,label,ref='',actor='owner',trial=false){
 const e={id:ticket(),at:now(),kind,label,ref,actor,trial:!!trial}
 s.events.unshift(e)
 return e
}
function checkSettings(a){
 must(plain(a),'缺少设置')
 const choices={time:['auto','day','night'],season:['auto','spring','summer','autumn','winter'],weather:['clear','rain','cloudy','snow'],decor:['mint','sunset','ocean']}
 for(const [k,list] of Object.entries(choices))member(a[k],list,k)
 for(const [k,max] of Object.entries({limit:50,plants:8,sound:100,music:100}))must(Number.isInteger(a[k])&&a[k]>=0&&a[k]<=max,'偏好设置数值超出范围')
 for(const key of ['paused','quiet','motion'])must(typeof a[key]==='boolean')
 string(a.desk,400,false)
 for(const key of ['stamps','visited','team'])for(const id of ids(a[key]))must(roster.some(r=>r.id===id),'名册中没有对应居民')
 ids(a.pins,60)
}
export function patch(s,delta){
 must(plain(delta)&&Object.keys(delta).length>0&&Object.keys(delta).every(k=>Object.hasOwn(s.settings,k)),'设置不存在')
 let next={...s.settings,...delta}
 checkSettings(next)
 s.settings=next
}
const safeStrings=(v,depth=0)=>{
 must(depth<14,'存档嵌套过深')
 if(typeof v==='string')must(v.length<320000,'存档字段过长')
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
export function validate(s){
 must(plain(s)&&s.version===1&&Number.isSafeInteger(s.revision)&&validTime(s.updated)&&validTime(s.created),'存档版本不兼容')
 safeStrings(s);checkSettings(s.settings)
 for(const a of rows(s.guests)){
  must(a.id.startsWith('guest-')&&Array.isArray(a.capabilities)&&a.capabilities.every(t=>typeof t==='string'))
  for(const key of ['name','role','goal','permission','status'])string(a[key],500)
  member(a.status,['trial','active','retired'])
 }
 const members=[...roster,...s.guests].map(x=>x.id)
 for(const j of rows(s.jobs)){
  member(j.type,['chat','task','round'])
  member(j.status,Object.keys(statuses));member(j.provider,['local','codex','claude'])
  must(validTime(j.created)&&validTime(j.updated)&&Array.isArray(j.versions)&&j.versions.length>0&&j.versions.length<=100)
  must(j.type==='chat'||skill(j.skill))
  must(typeof j.trial==='boolean')
  for(const k of ['title','goal','context','prior','due'])string(j[k],24000,false)
  member(j.owner,members);must(ids(j.team).includes(j.owner))
  for(const i of j.team)member(i,members)
  ids(j.sourceIds,8);ids(j.memoryIds,5);ids(j.history,6)
  j.versions.forEach((v,i)=>{
   must(v.n===i+1&&Array.isArray(v.steps)&&Array.isArray(v.sources)&&validTime(v.at))
   member(v.status,Object.keys(statuses))
   for(const k of ['output','feedback','decision','error','check'])must(typeof v[k]==='string')
   for(const a of v.sources)must(plain(a)&&['title','id','excerpt','url','kind'].every(k=>typeof a[k]==='string'))
   for(const a of v.steps)must(plain(a)&&validTime(a.at)&&typeof a.output==='string'&&typeof a.tool==='string'&&typeof a.actor==='string')
  })
  must(latest(j).status===j.status)
 }
 for(const a of rows(s.events))must(validTime(a.at)&&['actor','ref','kind','label'].every(k=>typeof a[k]==='string'))
 for(const a of rows(s.memories)){
  member(a.scope,['resident','personal','project','team'])
  must(validTime(a.created)&&typeof a.withdrawn==='boolean')
  for(const k of ['text','owner','job','source','until'])string(a[k],4000,false)
  ids(a.team)
 }
 must(Array.isArray(s.usage)&&s.usage.every(a=>typeof a.day==='string'&&validTime(a.at)))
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
 return {digest:b.digest,jobs:s.jobs.length,memories:s.memories.length,events:s.events.length,updated:s.updated}
}
function interrupt(s){
 for(const j of s.jobs){
  if(!active(j.status))continue
  const v=latest(j);j.status=v.status='blocked';j.updated=v.ended=now()
  v.error='上次执行未正常结束。已停止，请核对后手动再试。'
  record(s,'blocked','委托被中断，未自动重发',j.id,'system',j.trial)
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
  if(s.jobs.some(j=>active(j.status))){interrupt(s);s.revision++;s.updated=now()}
  persist('world',s);return s
 })
 let state=initial
 function edit(fn,expected=null){
  const draft=structuredClone(state)
  if(expected!==null)must(draft.revision===expected,'岛上已有新变化，请刷新再操作',409)
  const value=fn(draft)
  draft.revision++;draft.updated=now()
  atomic(()=>{must(read('world').revision===state.revision,'另一实例更新了存档，请重开',409);persist('world',draft)})
  state=draft
  return value
 }
 function restore(b,expected){
  must(expected===state.revision,'恢复预览已过期',409)
  must(!state.jobs.some(j=>active(j.status)),'请先完成或取消运行中的任务')
  inspectBackup(b)
  const next=structuredClone(b.state);interrupt(next)
  next.revision=state.revision+1;next.updated=now();next.settings.paused=true
  // A restore can never reset the current device's daily allowance.
  next.usage=state.usage
  next.settings.limit=state.settings.limit
  record(next,'restored','恢复存档，委托已暂停')
  atomic(()=>{must(read('world').revision===state.revision,'另一实例已更新',409);persist('rollback',backup(state));persist('world',next)})
  state=next
 }
 return {
  get state(){return state},edit,restore,rollback:()=>read('rollback'),close:()=>db.close(),
  purgeRollback:()=>db.prepare("DELETE FROM records WHERE id='rollback'").run(),
  get hasRollback(){return !!db.prepare("SELECT 1 FROM records WHERE id='rollback'").get()},
  get calls(){return state.usage.filter(a=>a.day===dayKey()).length}
 }
}
