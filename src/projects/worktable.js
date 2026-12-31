import {el,btn,primary,row,line,note,p,title,wrap,tag,short,link,input,field,time,copy,disclose,say,icon} from '../interface/dom.js'
import {role,providerName,statuses} from '../shared/catalog.js'
import {tables,deskHint} from '../shared/desks.js'
import {savedPages} from '../shared/saved-pages.js'
import {islandLimit} from '../../Qworld/schema.js'
import {resumeProject,bookable,continuityRequest,questionLimit} from '../shared/continuity.js'

const spot=(s,id)=>tables(s).find(t=>t.venueId===id)
const unfinished=(s,id)=>s.projects?.find(p=>p.id===id&&p.status==='open')
const headline=(j,v)=>v.brief?.title||j.title
const visit=(c,id)=>c.open('project',{id})
const guard=(c,msg='场所或稿件已变化')=>c.render(msg,note('上一次看到的内容可能已经变了。可以从手帐里重新选择。'),btn('回到项目书签',()=>c.first('bookmarks')))
const confirmed=(name,fn)=>{const n=primary(name,fn,'book');n.dataset.confirmDesk='';return n}
const go=(c,projectId,venueId)=>c.open('desk',{projectId,venueId},true)
function pageMark(r){
 const m=wrap('pageMark',icon('book'),wrap('grow',el('b',r.project.name),note(r.bookmark?'第 '+r.version.n+' 稿 · '+short(headline(r.job,r.version),48):'还没放书签')))
 if(r.bookmark?.question)m.append(p(r.bookmark.question))
 return m
}
export function station(c,venueId){
 const place=spot(c.state(),venueId)
 if(!place)return null
 if(!place.project)return line('在这里做一个项目','书屋、画室和其他岛屿可以共用一份稿。',()=>c.open('deskLink',{venueId}),'next','book')
 const page=resumeProject(c.state(),place.project.id)
 const n=btn('',()=>c.open('desk',{venueId,projectId:place.project.id}),'deskEntry')
 n.append(pageMark(page),el('span',page.bookmark?'翻开上次那页':'走到项目桌前'),icon('next'))
 return n
}
export function projectStation(c,project){
 const s=c.state(),page=resumeProject(s,project.id),list=tables(s).filter(t=>t.project?.id===project.id)
 const info=page.bookmark?'第 '+page.version.n+' 稿 · '+short(page.bookmark.question||headline(page.job,page.version),60):
  list.length?list.map(t=>t.name).join('、'):'同一份稿，可以在多座岛上接着做。'
 return line(page.bookmark?'翻开上次那页':'项目书签',info,()=>c.open('desk',{projectId:project.id}),'next','book')
}
export function markButton(c,job,v){
 if(!bookable(job,v))return null
 return btn('留在桌上',()=>c.open('deskPick',{id:job.id,n:v.n}),'secondary','book')
}
function bookmarks(c,{term}={}){
 if(term!==undefined){
  const {rows}=savedPages(c.state(),term)
  return c.render('找到 '+rows.length+' 份书签',
   ...rows.map(r=>line(r.by+' · 第 '+r.n+' 稿',r.title+' · '+r.provider+' · '+r.tag,()=>c.open('desk',{projectId:r.id}),'next','book')),
   btn('查看所有书签',()=>c.first('bookmarks')),btn('打开委托簿',()=>c.open('tasks')))
 }
 const s=c.state(),items=(s.projects||[]).map(p=>resumeProject(s,p.id)).sort((a,b)=>(b.bookmark?.updated||0)-(a.bookmark?.updated||0))
 const stored=items.filter(t=>t.bookmark),others=items.filter(t=>!t.bookmark&&t.project.status==='open')
 c.render('上次停在哪儿',
  stored.length?note('打开书签不会发起任务，也不会把你的问题交给模型。'+(c.canTalk()?'也可以说「找回'+short(stored[0].project.name,18).replace(/…$/,'')+'那一稿」。':'')):p('选一份伙伴交回的稿子，点「留在桌上」。下次回到这里，原稿和你的疑问会一起等着你。'),
  ...stored.map(r=>{const b=btn('',()=>c.open('desk',{projectId:r.project.id}),'deskEntry');b.append(pageMark(r),el('span',r.project.status==='open'?'接着看':'已归档'),icon('next'));return b}),
  others.length>0&&title('正在做的项目'),
  ...others.map(r=>line(r.project.name,short(r.project.goal,62),()=>c.open('desk',{projectId:r.project.id}),'next','flag')),
  !others.length&&!stored.length&&startProject(c),
  row(btn('打开委托簿',()=>c.open('tasks')),link('所有项目',()=>c.open('projects'))))
}
function startProject(c){
 return wrap('tinted',p('还没有进行中的项目。先想想，这段时间你最想做成哪件事？'),
  c.canTalk()&&primary('和伙伴立个项',()=>c.dialogue().cue('新建一个项目，目标是准备一节让学生主动提问的课，范德牵头。'),'chat'),
  btn('自己创建项目',()=>c.open('projectEdit',{})))
}
function desk(c,{projectId,venueId}){
 const s=c.state(),r=resumeProject(s,projectId),{project,bookmark:b,job,version:v,latest}=r
 const place=venueId&&spot(s,venueId)
 if(!project||venueId&&place?.project?.id!==projectId)return guard(c)
 const open=project.status==='open',linked=tables(s).filter(t=>t.project?.id===projectId),hint=deskHint(s,project)
 const newer=b&&latest.n!==v.n,staff=b?[...new Set(v.steps.filter(k=>k.output?.trim()).map(k=>role(k.actor,s.guests)?.name).filter(Boolean))]:[]
 const more=btn('找一份稿',()=>c.open('deskDrafts',{projectId,venueId}),'secondary','paper')
 const at=(id,n)=>c.open('detail',{id,n})
 const links=linked.map(t=>line(t.title,t.venueId===venueId?'你在这里 · 更换或解除关联':'从这里过去',()=>{
  if(t.venueId===venueId)return c.open('deskLink',{venueId})
  const fresh=spot(c.state(),t.venueId)
  if(!fresh||fresh.project?.id!==projectId)return c.repaint()
  c.coast.sail(fresh.islandId,fresh.region)
 },'next',t.venueId===venueId?'path':'boat'))
 const proof=hint&&hint.ids.map(id=>s.jobs.find(j=>j.id===id))
 const welcome=place?'在'+place.name+' · '+project.name:project.name
 c.render(welcome,
  !open&&note('项目已归档，仍可看旧稿或调整场所关联。'),
  b?wrap('savedPage',row(tag('留下的第 '+v.n+' 稿'),tag(statuses[v.status]||'原稿')),title(headline(job,v)),
   b.question&&el('blockquote',b.question),
   p(short(v.output,195)),note([staff.join('、'),providerName[job.provider],time(b.updated)].filter(Boolean).join(' · ')),
   row(primary('翻开原稿',()=>at(job.id,b.n),'book'),
    open&&c.canTalk()&&btn('一起聊这一稿',()=>c.bring(job.id,b.n),'secondary','chat')),
   v.sources?.length&&disclose('原稿出处 · '+v.sources.length,...v.sources.map(x=>line(x.title,short(x.excerpt,68),()=>c.open('read',{id:x.id})))),
   newer&&line('另有第 '+latest.n+' 稿',statuses[latest.status]+'，桌上仍保留第 '+v.n+' 稿。',()=>at(job.id,latest.n)),
   open&&row(link('改一下问题',()=>c.open('deskSave',{projectId,venueId,id:job.id,n:v.n,question:b.question})),link('收起书签',()=>c.open('deskChange',{action:'clear',projectId,venueId})))) :
   wrap('savedPage',title('桌上还没有稿子'),p(project.goal),open&&more),
  open&&b&&more,
  line('打开项目夹',project.name,()=>visit(c,projectId),'next','flag'),
  line('谁在做这个项目','看参与者、交接、待验收和未读进展',()=>c.open('activity',{projectId,kind:'people'}),'next','people'),
  links.length>0&&title('这张桌子还在哪里'),
  ...links,
  open&&link('关联岛上的场所',()=>c.open('deskPlaces',{projectId})),
  hint&&wrap('tinted',el('b','一起选个固定的地方？'),p('这个项目已采纳 '+hint.total+' 份委托。你可以挑一处现有场所，也可以看看新'+hint.kind+'的草图。'),
   disclose('查看建议依据',...proof.map(j=>line(short(j.title),statuses[j.status],()=>at(j.id,j.versions.at(-1).n))),
    note('根据已采纳的任务类型推荐。只带通用的造岛描述，项目名、稿件、问题和成员都留在手帐里。')),
   c.canTalk()&&c.state().atlas.islands.length<islandLimit&&btn('试画一间'+hint.kind,()=>c.dialogue().cue(hint.text),'secondary','boat')),
  link('回到所有书签',()=>c.first('bookmarks')))
}
function deskDrafts(c,a){
 const s=c.state(),project=unfinished(s,a.projectId)
 if(!project)return guard(c)
 const files=new Set(project.tasks)
 const list=s.jobs.flatMap(j=>j.versions.filter(v=>bookable(j,v)).reverse().map(v=>({j,v})))
 const links=part=>part.map(({j,v})=>line(short(headline(j,v),58),'第 '+v.n+' 稿 · '+statuses[v.status],()=>c.open('deskSave',{...a,id:j.id,n:v.n})))
 const inside=links(list.filter(t=>files.has(t.j.id))),outside=links(list.filter(t=>!files.has(t.j.id)))
 c.render('留哪一稿',p(project.name),...inside,!inside.length&&note('还没有合适的正式稿件。演练、试岗和未核实的引用不能留在桌上。'),
  outside.length>0&&disclose('从项目外选一稿 · '+outside.length,...outside),
  btn('打开项目夹',()=>visit(c,project.id)))
}
function deskPick(c,a){
 const s=c.state(),{frame,id,n}=a
 if(frame&&(!c.dialogue().has(frame)||frame.kept))return guard(c,'这轮对话已收稿或过期')
 const projects=s.projects.filter(p=>p.status==='open').sort((x,y)=>Number(y.tasks.includes(id))-Number(x.tasks.includes(id)))
 c.render('放在哪张桌上',note('选择一个项目，核对稿件后再留书签。'),
  ...projects.map(p=>line(p.name,id&&p.tasks.includes(id)?'原稿已在这个项目里':short(p.goal,50),()=>c.open('deskSave',{frame,id,n,projectId:p.id}),'next','book')),
  !projects.length&&startProject(c),
  frame&&link('回去接着聊',()=>c.talk()))
}
function deskSave(c,a){
 const s=c.state(),{frame,id,n,projectId,venueId}=a
 const j=id&&s.jobs.find(x=>x.id===id),v=j&&j.versions.find(x=>x.n===n),project=unfinished(s,projectId)
 if(!project||venueId&&spot(s,venueId)?.project?.id!==projectId)return guard(c)
 if(frame?(!frame.canKeep||frame.kept||!c.dialogue().has(frame)):!bookable(j,v))return guard(c,'这份原稿已经变化或过期')
 const prior=resumeProject(s,projectId),attach=!frame&&!project.tasks.includes(id)
 const question=input(a.question,'例如，下次要不要先让大家匿名提问？',t=>{a.question=t},2,questionLimit)
 const req=continuityRequest(s,frame?'keep':'bookmark',{projectId,venueId,jobId:id,n,attach})
 async function save(){
  const data={...req,question:question.value.trim()}
  if(frame){
   if(!c.dialogue().has(frame)||frame.kept)return guard(c,'请重新选择原稿')
   const receipt=await c.post('island-keep',{id:frame.id,continuity:data})
   frame.kept=receipt.id
  }else await c.post('continuity',data)
  if(c.visible())go(c,projectId,venueId)
  say('稿子留在桌上了，验收由你决定。')
 }
 c.render('留下这一页',row(tag(project.name),tag(frame?'本次岛上对话':'第 '+n+' 稿')),
  title(frame?short(frame.message,72):headline(j,v)),copy(short(frame?frame.output:v.output,360)),
  field('下次想接着问什么？可不填',question),
  note(frame?'会把这份临时原稿收进手帐和当前项目，等待你验收。':attach?'这份委托会同时收录到项目中，保留原分工和权限。':'只更新项目书签。'),
  prior.bookmark&&note('会替换「'+headline(prior.job,prior.version)+'」第 '+prior.version.n+' 稿的书签和问题。原稿仍在委托簿里。'),
  note('书签只供你回看，不会发送给模型或记入长期记忆。'),
  row(confirmed(frame?'确认收稿并留书签':attach?'确认收录并留书签':'确认留书签',save),link('再想想',c.pop)))
}
function deskPlaces(c,{projectId}){
 const s=c.state(),project=unfinished(s,projectId)
 if(!project)return guard(c)
 const all=tables(s).filter(x=>x.project?.id!==projectId)
 c.render('选个做事的地方',p(project.name),
  ...all.map(t=>line(t.title,t.project?'目前是「'+t.project.name+'」':'还没有关联',()=>c.open('deskChange',{projectId,venueId:t.venueId,action:'link'}),'next','path')),
  !all.length&&note('没有其他可选的正式场所。老岛需要先确认一次改建，才会获得固定的场所编号。'),
  row(btn('我的群岛',()=>c.open('atlas')),link('展开航海图',()=>c.open('seaChart'))))
}
function deskLink(c,{venueId}){
 const s=c.state(),place=spot(s,venueId)
 if(!place)return guard(c)
 const projects=s.projects.filter(p=>p.status==='open'&&p.id!==place.project?.id)
 c.render(place.name,place.project&&row(tag('当前项目'),el('b',place.project.name)),
  place.project&&btn('解除这里的关联',()=>c.open('deskChange',{action:'unlink',projectId:place.project.id,venueId})),
  projects.length?title('选一个项目放在这里'):!place.project&&startProject(c),
  ...projects.map(p=>line(p.name,short(p.goal,60),()=>c.open('deskChange',{action:'link',projectId:p.id,venueId}),'next','flag')),
  note('好几个地方可以共用一张桌子。换接待人或搬到别处，仍然能翻到原来那一页。'))
}
function deskChange(c,{action,projectId,venueId}){
 const s=c.state(),place=venueId&&spot(s,venueId),r=resumeProject(s,projectId)
 if(!r.project||venueId&&!place||action==='clear'&&!r.bookmark)return guard(c)
 const verb={link:'确认关联',unlink:'确认解除',clear:'收起书签'}[action]
 const next=continuityRequest(s,action,{projectId,venueId})
 async function commit(){
  await c.post('continuity',next)
  if(c.visible())go(c,projectId,action==='unlink'?undefined:venueId)
  say({link:'下次在这里见。',unlink:'这里已不再关联项目。',clear:'已收起书签，原稿还在。'}[action])
 }
 c.render(verb,pageMark(r),
  action==='clear'?p('收起这份书签和你的问题，所有关联地点都会同步更新。原稿仍在手帐里。'):
   p((action==='unlink'?'离开这个场所后仍可从项目夹翻开原稿。将解除':'把这个项目放在')+'「'+place.title+'」'+(action==='unlink'?'的关联。':'。')),
  action==='link'&&place.project&&note('这里原来放着「'+place.project.name+'」，切换后它的书签仍留在项目里。'),
  note('只改变你回到这份工作的入口。不会派工、把稿件交给接待人或修改项目成员。'),
  row(confirmed(verb,commit),link('再想想',c.pop)))
}
export const deskViews={bookmarks,desk,deskPick,deskSave,deskLink,deskPlaces,deskDrafts,deskChange}
