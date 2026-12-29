import {el,btn,primary,line,row,p,title,note,tag,short,time,link,wrap,input,tab,disclose,icon} from './dom.js'
import {roster,role} from '../shared/catalog.js'
import {activityIndex,activitySummary} from '../shared/presence.js'

// /state is replaced, never patched. A new revision gets a new index. The
// read-only projection has no prompt text, manuscript or private reminders.
const cache=new WeakMap()
export function activity(s){
 if(!cache.has(s))cache.set(s,activityIndex(s))
 return cache.get(s)
}
const live=s=>s.status==='running'||s.status==='queued'
const current=r=>live(r)||['ready','changes','blocked'].includes(r.status)
const actor=(s,id)=>role(id,s.guests)?.name||'原岗位'
export function plazaInvite(c,ids,label,projectId){
 if(c.flat()||!c.world()||!ids?.length||ids.length>6)return null
 const targets=[...ids]
 return btn(label,()=>{
  const world=c.world(),s=c.state()
  if(!world||targets.some(id=>!activity(s).members.has(id)))return c.repaint()
  c.invite(targets,projectId)
 },'secondary','people')
}
function face(id){
 const i=roster.findIndex(p=>p.id===id)
 if(i<0)return icon('people')
 const image=el('img','','portrait')
 image.src='/face-'+i+'.png';image.alt=''
 return image
}
export function workLine(c,r){
 const desc=r.tag+' · 第 '+r.n+' 稿 · '+(r.tool||r.provider)
 return line(short(r.title,64),desc,()=>c.open('detail',{id:r.id,n:r.n}),'next',face(r.memberId||r.actor))
}
export function currentLine(c,id){
 const member=activity(c.state()).members.get(id)
 if(!member)return null
 const doing=member.items.find(current)
 const label=doing?'手头的事 · '+doing.tag:'工作与接入'
 const info=doing?short(doing.title,48)+' · '+doing.provider:'看实际交付、执行工具和设备签收'
 return line(label,info,()=>c.open('onDuty',{id}),'next',doing?'paper':'path')
}
function directory(c,idx,a){
 const box=wrap('crewSearch')
 const content=wrap('crewResults')
 let offset=0
 const search=input(a.filter||'','按名字、工作或专长找伙伴',q=>{a.filter=q;offset=0;show()},0,80)
 search.type='search'
 search.setAttribute('aria-label','找伙伴')
 const show=()=>{
  const {results,total,next}=idx.find(a.filter||'',offset)
  const last=offset+results.length
  const result=note(!total?'没找到这位伙伴。试试名字或专长。':total+' 位在岗伙伴'+(total>12?' · 第 '+(offset+1)+' 至 '+last+' 位':''))
  result.setAttribute('role','status')
  const move=n=>{offset=n;show();search.focus({preventScroll:true});search.scrollIntoView({block:'nearest'})}
  content.replaceChildren(result,...results.map(m=>{
   const lead=m.items.find(current)||(a.projectId&&m.items[0])
   return line(m.name+' · '+m.role,lead?lead.tag+' · '+short(lead.title,30):m.home+' · 暂无在办委托',()=>c.open('onDuty',{id:m.id,projectId:a.projectId}),'next',face(m.id))
  }))
  if(offset||next)content.append(row(offset&&btn('上一页',()=>move(offset-12)),next&&btn('下一页',()=>move(next))))
 }
 show();box.append(search,content);return box
}
function activityView(c,a){
 const s=c.state(),idx=a.projectId?activity(s).project(a.projectId):activity(s)
 if(!idx)return c.render('项目已变化',btn('去项目夹',()=>c.first('projects')))
 const modes=[['all','此刻'],['waiting','等我决定'],['news','未读进展'],['people','找伙伴']]
 const kind=a.kind||'all'
 const mode=key=>{a.kind=key;a.count=10;c.repaint()}
 const report=activitySummary(idx,{kind}),items=report.rows.slice(0,a.count||10)
 const group=a.projectId&&s.projects.find(p=>p.id===a.projectId&&p.status==='open')
 c.render(a.projectId?idx.name+' · 分工':'岛上在忙什么',
  a.projectId&&note('只看这个项目的成员和参与过正式委托的在岗伙伴。'),
  group&&group.team.every(id=>idx.members.has(id))&&plazaInvite(c,group.team,'约项目组到广场',group.id),
  row(...modes.map(([key,name])=>tab(name,key===kind,()=>mode(key)))),
  kind==='people'?directory(c,idx,a):wrap('isleReport',p(report.text),
   ...items.map(r=>line(r.by+' · '+r.tag,short(r.title,58)+' · 第 '+r.n+' 稿 · '+r.provider,()=>c.open('onDuty',{id:r.actor,job:r.id,projectId:a.projectId}),'next',face(r.actor))),
   items.length<report.rows.length&&btn('再看十份',()=>{a.count=items.length+10;c.repaint()}),
   !items.length&&line('去看看伙伴','按名字或专长找人，走过去打声招呼。',()=>mode('people'),'next','people'),
   note('这里看正式委托和圆桌。聊天、试岗、演练与同题对照分开记录。')),
  kind==='news'&&line('去收件箱整理来信','这里的浏览不会标记已读。',()=>c.open('news'),'next','mail'),
  a.projectId?line('回到项目桌前',idx.name,()=>c.open('desk',{projectId:a.projectId}),'next','book'):
   line('接着上次那一页','翻一翻你留下的项目书签',()=>c.open('bookmarks'),'next','book'),
  row(link('查实际接入',()=>c.open('channels')),link('查看任务交接',()=>c.open('network'))))
}
const relayLabels={open:'等待领取',claimed:'已签收',delivered:'已交回',blocked:'报告受阻',revoked:'已撤回',expired:'已过期',changed:'原稿已变动'}
async function devices(c,{id}){
 const m=activity(c.state()).members.get(id)
 if(!m)return c.render('岗位已变化',note('只能从在岗伙伴这里查看签收。'))
 c.render(m.name+' · 设备签收',note('正在核对登记和回执。'))
 const info=await c.request('role-evidence?role='+encodeURIComponent(id))
 if(!c.visible())return
 c.render(m.name+' · 设备签收',
  info.active.length?wrap('savedPage',title('已登记 '+info.active.length+' 台'),p(info.active.join('、'))):p('这个岗位还没有已登记的独立设备。'),
  note('记录截至 '+time(info.asOf)+'。回执说明登记设备签过这份内容，操作者、模型和当前在线状态需要另外确认。'),
  info.retired>0&&note('另有 '+info.retired+' 台已解除登记。'),
  info.receipts.length>0&&title('最近的接力单'),
  ...info.receipts.map(r=>line(r.label+' · '+relayLabels[r.state],(r.kind==='test'?'设备试题':'稿件复核')+' · '+time(r.at)+(r.revoked?' · 设备已解除':''),()=>c.open('ticket',{ref:r.ref}))),
  row(primary('为'+m.name+'登记设备',()=>c.open('register',{role:id}),'peoplePlus'),btn('重新核对',c.repaint)),
  line('设备接力','导入回执、查看任务和签收原文',()=>c.open('relay'),'next','paper'))
}
function onDuty(c,a){
 const s=c.state(),idx=a.projectId?activity(s).project(a.projectId):activity(s)
 if(!idx)return c.render('项目已变化',btn('去项目夹',()=>c.first('projects')))
 const m=idx.members.get(a.id)
 if(!m){
  const old=a.job&&idx.work.find(r=>r.id===a.job)
  return c.render('这位伙伴已离岗',old?workLine(c,old):btn('返回岛民',()=>c.first('people')))
 }
 const index=roster.findIndex(r=>r.id===a.id)
 const chosen=a.job?m.items.find(r=>r.id===a.job):m.items[0]
 const rest=m.items.filter(r=>r.id!==chosen?.id)
 const job=chosen&&s.jobs.find(j=>j.id===chosen.id)
 const work=job?.versions.at(-1)
 const delivered=work?.steps.filter(k=>k.output?.trim()&&k.actor===a.id&&!k.tool.startsWith('本机书架 ·'))||[]
 const last=delivered.at(-1)
 const read=()=>c.open('detail',{id:chosen.id,n:chosen.n})
 const trace=job?.team.map(id=>{
  const entry=work.steps.findLast(step=>step.actor===id&&step.output?.trim()&&!step.tool.startsWith('本机书架 ·'))
  const stage=entry?'已交出这一步':chosen.status==='blocked'&&chosen.actor===id?'遇到阻碍':
    chosen.status==='running'?(chosen.actor===id?'正在处理':'候场'):chosen.status==='queued'?'排队中':'无单独回执'
  return line(actor(s,id),stage+(entry?' · '+entry.tool:''),()=>id===a.id||!idx.members.has(id)?read():c.open('onDuty',{id,job:chosen.id,projectId:a.projectId}),'next',face(id))
 })
 const desc=last?'最近交回 · '+last.tool+' · '+time(last.at):
  chosen?'这一步还没有交回记录。':a.projectId?'这个项目里还没有参与过的正式委托。':'目前没有正式委托。'
 const call=chosen&&(chosen.status==='queued'?'计划使用':chosen.status==='running'&&chosen.current?'本次执行':'委托通道')
 c.render(m.name+' · 手边的事',row(face(m.id),wrap('grow',el('b',m.role),note(m.home))),
  a.projectId&&row(tag(idx.name),link('看其他工作',()=>c.open('onDuty',{id:a.id}))),
  chosen?wrap('savedPage',row(tag(chosen.tag),tag('第 '+chosen.n+' 稿')),title(chosen.title),
   note(call+' · '+chosen.provider+(chosen.team>1&&job.provider!=='local'?' · 多岗共用通道':'')),
   p(desc),last&&last.output&&el('blockquote',short(last.output,130)),
   row(primary(work.output?'一起看这一稿':'查看这份委托',read,'paper'),
    index>=0&&c.canTalk()&&btn('当面聊聊',()=>c.talk(m.id),'secondary','chat')),
   trace?.length>1&&disclose('谁接了哪一步',...trace)):
    wrap('savedPage',p(a.job?'原来的委托已变化，请重新选择。':desc),p(role(a.id,s.guests)?.description||m.role)),
  row(index>=0&&!c.flat()&&btn('去找'+m.name,()=>c.visit(index),'secondary','path'),
   index<0&&plazaInvite(c,[m.id],'约到广场'),
   btn('认识这个岗位',()=>c.open('resident',{id:a.id}))),
  line('核对设备签收','看独立设备的登记、签收和交回记录',()=>c.open('evidence',{id:m.id}),'next','circle'),
  note('名签代表岗位。分工、实际执行通道和独立设备各有自己的记录。'),
  rest.length>0&&title('还参与过'),
  ...rest.slice(0,6).map(r=>workLine(c,r)),
  rest.length>6&&link('查看所有委托',()=>c.open('tasks')))
}
export const activityViews={activity:activityView,onDuty,evidence:devices}
