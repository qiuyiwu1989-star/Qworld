import {roster,role,names,latest,active,statuses,providerName,commonInputs,focusOf} from '../shared/catalog.js'
import {el,wrap,tag,btn,primary,link,row,note,p,title,line,disclose,empty,short,time,copy} from './dom.js'
import {responsibility,agendaOf} from '../world/routines.js'
const status=j=>statuses[j.status]+' · 第 '+j.versions.length+' 稿 · '+time(j.updated)
const name=(s,id)=>role(id,s.guests)?.name||'已离岛'
function seat(c,{id,job}){
 const s=c.state(),r=role(id,s.guests)
 if(!r)return c.render('没有找到这个岗位')
 const j=agendaOf(s,job||c.agendaId())
 const v=j&&latest(j)
 const step=v?.steps.find(x=>x.actor===id)
 const seated=j?.team.includes(id)
 const current=responsibility(s,id)
 c.render(r.name+' · '+r.role,
 step&&row(tag('本席发言'),tag(step.tool)),
 j&&seated&&line(short(j.title,70),status(j),()=>c.open('detail',{id:j.id}),'next','paper'),
 j&&seated&&note('本席关注　'+focusOf(id,s.guests)),
 step?copy(step.output):p(!seated?'这张桌子还没有该岗位的发言。':active(j.status)?'还没有交回本席的意见。':'这次没有收到该岗位的发言。'),
 step&&row(link('朗读',()=>c.open('speak',{text:step.output})),link('选作记忆',()=>c.open('memoryForm',{job:j.id,text:short(step.output,2900),source:'圆桌 · '+r.name}))),
 j&&seated&&note(commonInputs(j)),
 current.job&&current.job!==j&&line('正在跟进 · '+current.badge,short(current.job.title,45),()=>c.open('detail',{id:current.job.id})),
 r.status==='retired'?note('该岗位已停用，仅可回看当时的发言。'):row(primary('和 '+r.name+' 聊聊',()=>c.open('chat',{id}),'chat'),btn('我的分工',()=>c.open('resident',{id}))))
}
function councilRecords(c,a){
 const s=c.state(),current=agendaOf(s,a.id||c.agendaId())
 const meetings=s.jobs.filter(x=>x.type==='round'&&!x.trial)
 const team=current?.team||s.settings.team
 const available=team.filter(key=>!s.guests.some(g=>g.id===key&&g.status!=='active'))
 const v=current&&latest(current)
 const modelName=current?providerName[current.provider]:''
 const inside=c.room()==='council'
 c.render('议事厅 · 圆桌记录',
 !c.flat()&&(!inside||a.id)&&line('进入 3D 议事厅','点桌上的成员，听他在这一轮交回的意见。',()=>c.council(current?.id),'next','home'),
 current?wrap('tinted',row(tag(statuses[current.status]),tag(modelName)),el('div',current.title,'big'),note(status(current)),btn('核对整份记录',()=>c.open('detail',{id:current.id}))):
 empty('大家可以先坐下来。','点击成员看分工。你可以在下一个问题里先写下自己的判断，然后邀请几位伙伴各自回答。'),
 current?.prior&&disclose('我开会前怎么想',copy(current.prior)),
 current&&disclose('共同材料与各席关注点',p(commonInputs(current)),...v.sources.map((x,i)=>line('['+(i+1)+'] '+x.title,x.source,()=>c.open('read',{id:x.id}))),...team.map(id=>p(name(s,id)+'　'+focusOf(id,s.guests)))),
 v?.decision&&disclose('我的裁决 · '+statuses[current.status],copy(v.decision)),
 available.length!==team.length&&note('旧议题中的已停用岗位仅供回看。新议题请另选在岗成员。'),
 row(primary('起草新议题',()=>c.open('meet',available.length?{team:[...available]}:{}),'pen'),btn('挑选小队',()=>c.open('team'))),
 title(current?'逐席查看':'可邀请的伙伴'),
 ...(team.length?team:roster.map(x=>x.id)).map(id=>{
  const step=v?.steps.find(x=>x.actor===id)
  return line(name(s,id),step?short(step.output,70):current?'暂无发言':role(id,s.guests)?.role,()=>c.open('seat',{id,job:current?.id}),'next','chat')
 }),
 current&&note('转正的文字岗位参加圆桌时有自己的客席。可在这里逐席核对，共用通道和材料不算独立来源。'),
 meetings.length>1&&title('其他议题'),
 ...meetings.filter(j=>j!==current).map(j=>line(short(j.title,52),status(j),()=>c.open('councilRecords',{id:j.id},!!a.id))))
}
export const councilViews={councilRecords,seat}
