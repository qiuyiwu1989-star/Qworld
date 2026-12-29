import {el,wrap,tag,btn,primary,link,row,note,p,title,line,disclose,empty,short,time,copy,tab,field,input,select,say,dot} from '../interface/dom.js'
import {roster,role,names,latest,statuses,providerName,active,dayKey,palette,skills} from '../shared/catalog.js'
import {teamPicker} from '../interface/people.js'
import {dateField} from '../interface/work.js'
import {handoffs,transferTotals} from './links.js'
import {projectStation} from './worktable.js'
export {handoffs} from './links.js'
const projects=s=>s.projects||[]
const projectBy=(s,id)=>projects(s).find(p=>p.id===id)
const name=(s,id)=>role(id,s.guests)?.name||'已离岛'
const list=(s,item)=>item.tasks.map(id=>s.jobs.find(j=>j.id===id)).filter(Boolean)
const activeMember=(s,id)=>roster.some(r=>r.id===id)||s.guests.some(g=>g.id===id&&g.status==='active')
const formal=jobs=>jobs.filter(j=>!j.demo&&!j.test&&!j.simulated&&!j.trial)
const accepted=jobs=>formal(jobs).filter(j=>j.status==='accepted').length
const links=(ids,owner)=>ids.filter(id=>id!==owner).map(id=>[owner,id,1])
const toJob=(c,j,n)=>line(short(n?j.versions[n-1].brief.title:j.title,60),(j.demo?'演练 · ':'')+statuses[n?j.versions[n-1].status:j.status]+' · '+(n?'第 '+n+' 稿 · ':'')+name(c.state(),j.owner)+' · '+providerName[j.provider],()=>c.open('detail',{id:j.id,n}),'next','paper')
function drawArrow(svg,start,end,n,open,label){
 const [x,y]=start,[tx,ty]=end,dx=tx-x,dy=ty-y,len=Math.hypot(dx,dy)
 // Bending towards the left of each directed edge keeps A→B and B→A apart.
 const bend=Math.min(42,len*.2),cx=(x+tx)/2-dy*bend/len,cy=(y+ty)/2+dx*bend/len
 const d='M'+x+' '+y+' Q'+cx+' '+cy+' '+tx+' '+ty
 const add=(tag,attrs)=>{
  const node=document.createElementNS(svg.namespaceURI,tag)
  for(const [k,v] of Object.entries(attrs))node.setAttribute(k,v)
  svg.append(node);return node
 }
 const color='#156b57'
 add('path',{d,fill:'none',stroke:color,'stroke-width':Math.min(5,1.6+Math.sqrt(n))})
 // Draw the arrowhead in front of, rather than behind, the destination badge.
 const u=Math.min(.75,1-45/len),v=1-u
 const px=x*v*v+2*cx*u*v+tx*u*u,py=y*v*v+2*cy*u*v+ty*u*u
 const angle=Math.atan2(v*(cy-y)+u*(ty-cy),v*(cx-x)+u*(tx-cx))*180/Math.PI
 add('path',{d:'M0 0L-15 -8L-12 0L-15 8Z',fill:color,transform:'translate('+px+' '+py+') rotate('+angle+')'})
 const hit=add('path',{d,fill:'none',stroke:'transparent','stroke-width':28,'pointer-events':'stroke',role:'button',tabindex:0,'aria-label':label})
 hit.style.cursor='pointer';hit.onclick=open
 hit.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();open()}}
}
function rosterChart(s,team,edges,selected,choose,caption,directed=false){
 const layout=wrap('rosterChart')
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
 const compact=directed&&team.length===2,height=compact?140:314
 if(compact)layout.style.aspectRatio='340/140'
 svg.setAttribute('viewBox','0 0 340 '+height)
 if(!directed)svg.setAttribute('aria-hidden','true')
 layout.append(svg)
 if(caption)layout.append(el('span',caption,'chartCaption'))
 const pos=i=>compact?[54+i*232,70]:[170+124*Math.sin(i*2*Math.PI/team.length),157-116*Math.cos(i*2*Math.PI/team.length)]
 for(const [x,y,n,open] of edges){
  const first=team.indexOf(x),second=team.indexOf(y)
  if(first<0||second<0)continue
  if(directed){
   drawArrow(svg,pos(first),pos(second),n,open,'查看 '+name(s,x)+' 交给 '+name(s,y)+' 的 '+n+' 单')
   continue
  }
  const [x1,y1]=pos(first),[x2,y2]=pos(second)
  const path=document.createElementNS(svg.namespaceURI,'line')
  for(const [key,v] of Object.entries({x1,y1,x2,y2,stroke:selected&&![x,y].includes(selected)?'#d1dace':'#649d89','stroke-width':Math.min(8,1.7*Math.sqrt(n)),'stroke-linecap':'round'}))path.setAttribute(key,v)
  svg.append(path)
 }
 team.forEach((id,i)=>{
  const [x,y]=pos(i),j=roster.findIndex(r=>r.id===id)
  const icon=el('img');icon.alt=''
  if(j>=0)icon.src='/face-'+j+'.png'
  const text=name(s,id),n=btn('',()=>choose(id),'chartPerson')
  const state=role(id,s.guests)?.status==='retired'?'已停用':'文字岗'
  n.append(j>=0?icon:el('b',state),el('span',short(text,6)))
  n.setAttribute('aria-label','查看 '+text+' 的关系');n.title=j<0?text+' · '+state:text
  n.setAttribute('aria-pressed',String(selected===id))
  n.style.left=(x/340*100)+'%';n.style.top=(y/height*100)+'%'
  layout.append(n)
 })
 return layout
}
export function collaborations(s){
 const pairs=new Map()
 // The chart is undirected. Keep the two endpoints in roster order even when
 // the lead changes between drafts. The underlying record retains that lead.
 const order=new Map([...roster,...(s.guests||[])].map((member,i)=>[member.id,i]))
 const byMember=(x,y)=>(order.get(x)??order.size)-(order.get(y)??order.size)||x.localeCompare(y)
 for(const j of s.jobs){
  if(j.trial||j.test||j.simulated||j.demo||j.type==='chat')continue
  for(const v of j.versions){
   const done=v.steps.filter(x=>x.output?.trim())
   if(!done.some(x=>x.actor===j.owner))continue
   for(const step of done){
    if(step.actor===j.owner)continue
    const [from,to]=[j.owner,step.actor].sort(byMember)
    const key=from+'/'+to
    if(!pairs.has(key))pairs.set(key,{from,to,records:[]})
    const pair=pairs.get(key)
    if(pair.records.some(x=>x.job.id===j.id&&x.n===v.n))continue
    pair.records.push({job:j,n:v.n,mode:j.provider==='local'?'基于主稿复查':'同一通道分岗回答',at:step.at})
   }
  }
 }
 return [...pairs.values()].sort((a,b)=>b.records.length-a.records.length)
}
function transferEntry(c,{source,version,job,at}){
 const current=latest(job)
 const newer=latest(source).n>version.n
 const open=(j,v,label)=>line(label+' · 第 '+v.n+' 稿',short(v.brief.title,68)+' · '+statuses[v.status],
  ()=>c.open('detail',{id:j.id,n:v.n}),'next','paper')
 return wrap('break',
  row(tag(statuses[job.status],job.status==='blocked'?'warn':''),note(time(at)+' 发起')),
  open(source,version,'原稿'),
  newer&&note('原单已有新稿。这里保留交接时选中的版本。'),
  open(job,current,'接续单'),
  note(providerName[source.provider]+' → '+providerName[job.provider]+(source.provider===job.provider?' · 共用通道':'')))
}
function transferPanel(c,a,pair){
 const s=c.state(),{from,to,records}=pair,key=from+'/'+to
 const block=disclose(name(s,from)+' → '+name(s,to)+' · '+records.length+' 单')
 const summary=block.firstElementChild
 summary.style.minHeight='44px'
 // Build the detail buttons on demand. The disclosure is also the keyboard
 // and narrow-screen alternative to selecting an arrow in the chart.
 function fill(){
  if(block.childElementCount===1)for(const rec of records)block.append(transferEntry(c,rec))
 }
 a.expanded??={}
 if(a.expanded[key]){fill();block.open=true}
 block.ontoggle=()=>{
  a.expanded[key]=block.open
  if(block.open)fill()
 }
 const reveal=()=>{
  fill();block.open=true;a.expanded[key]=true
  summary.focus({preventScroll:true});summary.scrollIntoView({block:'start'})
 }
 return {block,reveal}
}
function network(c,a){
 const s=c.state(),same=collaborations(s),transfers=handoffs(s)
 a.mode??=same.length||!transfers.length?'same':'handoffs'
 const directed=a.mode==='handoffs'
 const change=mode=>{a.mode=mode;c.repaint()}
 const inspect=id=>{a.selected=a.selected===id?'':id;c.repaint()}
 const chosen=a.selected||'',member=role(chosen,s.guests)
 const pairs=directed?transfers:same
 const current=pairs.filter(x=>!chosen||x.from===chosen||x.to===chosen)
 const counts=transferTotals(current)
 const members=[...roster,...s.guests.filter(g=>g.status!=='trial')]
 const endpoints=new Set(current.flatMap(p=>[p.from,p.to]))
 const occupants=!directed&&!current.some(p=>[p.from,p.to].some(id=>!roster.some(r=>r.id===id)))?
  roster.map(r=>r.id):members.filter(m=>endpoints.has(m.id)).map(m=>m.id)
 const crowded=occupants.length>6||directed&&current.length>9
 const showChart=!a.list&&!crowded&&occupants.length>1
 const panels=directed?current.map(pair=>transferPanel(c,a,pair)):[]
 const edges=(directed?current:pairs).map(({from,to,records},i)=>[from,to,records.length,panels[i]?.reveal])
 const selectedJobs=member&&s.jobs.filter(j=>j.type!=='chat'&&!j.trial&&!j.test&&!j.simulated&&!j.demo&&j.versions.some(v=>v.steps.some(t=>t.actor===chosen&&t.output?.trim())))
 const picker=select([['','全部岗位'],...members.map(r=>[r.id,r.name+' · '+r.role+(r.status==='retired'?'（已停用）':r.status==='active'?'（文字岗）':'')])],chosen,inspect)
 picker.style.minWidth='0';picker.style.maxWidth='100%'
 c.render('我的组织网络',
 row(tab('同稿协作',!directed,()=>change('same')),tab('跨单交接',directed,()=>change('handoffs')),
  !crowded&&occupants.length>1&&tab('仅看列表',!!a.list,()=>{a.list=!a.list;c.repaint()})),
 directed?note('箭头从选中的供稿人指向接续单主责。按起草时的选择追溯，文字可能经过修改。自己续写在原单中查看。'):
  note('连线表示主责和搭档在同一稿都有产出。线越粗，共同交稿越多。'),
 field('按岗位筛选',picker),
 member&&wrap('tinted',el('b',member.name+' · '+member.role),member.status==='retired'&&tag('岗位已停用','warn'),p(member.description||member.goal),
  note('正式参与 '+selectedJobs.length+' 项 · 当前采纳 '+selectedJobs.filter(j=>j.status==='accepted'&&latest(j).steps.some(x=>x.actor===member.id&&x.output?.trim())).length+' 项'),
  row(member.status!=='retired'&&link('看分工',()=>c.open('resident',{id:chosen})),link('取消聚焦',()=>inspect(chosen)))),
 directed&&current.length&&row(tag(counts.total+' 份接续单'),tag('已采纳 '+counts.accepted+' 份'),note('多人供稿只计一单')),
 crowded&&note('关系较多，已按岗位列出。选择一位成员可以缩小范围。'),
 showChart&&rosterChart(s,occupants,edges,chosen,inspect,directed?'':'风铃岛',directed),
 showChart&&directed&&note('点箭头查看原稿和接续单，点成员筛选。'),
 title(directed?'谁交给了谁':'共同完成过什么'),
 !current.length&&(directed?
  empty(chosen?'这位成员还没有跨岗交接':'还没有跨岗交接','打开有产出的正式委托，点「交给下一岗」，选一份产物交给不同成员。确认提交后，这里会留下记录。',btn('看委托',()=>c.open('tasks'))):
  note(chosen?'这个岗位还没有和其他人交回过同一稿。':'尚无同稿协作。可以请范德找资料、Kimi 核对。两位交回同一稿后，这里会连起第一条线。')),
 ...(directed?panels.map(p=>p.block):current.map(({from,to,records})=>disclose(name(s,from)+' 与 '+name(s,to)+' · '+records.length+' 稿',...records.map(({job,n,mode,at})=>wrap('break',note('主责　'+name(s,job.owner)+' · '+mode+' · '+time(at)),toJob(c,job,n)))))),
 row(primary('打开项目夹',()=>c.open('projects')),btn('做一份委托',()=>c.open('compose'))),
 row(btn('项目分工',()=>c.open('projects'),'chip'),btn('历史交接',()=>c.open('archiveGraph'),'chip'),btn('能力证据',()=>c.open('progress',{mode:'roles'}),'chip')),
 note('只统计本机正式委托与圆桌。演练、试岗、聊天和旧交接档案单独保留。'))
}
function projectList(c,a){
 const s=c.state(),items=projects(s),job=s.jobs.find(j=>j.id===a.job)
 c.render(job?'整理到项目':'我的项目夹',note(job?'只建立关联，原委托的经手人和材料不变。':'每个项目选一位总负责人，具体委托可以更换主责。分工不授予资料访问权。'),
 row(primary('新建项目',()=>c.open('projectEdit',{job:a.job}),'pen'),btn('看协作网络',()=>c.open('network'))),
 ...items.map(item=>{
  const jobs=list(s,item),has=job&&item.tasks.includes(job.id)
  const info=(item.status==='open'?'进行中':'已归档')+' · '+name(s,item.lead)+' · 采纳 '+accepted(jobs)+' / '+formal(jobs).length
  const toggle=async()=>{await update(c,item,has?'detach':'attach',{job:job.id});c.repaint();say(has?'已移出项目，保留原委托':'已放进项目夹')}
  return wrap('placeRow',line(item.name,info,()=>c.open('project',{id:item.id}),'next','flag'),job&&item.status==='open'&&btn(has?'移出':'收录',toggle,'chip'))
 }),
 !items.length&&empty('从一个目标开始','例如，开发一堂能让学生自己提出问题的体验课。先想好怎样验证，再把资料、讨论、试做和成果放在一起。'))
}
async function update(c,item,action,delta={}){
 return c.post('project',{action,id:item.id,updated:item.updated,...delta})
}
function projectEdit(c,a){
 const s=c.state(),current=projectBy(s,a.id)
 const candidates=[...roster,...s.guests.filter(g=>g.status==='active')]
 a.lead??='fande';a.team??=[a.lead]
 a.team=a.team.filter(id=>activeMember(s,id))
 if(!activeMember(s,a.lead))a.lead=a.team[0]||'fande'
 if(!a.team.includes(a.lead))a.team.unshift(a.lead)
 const save=async()=>{
  const out=await c.post('project',{action:a.id?'edit':'create',id:a.id,updated:a.updated,name:a.name,goal:a.goal,lead:a.lead,team:a.team,due:a.due})
  if(!a.id&&a.job)await update(c,projectBy(c.state(),out.id),'attach',{job:a.job})
  c.open('project',{id:out.id},true)
 }
 c.render(a.id?'调整项目':'新建项目',
 field('名称',input(a.name,'例如，主动提问体验课',v=>a.name=v,0,70)),
 field('希望看见什么结果？',input(a.goal,'写清目标和判断结果的证据',v=>a.goal=v,4,800)),
 field('项目负责人',select(candidates.map(r=>[r.id,r.name+' · '+r.role]),a.lead,id=>{
  const rest=a.team.filter(x=>x!==a.lead&&x!==id);a.lead=id;a.team=[id,...rest];c.repaint()
 })),
 title('项目成员'),teamPicker(s,a.team,ids=>{
  if(!ids.includes(a.lead))return say('请先在上方选择其他负责人。')
  a.team=ids;c.repaint()
 },true),
 field('复查日期 · 可选',dateField(a.due,v=>a.due=v),'只在岛上显示，不会定时派单。'),
 note('保存分工只保留本地计划，不调用模型或共享资料。'),
 primary(a.id?'保存分工':'建立项目',save,'flag'))
}
function project(c,a){
 const s=c.state(),item=projectBy(s,a.id)
 if(!item)return c.render('项目已移除',btn('打开项目夹',()=>c.first('projects')))
 const jobs=list(s,item),open=item.status==='open'
 const selected=role(a.selected||item.lead,s.guests)
 const normal=item.team.every(id=>activeMember(s,id))
 const start=kind=>{
  const k=skills.find(x=>x.lead===item.lead&&x.id!=='round'&&x.id!=='write')
  const canLocal=k&&!item.team.some(id=>!roster.some(r=>r.id===id))
  c.open(kind,{projectId:item.id,projectUpdated:item.updated,owner:item.lead,team:[...item.team],skill:kind==='meet'?'round':canLocal?k.id:'write',due:item.due||''})
 }
 const flip=async action=>{await update(c,item,action);c.repaint()}
 const scoped=s.memories.filter(m=>m.scope==='folder'&&m.folder===item.id)
 const pending=formal(jobs).filter(j=>!['accepted','rejected','cancelled'].includes(j.status))
 const due=item.due&&item.due<dayKey()&&open
 c.render(item.name,row(tag(open?'进行中':'已归档'),tag('已采纳 '+accepted(jobs)+' / '+formal(jobs).length),item.due&&tag((due?'已过期 ':'复查 ')+item.due,due?'warn':'')),
 p(item.goal),note('项目负责人　'+name(s,item.lead)+' · 待处理 '+pending.length+' 项'),
 projectStation(c,item),
 item.team.length>1&&rosterChart(s,item.team,links(item.team,item.lead),selected?.id,id=>{a.selected=id;c.repaint()},'分工'),
 selected&&wrap('tinted',el('b',selected.name+' · '+selected.role),note(selected.deliverable||selected.goal),link('查看岗位',()=>c.open('resident',{id:selected.id}))),
 note('连线表示项目分工。成员能看到的材料仍由每一份委托单独指定。'),
 !normal&&open&&note('有岗位已停用，调整分工后可以继续派单。'),
 open&&normal&&row(primary('项目委托',()=>start('compose'),'pen'),item.team.length>1&&btn('开项目圆桌',()=>start('meet'))),
 open&&row(btn('收录现有委托',()=>c.open('projectFiles',{id:item.id})),link('调整分工',()=>c.open('projectEdit',structuredClone(item)))),
 disclose('项目记忆 · '+scoped.length,note('只在这个项目内新发起的委托和圆桌中可选。人员变动会暂停旧范围的使用。'),
  open&&normal&&btn('记一条项目经验',()=>c.open('memoryForm',{scope:'folder',folder:item.id,folderUpdated:item.updated,source:'本机项目 · '+item.name})),
  ...scoped.map(m=>line(short(m.text,50),m.withdrawn?'已停用':m.until&&m.until<dayKey()?'已过期':open&&item.team.length===m.team.length&&item.team.every(id=>m.team.includes(id))?'限当前分工':'原分工已暂停',()=>c.open('memoryForm',structuredClone(m))))),
 title('委托和成果'),jobs.some(j=>j.demo)&&note('下方包括演练，演练不计入正式采纳。'),
 ...jobs.map(j=>toJob(c,j)),!jobs.length&&note('还没有收录任务。把一个项目中的研究、讨论、复核和成品放在这里。'),
 row(open?link('归档项目',()=>flip('archive')):btn('恢复项目',()=>flip('reopen')),
 !open&&link('移除项目夹',async()=>{
  if(confirm('只移除项目夹。相关任务、记忆和裁决将保留，确定移除吗？')){await update(c,item,'remove');c.first('projects')}
 }),link('所有项目',()=>c.first('projects'))))
}
function projectFiles(c,{id}){
 const s=c.state(),item=projectBy(s,id)
 if(!item||item.status!=='open')return c.render('项目已归档或移除')
 const jobs=s.jobs.filter(j=>!j.pair&&j.type!=='chat'&&!j.trial)
 c.render('整理委托',note('收录已有委托不会改变原来的负责人、材料或权限。'),
 ...jobs.map(j=>{
  const has=item.tasks.includes(j.id)
  return wrap('placeRow',toJob(c,j),btn(has?'移出':'收录',async()=>{await update(c,item,has?'detach':'attach',{job:j.id});c.repaint()},'chip'))
 }),
 !jobs.length&&note('还没有可收录的委托。'))
}
export const projectViews={projects:projectList,projectEdit,project,projectFiles,network}
