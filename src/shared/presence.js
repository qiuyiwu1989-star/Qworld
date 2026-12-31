// Only real work is allowed to put an object in a resident's hands.
// "test" as a skill is a real assignment. The test flag marks a fixture.
export function isWorkJob(job){
 return !!job&&!job.demo&&!job.trial&&!job.test&&!job.simulated&&!job.pair
}

import {roster,providerName,latest} from './catalog.js'
import {pageQuestion} from './saved-pages.js'

const pending=new Set(['ready','changes','blocked'])
const phaseOrder=['running','blocked','ready','changes','queued','accepted','rejected','cancelled']
const compare=(a,b)=>phaseOrder.indexOf(a.status)-phaseOrder.indexOf(b.status)||b.at-a.at
const normalize=value=>String(value||'').normalize('NFKC').toLowerCase().replace(/[\s，,。？！、!?.「」“”]/gu,'')
const label={ready:'待你验收',queued:'排队中',blocked:'遇到阻碍',changes:'待修改',accepted:'已采纳',rejected:'已驳回',cancelled:'已取消'}
const types=new Set(['task','round'])
export const isAssignment=j=>isWorkJob(j)&&types.has(j.type)
const perPage=12
function directory(members){
 const list=Array.from(members.values())
 let prior='',results=list
 return (q='',offset=0)=>{
  const key=normalize(q)
  if(key!==prior){
   prior=key
   results=key?list.filter(m=>m.key.includes(key)):list
  }
  const total=results.length,end=offset+perPage
  return {results:results.slice(offset,end),total,next:end<total?end:null}
 }
}
function summary(members,work,recent){
 return {members,work,recent,find:directory(members),waiting:work.filter(r=>pending.has(r.status)),
  live:work.filter(r=>r.status==='running'||r.status==='queued')}
}
export function activityIndex(s){
 const members=new Map(),byName=new Map(),work=[],recent=[],jobs=new Map(),events=new Set(),seen=new Set(s.read)
 const projects=new Map((s.projects||[]).map(p=>[p.id,p])),crews=new Map()
 for(const r of [...roster,...(s.guests||[]).filter(r=>r.status==='active')]){
  const name=normalize(r.name)
  const m={id:r.id,name:r.name,role:r.role,home:r.home||'广场',key:normalize([r.name,r.role,r.home,...(r.capabilities||[])].join(' ')),items:[]}
  members.set(r.id,m)
  if(!byName.has(name))byName.set(name,m)
  else byName.set(name,null) // Never select the first of two names normalising to the same text.
 }
 for(const j of s.jobs||[]){
  if(!isAssignment(j)||!phaseOrder.includes(j.status))continue
  const v=latest(j)
  if(!v)continue
  const actor=['running','blocked'].includes(j.status)?(v.actor||j.owner):j.owner
  const row={id:j.id,n:v.n,status:j.status,title:j.title,owner:j.owner,actor,at:j.updated,provider:providerName[j.provider]||'未记录通道',
   by:members.get(actor)?.name||'原岗位',team:j.team.length,tag:label[j.status]||'正在处理',
   done:[...new Set(v.steps.filter(step=>step.output?.trim()&&j.team.includes(step.actor)&&!step.tool?.startsWith('本机书架 ·')).map(step=>step.actor))]}
  jobs.set(j.id,row)
  crews.set(j.id,[])
  work.push(row)
  for(const id of j.team){
   const member=members.get(id)
   if(!member)continue
   const step=v.steps.findLast(step=>step.actor===id&&step.output?.trim()&&!step.tool?.startsWith('本机书架 ·'))
   const current=id===actor
   const tag=j.status==='running'?(current?'正在处理':step?'已交接':'候场'):
     j.status==='queued'||current?row.tag:step?'已交出这一步':'参与分工'
   const entry={...row,memberId:id,memberName:member.name,tag,current,tool:step?.tool||'',returnedAt:step?.at||0}
   member.items.push(entry)
   crews.get(j.id).push(entry)
  }
 }
 work.sort(compare)
 for(const m of members.values())if(m.items.length>1)m.items.sort(compare)
 for(const e of s.events||[]){
  if(!isWorkJob(e)||!['started','ready','blocked','changes','step'].includes(e.kind)||seen.has(e.id)||events.has(e.ref))continue
  const j=jobs.get(e.ref)
  if(!j||e.n&&j.n!==e.n||['cancelled','accepted','rejected'].includes(j.status))continue
  events.add(j.id);recent.push(j)
 }
 // Resolve a project from its own assignments, never by matching a title or
 // scanning the whole registry again. Include its designated team at rest.
 function project(id){
  const p=projects.get(id)
  if(!p)return null
  const group=new Map(),rows=[]
  function include(memberId){
   if(!group.has(memberId)&&members.has(memberId))group.set(memberId,{...members.get(memberId),items:[]})
   return group.get(memberId)
  }
  for(const memberId of p.team||[])include(memberId)
  for(const jobId of new Set(p.tasks)){
   const row=jobs.get(jobId)
   if(!row)continue
   rows.push(row)
   for(const entry of crews.get(jobId))include(entry.memberId)?.items.push(entry)
  }
  for(const m of group.values())m.items.sort(compare)
  rows.sort(compare)
  return {name:p.name,...summary(group,rows,rows.filter(r=>events.has(r.id)))}
 }
 return {...summary(members,work,recent),byName,project}
}

