import {btn,copy,disclose,download,el,external,field,input,line,link,note,p,primary,row,say,select,short,tab,tag,time,title,wrap} from './dom.js'
import {dayKey,statuses,names,roster} from '../shared/catalog.js'

let cached
const plan=async c=>cached??=await c.request('plan')
const trackFor=(data,id)=>id?.startsWith('Q')&&data.qworld||data
const labels={pass:'试过可用',fix:'需要改进',later:'稍后复验'}
const latest=(s,id)=>s.checkins?.find(r=>r.item===id)
const stats=(s,items)=>items.reduce((r,t)=>{
 const hit=latest(s,t.id)
 if(hit){r.tried++;r[hit.mark]++}
 return r
},{tried:0,pass:0,fix:0,later:0})
const entries=[
 'help','channels','people','tasks','people','compose','map','map','decor','library','climate','backup',
 'channels','people','relay','guests','soundPanel','people','news','chat','settings',
 'compose','compose','tasks','compose','comparisons','meet','tasks','tasks','exhibits',
 'library','library','library','trails','library','history','skills','projects','map','camera','climate','soundPanel','decor','help',
 'memory','memory','memory','timeline','progress','progress',
 'climate','compose','people','network','news','evaluations',
 'settings','tasks','comparisons','shelfTool','tasks','relay','voyage','firstWeek'
]
function destination(c,id){
 if(id.startsWith('Q'))return c.open('atlas')
 const key=entries[Number(id)-1]||'help'
 const filter={'31':'书章','32':'演讲','33':'幻灯','35':'产品'}
 if(key==='camera'&&c.flat())return c.open('map')
 if(id==='20')return c.open('chat',{id:'fande'})
 if(['06','25','52'].includes(id))return c.open('compose',{title:'自主提问',skill:'research',provider:'local',demo:true})
 if(id==='28')return c.open('tasks',{filter:'等我验收'})
 if(id==='49')return c.open('progress',{mode:'events'})
 if(id==='50')return c.open('progress',{mode:'roles'})
 if(id==='54')return c.open('network',{mode:'handoffs'})
 if(id==='58')return c.open('tasks',{filter:'需处理'})
 if(id==='23')return c.open('compose',{title:'设计一节课，让学员提出自己的问题'})
 return c.open(key,filter[id]?{kind:filter[id]}:{})
}
function exportNotes(s,data,engine){
 const list=['# '+(engine?'Qworld':'懿世界')+' · 我的试用记录','导出于 '+time(Date.now())+'。只列当前路线自己填写的试用意见。']
 for(const item of data.items){
  const marks=(s.checkins||[]).filter(x=>x.item===item.id)
  if(!marks.length)continue
  list.push('## '+item.id+'　'+item.name,'目标　'+item.goal)
  for(const record of marks)list.push('### '+time(record.at)+'　'+labels[record.mark],record.text)
 }
 download((engine?'Qworld':'懿世界')+'-试用记录-'+dayKey()+'.md',list.join('\n\n'))
}
async function buildboard(c,a){
 const source=await plan(c),s=c.state()
 const engine=!!(a.qworld&&source.qworld),data=engine?source.qworld:source
 const switchTrack=qworld=>c.open('buildboard',{qworld},true)
 const counts=stats(s,data.items)
 const preview=wrap('')
 const open=id=>c.open('planStep',{id})
 const pick=key=>{a.tab=key;a.limit=10;c.repaint()}
 function paint(){
  const query=a.q?.trim().toLowerCase()
  const q=engine&&['qworld','世界生成引擎'].includes(query)?'':query
  const rows=data.items.filter(t=>{
   const mine=latest(s,t.id)
   return (!a.tab||a.tab==='open'&&t.state!=='已验证'||a.tab==='tried'&&mine||mine?.mark===a.tab)&&
    (!a.phase||t.phase===Number(a.phase)-1)&&(!q||[t.id,t.area,t.priority,t.owner,t.name,t.goal,t.action,mine?.text].join(' ').toLowerCase().includes(q))
  })
  const limit=a.limit||10
  preview.replaceChildren(note('显示 '+Math.min(limit,rows.length)+' / '+rows.length+' 项'),
   ...rows.slice(0,limit).map(t=>line(t.id+' · '+t.name,[t.state,t.priority,t.owner,labels[latest(s,t.id)?.mark]].filter(Boolean).join('　'),()=>open(t.id))))
  if(!rows.length){
   const other=(engine?source:source.qworld)?.items.find(t=>t.id.toLowerCase()===q)
   preview.append(p('这条路线暂时没有符合条件的任务。'),link('清除筛选',()=>switchTrack(engine)))
   if(other)preview.append(line(other.id+' · '+other.name,'在另一条路线查看',()=>open(other.id)))
   else if(!engine&&source.qworld&&['qworld','世界生成引擎'].includes(q))preview.append(link('查看造岛路线',()=>switchTrack(true)))
  }
  if(rows.length>limit)preview.append(btn('再看十项',()=>{a.limit=limit+10;paint()}))
 }
 paint()
 const valid=data.counts.find(([key])=>key==='已验证')[1]
 const first=counts.tried?data.items.find(t=>latest(s,t.id)?.mark==='fix')||data.items.find(t=>!latest(s,t.id)):data.items[engine?0:5]
 c.render('建设手帐',
 source.qworld&&row(tab('协作 · '+source.items.length+' 项',!engine,()=>switchTrack(false)),tab('造岛 · '+source.qworld.items.length+' 项',engine,()=>switchTrack(true))),
 engine&&title('世界生成引擎'),
 row(tag('开发验证 '+valid+' / '+data.items.length),tag('我试过 '+counts.tried+' 项'),counts.fix>0&&tag('还要改 '+counts.fix+' 项','warm')),
 note((engine?'计划更新于 ':'开发核验于 ')+data.time+'。你的意见另存本机，不会改写验证状态。'),
 source.fieldwork&&line('从风铃岛走到伙伴桌前','Qworld · 在岛上试试这八件事',()=>c.open('fieldwork'),'next','path'),
 engine&&disclose('如何试建和扩建？',p(data.overview),note(data.gates)),
 first&&line((counts.fix?'再看一次':engine?'下一项':'可以从这里试')+' · '+first.name,first.entry,()=>open(first.id),'next','flag'),
 row(engine?btn('我的群岛',()=>c.open('atlas')):btn('首周体验',()=>c.open('firstWeek')),external('完整计划',engine?'/plan#qworld':'/plan'),counts.tried&&link('导出试用记录',()=>exportNotes(s,data,engine))),
 input(a.q,'找任务、岗位、关键词或自己的意见',v=>{a.q=v;a.limit=10;paint()},0,100),
 field('按阶段查看',select([['','全部阶段'],...data.phases.map(([name],i)=>[String(i+1),name])],a.phase||'',v=>{a.phase=v;a.limit=10;paint()})),
 row(...[['','全部'],['open','开发未完成'],['tried','我试过'],['fix','需要改进'],['later','稍后复验']].map(([key,name])=>tab(name,(a.tab||'')===key,()=>pick(key)))),
 preview)
}
async function planStep(c,a){
 const source=await plan(c),data=trackFor(source,a.id),s=c.state(),item=data.items.find(x=>x.id===a.id)
 if(!item)return c.render('没有这项计划',btn('建设手帐',()=>c.first('buildboard')))
 const earlier=(s.checkins||[]).filter(r=>r.item===item.id)
 a.latest??=earlier[0]?.id||''
 const key=earlier[0]?.id||''
 const all=source.items.concat(source.qworld?.items||[])
 const previous=item.requires.split('、').map(id=>all.find(t=>t.id===id)).filter(Boolean)
 const depends=all.filter(t=>t.requires.split('、').includes(item.id))
 const step=t=>line(t.id+' · '+t.name,t.state,()=>c.open('planStep',{id:t.id}))
 const add=async()=>{
  await c.post('checkin',{action:'add',latest:a.latest,item:item.id,text:a.text,mark:a.mark})
  c.open('planStep',{id:item.id},true)
  say('试用记录已保存到本机')
 }
 const remove=async id=>{
  const linked=earlier.find(r=>r.id===id)?.job
  if(!confirm('删除本机手帐中的这条试用意见？'+(linked?'与委托的关联会移除。已提交的材料和产物仍保留。':'')+'已导出的副本不变。'))return
  await c.post('checkin',{action:'remove',latest:key,item:item.id,id})
  c.open('planStep',{id:item.id,text:a.text,mark:a.mark},true)
 }
 const [phase,date]=data.phases[item.phase]
 const connected=r=>{
  const job=r?.job&&s.jobs.find(j=>j.id===r.job)
  if(job)return line('改进委托 · '+statuses[job.status],short(job.title,48)+'　·　'+names(job.team,s.guests)+'　·　第 '+job.versions.length+' 稿',()=>c.open('detail',{id:job.id}),'next','paper')
  if(r===earlier[0]&&r?.mark==='fix')return primary('起草改进单',()=>c.open('improvement',{id:item.id,check:r.id}),'pen')
 }
 const newest=earlier[0]
 c.render(item.id+' · '+item.name,row(tag(item.state),tag(item.priority),tag(item.owner+'负责')),note(phase+'　'+date),
 data===source.qworld&&note(data.phases[item.phase][2]),
 title('怎么做'),p(item.action),title('达到什么目标'),p(item.goal),
 wrap('tinted',el('b','开发验收'),p(item.proof),note(item.entry),primary('去试用',()=>destination(c,item.id),'arrow')),
 (previous.length>0||depends.length>0)&&disclose('前置与后续工作',previous.length>0&&title('这项工作需要'),...previous.map(step),depends.length>0&&title('这些工作会用到它'),...depends.map(step)),
 newest?.mark==='fix'&&wrap('tinted',el('b','上次遇到的问题'),copy(newest.text),connected(newest),
  note(newest.job?'采纳分析稿后，仍需实际修正并返回原入口复验。试过再记下新的判断。':'可以先整理成一份改进单。只有确认后才会交给岗位分析。')),
 title('我的试用结果'),earlier.length&&tag(labels[earlier[0].mark]),
 note('这里记录你亲自看到的结果。不会启动任务、改变程序或发出消息。'),
 field('我的判断',select([['','请选择'],...Object.entries(labels)],a.mark||'',v=>a.mark=v)),
 field('发生了什么',input(a.text,'在哪一步？原本希望看到什么？实际发生了什么？',v=>a.text=v,3,1400)),
 a.latest===key?row(primary('保存试用记录',add),link('查看所有任务',()=>c.open('buildboard',{qworld:data===source.qworld}))):
 wrap('callout',note('另一个窗口刚刚改过记录。请保留输入，再核对下方的新记录。'),btn('保留输入并重读',()=>c.open('planStep',{id:a.id,text:a.text,mark:a.mark},true))),
 ...earlier.map(r=>wrap('break',el('b',labels[r.mark]+' · '+time(r.at)),r!==newest||r.mark!=='fix'?copy(r.text):null,r!==newest&&connected(r),link('删除这条',()=>remove(r.id)))))
}
async function firstWeek(c){
 const data=await plan(c)
 const steps=[['03','08'],['06','28'],['27'],['45','47'],['16','23'],['12','15'],['49','50']]
 c.render('第一周可以做什么',note('按自己的节奏来。每次只做一件，记录一处真正有用的地方或卡点。'),
 ...data.weekly.map(([day,,goal,method,target],i)=>wrap('break',el('b',day+' · '+goal),p(method),note(target),row(...steps[i].map(id=>btn(data.items[Number(id)-1].name,()=>c.open('planStep',{id})))))),
 btn('看我的里程碑',()=>c.open('progress')))
}
async function improvement(c,a){
 const data=trackFor(await plan(c),a.id),item=data.items.find(x=>x.id===a.id),record=latest(c.state(),a.id)
 if(!item||!record||record.id!==a.check||record.mark!=='fix'||record.job){
  return c.render('试用意见已更新',a.report&&copy(a.report),btn('核对最新记录',()=>c.open('planStep',{id:a.id},true)))
 }
 const heading='第 '+item.id+' 项 · '+item.name
 const brief=()=>[
  '试用入口　'+item.entry,'预期结果　'+item.goal,
  '复现步骤与实际表现\n'+a.report.trim(),
  a.environment?.trim()&&'测试环境　'+a.environment.trim(),
  '复验时沿原步骤重试，再试一次相邻操作，分别记录结果。'
 ].filter(Boolean).join('\n\n')
 const ready=()=>{
  if(a.report?.trim())return true
  say('请先写出复现步骤和实际表现。',true)
  return false
 }
 const exportOne=()=>{
  if(!ready())return
  download('懿世界-改进单-'+item.id+'-'+dayKey()+'.md',
    ['# '+heading,'方向　'+item.owner+'　·　'+item.priority,'计划快照 '+data.time,brief(),'状态　等待复现、修正与本人复验'].join('\n\n'))
 }
 const start=()=>{
  if(!ready())return
  c.open('compose',{improvement:{item:item.id,id:record.id},skill:'brief',provider:'local',title:'改进'+heading,
   goal:'核对问题能否复现，指出缺少的条件，列出测试办法。交付分析稿后仍需实际修改和本人复验。',context:brief()})
 }
 c.render('起草改进单',tag(heading),note('原话只留在手帐。下载和拟委托只用下方填写的内容、计划入口与预期结果。'),
 disclose('查看这条试用意见',copy(record.text),btn('将这条原话填入草稿',()=>{
  if(a.report?.trim()&&!confirm('用这条试用记录替换草稿中的复现步骤？'))return
  a.report=record.text;c.repaint()
 })),
 field('复现步骤与实际表现',input(a.report,'从哪里进，点了什么，看到什么？可删去姓名和私人材料。',v=>a.report=v,5,3000)),
 field('测试环境 · 可选',input(a.environment,'例如 Mac、Safari、跟随视角',v=>a.environment=v,2,200)),
 title('从这里复验'),p(item.entry),note(item.goal),
 row(primary('拟成本机评审委托',start,'paper'),btn('下载这一份改进单',exportOne,'secondary','download')),
 note('默认用本机规则检查材料，Claude 岗整理需求，Kimi 岗复核。本页不会发出工单或修改程序。选择模型时还要单独核对和发送。'))
}
async function fieldwork(c){
 const source=await plan(c)
 if(!c.visible())return
 const show=kind=>c.open('activity',{kind})
 const actions={
  P0:()=>c.open('more'),P1:()=>show('people'),P2:()=>show('all'),P3:()=>c.visit(roster.findIndex(r=>r.id==='fande')),
  P4:()=>c.open('bookmarks'),P5:()=>show('news'),P6:()=>show('people'),P7:()=>c.open('projects')
 }
 c.render('从风铃岛走到伙伴桌前',note('按你感兴趣的顺序试。点这里的入口不会派工，也不会替你登记试用成绩。'),
  ...source.fieldwork.map(([id,name,tryIt,rule,label])=>wrap('savedPage',title(id+' · '+name),p(tryIt),note(rule),btn(label,actions[id],'secondary','path'))),
  link('回到建设手帐',c.pop))
}
export const buildViews={buildboard,planStep,firstWeek,improvement,fieldwork}
