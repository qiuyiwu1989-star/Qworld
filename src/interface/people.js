import {el,btn,primary,line,row,p,title,note,copy,time,tag,short,tab,link,select,field,input,wrap,disclose,empty,say,external,dot} from './dom.js'
import {roster,rooms,role,focusOf,palette,skill,skills,statuses,providerName,active,latest} from '../shared/catalog.js'
import {currentLine,plazaInvite} from './activity.js'
import {isWorkJob} from '../shared/presence.js'
const portrait=i=>{
 if(i<0)return el('b','客','tag')
 const n=el('img','','portrait');n.src='/face-'+i+'.png';n.alt=''
 n.onerror=()=>n.replaceWith(dot(palette[i]))
 return n
}
const skillFor=id=>skills.find(k=>k.lead===id&&!['round','write'].includes(k.id))?.id||'write'
function status(s,id){
 const doing=s.jobs.find(j=>isWorkJob(j)&&j.team.includes(id)&&active(j.status))
 if(doing)return statuses[doing.status]
 const waiting=s.jobs.filter(j=>isWorkJob(j)&&j.owner===id&&j.type!=='chat'&&['blocked','ready'].includes(j.status))
 return waiting.length?waiting.length+' 项待看':'查看分工'
}
function partners(s){
 return [...roster,...s.guests.filter(g=>g.status!=='retired')]
}
export function teamPicker(s,a,update,all=false){
 const members=all?partners(s).filter(x=>x.status!=='trial'):roster
 return row(...members.map(r=>tab(r.name,a.includes(r.id),()=>{
  if(a.includes(r.id))update(a.filter(k=>k!==r.id))
  else if(a.length<6)update([...a,r.id])
  else say('一个小队最多六位成员')
 })))
}
function people(c){
 const s=c.state(),vis=s.settings.visited
 c.render('风铃岛居民',row(tag('已拜访 '+vis.length+' / 6'),tag('码头纪念章 '+s.settings.stamps.length)),note(c.flat()?'点成员查看工作与能力。':'点名字前去拜访。你可以在居民家门口发起真实工作，也可以约他去海边。'),
 line('大家在忙什么','看进展、找伙伴，或翻开正在等你的稿子。',()=>c.open('activity'),'next','circle'),
 ...roster.map((r,i)=>line(r.name+' · '+r.role,r.home+'　'+status(s,r.id),()=>c.visit(i),'next',portrait(i))),
 ...s.guests.filter(r=>r.status!=='retired').map(r=>line(r.name+' · '+r.role,r.status==='trial'?'候选 · 等待试岗':'小岛岗位',()=>c.open('resident',{id:r.id}),'next','people')),
 row(primary('组建小队',()=>c.open('team'),'people'),btn('登记新岗位',()=>c.open('guests'),'secondary','peoplePlus')),
 line('组织网络','按项目分工、实际交接和能力证据查看',()=>c.open('network'),'next','people'),
 line('设备接力','登记自己的另一台电脑，手动签收任务',()=>c.open('relay'),'next','paper'),
 line('查看实际接入','历史身份、当前文字通道和工具',()=>c.open('channels'),'next','settings'))
}
function resident(c,{id}){
 const s=c.state(),r=role(id,s.guests),i=roster.findIndex(x=>x.id===id)
 if(!r||r.status==='retired')return c.render('岗位已停用',note('原有委托仍可在手帐里回看。'))
 const jobs=s.jobs.filter(j=>j.team.includes(r.id)&&j.type!=='chat')
 const saved=s.settings.team.includes(id),buddy=c.world()?.companion===i
 const skillId=skillFor(id)
 const joinButton=()=>btn(saved?'移出小队':'加入小队',async()=>{
  const team=s.settings.team
  if(!saved&&team.length>=6)return say('小队已经满六人，请先调整成员')
  await c.setting({team:saved?team.filter(k=>k!==id):[...team,id]})
  c.repaint()
 })
 const proof=r.qualification&&jobs.find(j=>j.id===r.qualification.job)
 const doing=jobs.find(j=>isWorkJob(j)&&(active(j.status)||['ready','changes','blocked'].includes(j.status)))
 c.render(r.name+' · '+r.role,row(portrait(i),wrap('grow',p(r.description||r.goal))),
 currentLine(c,id),
 row(i>=0&&c.canTalk?.()?primary('当面聊聊',()=>c.talk(id),'chat'):primary('聊一聊',()=>c.open('chat',{id}),'chat'),btn(i<0?r.status==='trial'?'发起试做':'交办任务':'交办 · '+skill(skillId).label,()=>c.open('compose',{skill:skillId,owner:id,spoken:r.status!=='trial'}),'secondary','paper')),
 i>=0&&c.canTalk?.()&&link('选通道或看往期对话',()=>c.open('chat',{id})),
 i>=0&&row(!c.flat()&&btn(buddy?'结束同行':'一起散步',()=>{c.world().accompany(buddy?-1:i);c.interaction()}),btn('进'+r.home,()=>c.roomOpen(rooms[i])),joinButton()),
 i<0&&r.status==='active'&&wrap('tinted',el('b','文字岗位 · 已转正'),note('可以临时约到广场，也可以请这位伙伴参加圆桌或负责项目。见面不会改变小队或发出委托。'),
  !c.world()?.party?.includes(id)&&plazaInvite(c,[id],'约到广场'),
  row(joinButton(),btn('以此岗位新建项目',()=>c.open('projectEdit',{lead:id,team:[id]})),link('选已有项目',()=>c.open('projects')))),
 proof&&line('查看转正依据',short(proof.title,55)+' · 第 '+r.qualification.n+' 稿',()=>c.open('detail',{id:proof.id,n:r.qualification.n})),
 i<0&&link('管理这个岗位',()=>c.open('guests')),
 doing&&line(statuses[doing.status]+' · '+short(doing.title,44),providerName[doing.provider]+'　·　'+time(doing.updated),()=>c.open('detail',{id:doing.id}),'next','paper'),
 i>=0&&wrap('tinted',p('“'+r.question+'”'),note('擅长　'+r.capabilities.join('、')),disclose('看交付标准',p(r.deliverable),note('圆桌关注　'+focusOf(id)),link('试用本机示例',()=>c.open('compose',{skill:skillId,demo:true,owner:id,title:skill(skillId).example,context:skill(skillId).sample||''})))),
 note(i>=0?'岛上岗位可用本机工具。模型对话会先显示实际通道，历史账号未绑定。':r.permission),
 ...(i>=0?[line('查交接往来','本机档案 · 只读',()=>c.open('history',{id}),'next','circle')]:[]),
 (saved||s.settings.team.length>0)&&line('我的小队',s.settings.team.map(k=>role(k,s.guests)?.name).join('、'),()=>c.open('team'),'next','people'),
 jobs.length&&title('最近参与'),
 ...jobs.slice(0,4).map(j=>line(j.title,statuses[j.status]+' · '+time(j.updated),()=>c.open('detail',{id:j.id}))))
}
function team(c,a){
 const s=c.state()
 a.ids??=[...s.settings.team]
 const selected=a.ids=a.ids.filter(id=>partners(s).some(r=>r.id===id&&r.status!=='trial'))
 const home=selected.filter(id=>roster.some(r=>r.id===id))
 const mixed=home.length!==selected.length
 const store=async()=>{await c.setting({team:selected})}
 c.render('广场小队',note('勾选岛上的伙伴。集合是一次见面，不会自动调用模型。'),
 teamPicker(s,selected,x=>{a.ids=x;c.repaint()},true),
 mixed&&note(c.flat()?'文字岗位可以参加小队委托和圆桌。':'转正的文字伙伴会带着手帐来广场。点名签看分工，点「各自回家」就能解散。'),
 row(primary('保存小队',async()=>{await store();say('已保留这组伙伴')}),!c.flat()&&selected.length&&btn('广场集合',async()=>{await store();c.world()?.gather(selected);c.interaction()}),c.world()?.party.length&&btn('各自回家',()=>{c.world().gather([]);c.interaction()})),
 ...selected.map(id=>{const r=role(id,s.guests);return line(r.name+' · '+r.role,r.question||r.goal,()=>c.open('resident',{id}))}),
 selected.length>=2&&primary('带一个问题上圆桌',()=>c.open('meet',{team:selected}),'chat'),
 selected.length>0&&btn('发起一份委托',()=>c.open('compose',{owner:selected[0],team:selected,skill:mixed?'write':skillFor(selected[0])})),
 !selected.length&&empty('选几位同行者','例如让范德查资料，让 Kimi 找反例，最后由你决定采用哪一版。',btn('试试这组',()=>{a.ids=['fande','kimi-code'];c.repaint()})),
 line('历史协作网络','从真实交接索引看哪些成员有过往来。',()=>c.open('archiveGraph'),'next','people'))
}
function guests(c,a){
 const s=c.state()
 c.render('登记与试岗',note('给长期职责安排一个文字岗位。登记后可在本机选择可用的文字通道试做，不能据此访问外部账户。'),
 field('昵称',input(a.name,'例如，阿榆',v=>a.name=v,0,18)),
 field('岗位',input(a.role,'写明长期负责的工作',v=>a.role=v,0,50)),
 field('试岗交付标准',input(a.goal,'规定能由人核对的成果和边界',v=>a.goal=v,3,500)),
 primary('登记为候选',async()=>{
  const {id}=await c.post('guest',{name:a.name,role:a.role,goal:a.goal})
  c.open('guests',{},true);say('已登记，可开始一次独立试做')
 }),
 ...s.guests.map(g=>{
 const proof=s.jobs.find(j=>g.qualification?j.id===g.qualification.job:j.type==='task'&&j.trial&&!j.demo&&j.owner===g.id&&j.status==='accepted')
 const n=g.qualification?.n||proof?.versions.length
 return wrap('break',row(el('b',g.name+' · '+g.role),tag({trial:'试岗',active:'在岗',retired:'停用'}[g.status])),
 p(g.goal),note(g.permission),
 proof&&line(g.qualification?'查看转正依据':'已采纳的试岗成果',short(proof.title,55)+' · 第 '+n+' 稿',()=>c.open('detail',{id:proof.id,n})),
 g.status==='active'&&link('查看岗位与组队',()=>c.open('resident',{id:g.id})),
 g.status!=='retired'&&row(btn(g.status==='trial'?'试做一份':'交办任务',()=>c.open('compose',{owner:g.id,skill:'write',goal:g.goal,spoken:g.status==='active'})),
 g.status==='trial'&&proof&&btn('确认转正',async()=>{await c.post('guest',{action:'activate',id:g.id,job:proof.id,n});c.repaint()}),
 btn('停用',async()=>{if(confirm('停用“'+g.name+'”？会保留过去的委托。')){await c.post('guest',{action:'retire',id:g.id});c.repaint()}},'danger')))
 }))
}
let archive
const fetchArchive=async c=>(archive??=await c.request('history'))
const display=id=>role(id)?.name||(id==='codex'?'历史收件箱':id||'未标注')
async function history(c,a){
 const data=await fetchArchive(c)
 const result=wrap(''),search=input(a.q,'搜索主题、日期或单号',v=>{a.q=v;a.limit=30;paint()})
 const filter=select([['','全部成员'],...roster.map(r=>[r.id,r.name]),['codex','旧收件箱']],a.id||'',v=>{a.id=v;a.limit=30;paint()})
 const date=select([['','全部时间'],...[...new Set(data.items.map(v=>v.date.slice(0,7)))].sort().reverse().map(m=>[m,m])],a.month||'',v=>{a.month=v;a.limit=30;paint()})
 function paint(){
  const q=(a.q||'').trim().toLowerCase(),id=a.id,limit=a.limit||30
  const filtered=data.items.filter(r=>(!id||[r.from,r.to,r.by].includes(id))&&(!a.month||r.date.startsWith(a.month))&&[r.id,r.topic,r.date].join(' ').toLowerCase().includes(q)).reverse()
  result.replaceChildren(note(filtered.length+' 条关联记录 · 同一张单只列一次'),...filtered.slice(0,limit).map(r=>disclose(r.date+'　'+r.topic,p(display(r.from)+' → '+display(r.to)),note(r.id+' · 最后状态 '+r.state),note('末次署名　'+display(r.by)+'　'+r.last))))
  if(filtered.length>limit)result.append(link('继续看',()=>{a.limit=limit+30;paint()}))
 }
 paint()
 c.render('海风邮局 · 交接档案',note('本机只读快照截至 '+time(data.at)+'。这里记录收发关系和最后署名，不代表在线状态。'),search,row(wrap('grow',filter),wrap('grow',date)),result,
 external('打开原站团队协作','https://qiuyiwu.com/admin/collaboration.html'))
}
async function network(c){
 const data=await fetchArchive(c),edges=new Map()
 for(const item of data.items){
  if(!role(item.from)||!role(item.to)||item.to===item.from)continue
  const pair=[item.from,item.to].join('/')
  edges.set(pair,(edges.get(pair)||0)+1)
 }
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
 svg.setAttribute('viewBox','0 0 360 312');svg.style.width='100%';svg.style.height='auto'
 const point=i=>[180+125*Math.sin(i*Math.PI/3),156-119*Math.cos(i*Math.PI/3)]
 const draw=(tag,attrs)=>{let n=document.createElementNS(svg.namespaceURI,tag);for(let [k,v] of Object.entries(attrs))n.setAttribute(k,v);svg.append(n);return n}
 const order=[...edges].sort((a,b)=>b[1]-a[1])
 for(const [pair,n] of order){
  const [start,end]=pair.split('/').map(id=>point(roster.findIndex(r=>r.id===id)))
  draw('line',{x1:start[0],y1:start[1],x2:end[0],y2:end[1],stroke:'#80a895','stroke-width':Math.min(11,Math.sqrt(n)*1.55),opacity:.8})
 }
 roster.forEach((r,i)=>{
  const [x,y]=point(i)
  draw('circle',{cx:x,cy:y,r:32,fill:'#fff9e9',stroke:palette[i],'stroke-width':3})
  const label=draw('text',{x,y:y+5,'font-size':14,'font-weight':600,'text-anchor':'middle',fill:'#264338'})
  label.textContent=r.name
 })
 c.render('交接网络',note('仅连六位居民之间的收发。线越粗，快照中的直接交接越多。下方按方向列出次数。'),svg,...order.map(([pair,n])=>{
  const [from,to]=pair.split('/')
  return line(display(from)+' → '+display(to)+'　'+n+' 次','查看 '+display(from)+' 的全部往来',()=>c.open('history',{id:from}))
 }))
}
function channels(c){
 const s=c.state()
 c.render('通道与身份',note('岛上岗位负责分工，实际执行由本机工具或所选模型完成。六个历史账户均未单独绑定。'),
 title('本机工具'),p('公开资料索引、清单差异、内容规则、JSON 检查和引用验证。无需模型。'),
 ...s.providers.map(a=>{
  const jobs=s.jobs.filter(j=>j.provider===a.name)
  const ongoing=jobs.some(j=>j.status==='running')
  const done=jobs.flatMap(j=>j.versions.flatMap(v=>v.steps)).sort((x,y)=>y.at-x.at)[0]
  const fail=jobs.flatMap(j=>j.versions).filter(v=>v.status==='blocked').sort((x,y)=>y.ended-x.ended)[0]
  return wrap('break',row(el('b',providerName[a.name]),tag(ongoing?'忙碌':a.ready?(a.name==='qwen'?'本机就绪':'已登录'):a.installed?'已安装，未就绪':'未安装',a.ready?'':'warm')),
   note(a.reason+(a.checkedAt?' · '+time(a.checkedAt):'')),
   note(done?'最近一次成功答复　'+time(done.at):'手帐还没有成功答复记录。'),
   fail&&note('最近一次中断　'+time(fail.ended)+'　'+fail.error))
 }),
 btn('重新核对本机客户端',async()=>{await c.post('probe');c.repaint()}),
 line('同题对照','独立确认每次发送，比较文字、耗时和用量',()=>c.open('comparisons'),'next','circle'),
 title('谁会收到我的内容？'),p('本机千问在本机离线工作。岛上对话和正式委托分开计数，不会因为离线模型不可用而自动改用外部服务。'),p('选择 Codex 或 Claude 后，预览中的应用文字会交给对应本机客户端，由其模型服务处理。客户端还会提供自己的系统上下文。'),note('不提供联网搜索、任意文件操作或终端指令。Claude 客户端需自行登录和确认账户费用。'),
 line('查看调用额度','今日 '+s.calls+' / '+s.settings.limit+' 次',()=>c.open('settings')))
}
export const peopleViews={people,resident,team,history,guests,archiveGraph:network,channels}