// Match only a complete, read-only request. No arbitrary fragment of a
// creative brief can trigger a write, open a job or choose a recipient.
export function islandQuestion(input,index,near=''){
 const message=normalize(input).replace(/^(?:(?:请问|请|帮我|带我|我想|给我|麻烦|能不能|可以|看看|看一下|查一下|告诉我|问问|查查|一下|那|说说|现在|今天|岛上|最近))+/u,'').replace(/(?:吗|呀|呢|啊|吧|啦)+$/u,'')
 if(!message)return null
 const lookup=message.match(/^(?:找一下|找找|去找|找|去见|见见|拜访)(.{1,30})$/u)||message.match(/^(.{1,30}?)(?:现在)?在哪里$/u)
 if(lookup){
  const match=index.byName.get(lookup[1])
  if(match&&!roster.some(r=>r.id===match.id))return {kind:'member',id:match.id}
 }
 if(/^(?:打开|去|看看|看|展开)?(?:整个|所有|我的)?(?:群岛航海图|航海图|群岛地图|航线图|各岛航线)$/.test(message))return {kind:'chart'}
 if(/^(?:(?:回到|打开|查看|接着|接上|继续|翻到|翻开|去看|找回|看)?(?:上次|昨天|之前|刚才|项目|我的)?(?:的)?(?:项目书签|书签|那一页|那页|留的稿子|留的稿|那份稿子)|接着备(?:上次)?那节课|上次(?:我们)?(?:聊|做|写)到哪(?:里|儿)?了?)$/.test(message))return {kind:'bookmarks'}
 if(/^(?:谁|哪位伙伴|有哪些伙伴)(?:还)?(?:正)?在等我(?:决定|拍板|验收|处理|回复)?$|^(?:有什么|哪些事|有什么事|还有什么事|有没有人)(?:情)?(?:在)?等我(?:验收|决定|处理|拍板)?$|^手帐里有什么事情等我拍板$/.test(message))return {kind:'waiting'}
 if(/^(?:离开后|我离开后|我不在时|我不在的时候|我走后|回来后)?(?:有什么新(?:进展|消息|变化)|发生了什么|谁交稿了|谁有新进展)$/.test(message))return {kind:'news'}
 if(/^(?:谁(?:正)?在(?:工作|忙|忙什么|干活|做事)|工作进展|大家的进度|现在的工作|伙伴们的进度|岛上有什么任务|伙伴们在干嘛)$/.test(message))return {kind:'all'}
 const m=message.match(/^(.{1,30}?)(?:你)?(?:这会儿|现在|今天|最近|目前|手头|刚刚)?(?:都)?(?:正在|在|有)?(?:忙什么|忙啥|干什么|做什么|干嘛|干啥|做啥|忙些啥|忙些什么|做些什么|手头有什么任务|手上有什么活|进展如何|的工作进度|忙不忙|做什么工作|做得怎么样了)$/u)
 if(!m)return pageQuestion(message)
 const who=m[1]
 if(['大家','大家伙','岛民','伙伴们','岛上的伙伴','的伙伴','你们','所有人','每个人','我的伙伴们','所有agent','各位'].includes(who))return {kind:'all'}
 const member=who==='你'?index.members.get(near):index.byName.get(who)
 return member?{kind:'member',id:member.id}:null
}

export function activitySummary(index,query,speakerId=''){
 const who=query.kind==='member'?index.members.get(query.id):null
 const first=who?.items[0],live=index.live.filter(x=>x.status==='running')
 const list=query.kind==='news'?index.recent:query.kind==='waiting'?index.waiting:who?who.items:
  [...index.live,...index.waiting]
 const of=r=>'「'+r.title+'」'
 let text
 if(query.kind==='member'){
  const self=who&&who.id===speakerId
  const name=self?'我':who?.name
  if(!who)text='这位伙伴已不在当前名册里。'
  else if(!first)text=name+'手头没有正式委托。'
  else if(first.status==='running')text=first.current?
    name+'正在处理'+of(first)+'。':
    of(first)+'现在由 '+first.by+' 处理，'+name+(first.tool?'已经交出这一步。':'还在等候。')
  else if(first.status==='ready'&&first.current)text=name+'把'+of(first)+'交回来了，等你验收。'
  else if(first.status==='blocked'&&first.current)text=name+'在处理'+of(first)+'时遇到了阻碍，需要你看看。'
  else if(['accepted','rejected','cancelled'].includes(first.status))text=name+'暂时没有在办委托。上一份'+of(first)+(label[first.status]||first.tag)+'。'
  else text=name+'参与的'+of(first)+(label[first.status]||first.tag)+'。'
 }else if(query.kind==='waiting'){
  const count=status=>index.waiting.filter(r=>r.status===status).length
  text=list.length?count('ready')+' 份待验收，'+count('blocked')+' 份遇到阻碍，'+count('changes')+' 份待修改。':'还没有需要你处理的正式委托。'
 }else if(query.kind==='news')text=list.length?'还有 '+list.length+' 份委托的进展没看。':'眼下没有未读的工作进展。'
 else{
  text=live.length?live.slice(0,2).map(r=>r.by+' 正在处理'+of(r)).join('。')+'。':'现在没有正在执行的正式委托。'
  const queued=index.live.length-live.length
  if(queued)text+='另有 '+queued+' 份排队。'
  if(index.waiting.length)text+='有 '+index.waiting.length+' 份等你处理。'
 }
 return {text,rows:query.kind==='member'&&!who?[]:list}
}
