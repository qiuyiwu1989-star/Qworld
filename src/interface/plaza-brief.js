import {parsePlazaBrief} from '../shared/plaza-brief.js'
import {role,roster,names} from '../shared/catalog.js'
import {dictate} from './dictate.js'
import {el,wrap,btn,primary,input,note,say,link,icon,row,tag,disclose,copy} from './dom.js'

function portrait(r){
 const index=roster.findIndex(x=>x.id===r.id)
 if(index<0)return icon('book')
 const img=el('img')
 img.alt='';img.src='/face-'+index+'.png'
 return img
}

// Keep a meeting private to this page. A project and an unsent draft never
// become part of the world geometry, the saved crew or another gathering.
export function present(c,meeting){
 const world=c.world()
 const ids=world?.party.map(i=>Number.isInteger(i)?roster[i]?.id:i)||[]
 return !!(meeting&&world?.visiting&&!c.flat()&&!c.room()&&ids.length===meeting.team.length&&
  ids.every((id,i)=>id===meeting.team[i]&&(!id?.startsWith('guest-')||role(id,c.state().guests)?.status==='active')))
}
export function plazaBrief(c,a){
 const s=c.state()
 if(!present(c,a))return c.render('会面已结束',note('没有发出委托。请重新约齐伙伴。'))
 const project=a.projectId&&s.projects.find(p=>p.id===a.projectId&&p.status==='open')
 if(a.projectId&&(!project||project.team.length!==a.team.length||!project.team.every(id=>a.team.includes(id)))){
  return c.render('项目组有变化',note('请从项目桌重新约大家见面。'))
 }
 const team=a.team.map(id=>role(id,s.guests))
 const sample=team.length>1?team[0].name+'写开场，'+team[1].name+'提一个反例。':'根据这段材料，写一句课堂开场。'
 const title=team.length>1?'当面交代':'交给'+team[0].name
 const problem=el('p','','plazaIssue')
 problem.hidden=true
 problem.setAttribute('role','alert')
 const edit=v=>{a.draft=v;problem.hidden=true}
 const memo=input(a.draft,'说说要一起做什么。比如，'+sample,edit,3,720)
 memo.setAttribute('aria-label','给在场伙伴的口信')
 const faces=wrap('plazaFaces')
 for(const [order,r] of team.entries()){
  const name=btn(r.name,()=>{
   const start=memo.value.trimEnd()
   const line=(start?start+'\n':'')+'@'+r.name+'：'
   if(line.length>memo.maxLength)return say('这次口信有点长，请先缩短。',true)
   memo.value=line;edit(line);memo.focus();memo.setSelectionRange(line.length,line.length)
  },'plazaName')
  name.prepend(portrait(r))
  if(team.length>1)name.prepend(el('small',String(order+1)))
  name.title=r.role+' · 点一下写分工'
  name.setAttribute('aria-label','点名'+r.name)
  faces.append(name)
 }
 const mic=dictate(c,memo)
 const local=s.providers.some(p=>p.name==='qwen'&&p.ready)
 const check=async()=>{
  if(mic.hasAttribute('aria-busy'))return say('先确认或取消语音输入。',true)
  if(!present(c,a))return say('会面已结束，请重新约齐伙伴。',true)
  const raw=memo.value
  let brief
  try{brief=parsePlazaBrief(raw,team)}
  catch(e){
   problem.textContent=e.message;problem.hidden=false;memo.focus({preventScroll:true})
   problem.scrollIntoView({block:'nearest'})
   return
  }
  const owner=project?.lead||a.team[0]
  const payload={type:'task',skill:'write',owner,team:[owner,...a.team.filter(id=>id!==owner)],
   title:brief.title,goal:brief.goal,context:brief.shared,provider:'qwen',
   ...(project?{projectId:project.id,projectUpdated:project.updated}:{})}
  if(!local)return c.open('compose',{...payload,provider:undefined})
  const preview=await c.post('preview',payload)
  if(!c.visible()||!present(c,a))return
  if(raw!==memo.value)return say('你刚刚改了口信，请重新预览。',true)
  c.open('preview',{payload,preview,plaza:a,brief})
 }
 const controls=wrap('plazaActions',mic,
  a.last&&s.jobs.some(j=>j.id===a.last)&&link('上一份委托',()=>c.open('detail',{id:a.last})),
  local?primary('看分工',check,'arrow'):btn('选执行通道',check))
 c.render(title,wrap('plazaLetter',faces,memo,problem,controls,note([
   project&&'收进「'+project.name+'」',
   local?team.length>1?'可点头像或说“第一位、第二位”。确认后才交办。':'本机千问，确认后才交办。':'本机千问未就绪，可另选通道。'
  ].filter(Boolean).join(' · '))))
 if(!matchMedia('(pointer:coarse)').matches)memo.focus({preventScroll:true})
}

// This is a proposal, never an invented reply from a role. Keep the
// server's exact per-role prompts and use its original confirmation key.
export function plazaReview(c,{payload:b,preview:v,plaza,brief}){
 const s=c.state()
 const project=b.projectId&&s.projects.find(p=>p.id===b.projectId)
 const cards=v.prompts.map(({actor,prompt})=>{
  const r=brief.tasks.find(p=>p.id===actor)
  const head=wrap('plazaActor',portrait(r),el('b',r.name),actor===b.owner&&tag('主责'))
  const assignment=el('div',r.work||b.goal,'plazaText')
  return wrap('plazaPart break',head,assignment,disclose('发给'+r.name+'的完整内容',copy(prompt)))
 })
 const submit=primary('确认发送 '+cards.length+' 次',async()=>{
  if(!present(c,plaza))return say('会面有变化，没有提交。请重新约大家见面。',true)
  const {id}=await c.post('submit',{...b,confirmation:v.key})
  plaza.draft='';plaza.last=id
  if(c.visible()){c.dismiss();say('口信已交给'+names(b.team,s.guests)+'。点名签可以看进度。')}
 },'arrow')
 c.render('这样分工吗？',
  project&&note('交回「'+project.name+'」 · 只关联项目，不附带项目资料。'),
  cards.length>1&&brief.tasks.every(r=>!r.work)&&note('没有分别点名。整段话会交给在场每个人，大家按各自岗位作答。'),
  brief.shared&&wrap('plazaShared',tag(cards.length>1?'一起看':'本次材料'),el('div',brief.shared,'plazaText')),
  ...cards,
  note('每人用一次本机千问。展开名字下的完整内容，核对后再交办。'),
  row(submit,btn('返回修改',c.pop)))
}
