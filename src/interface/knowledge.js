import {el,btn,primary,line,row,p,title,note,copy,time,tag,short,tab,link,select,field,input,wrap,disclose,empty,say,external,download} from './dom.js'
import {role,roster,names,skill,latest,dayKey,stats,safeURL,issueLabels,suggestions,sameProjectTeam} from '../shared/catalog.js'
import {measure} from '../progress/stats.js'
import {dateField} from './work.js'
import {teamPicker} from './people.js'
let shelves
const load=async c=>(shelves??=await c.request('shelves'))
const namesOf=(s,id)=>role(id,s.guests)?.name||'未登记'
async function library(c,a){
 const items=await load(c),s=c.state()
 const kinds=[...new Set(items.map(r=>r.kind))]
 const out=wrap('results')
 const q=input(a.q,'在书、演讲和作品中检索…',v=>{a.q=v;a.limit=12;clearTimeout(delay);delay=setTimeout(find,150)},0,240)
 let seq=0,delay
 const cards=(items,expanded=false)=>items.map(({item,term})=>{
  const hint=[item.kind,expanded&&'扩展命中“'+term+'”',item.catalog?'目录定位':item.book||item.date||'直达页面'].filter(Boolean).join(' · ')
  return line(item.title,hint,()=>c.open('read',{id:item.id,q:term||a.q||'',matched:term||''}))
 })
 async function find(){
  const position=++seq
  try{
   let {items:list,extra}=await c.request('find?q='+encodeURIComponent(a.q||'')+'&kind='+encodeURIComponent(a.kind||''))
   if(position!==seq||!c.visible())return
   let expanded=extra.length>0,hits=expanded?extra:list.map(item=>({item}))
   if(a.pins)hits=hits.filter(x=>s.settings.pins.includes(x.item.id))
   const max=a.limit||12
   out.replaceChildren(note(expanded?'原问题没有直接命中。下面是按关键词找到的 '+hits.length+' 条线索。':hits.length+' 条资料'+(a.pins?' · 只看收藏':'')),
    ...cards(hits.slice(0,max),expanded))
   if(hits.length>max)out.append(link('继续浏览',()=>{a.limit=max+18;find()}))
   if(!hits.length)out.append(empty(a.pins?'还没有符合条件的收藏':'没有找到可核对的资料','缩短关键词，或试试“提问”“智能密度”“创造力”。',btn('看全部',()=>c.open('library',{},true))))
  }catch(e){if(c.visible())out.replaceChildren(note(e.message))}
 }
 c.render('红枫书屋',note(items.length+' 条本机资料 · '+items.filter(r=>r.text||r.kind==='书章').length+' 章支持正文检索'),q,
 row(tab('全部',!a.kind,()=>{a.kind='';a.limit=12;c.repaint()}),...kinds.map(k=>tab(k,k===a.kind,()=>{a.kind=k;a.limit=12;c.repaint()}))),
 row(tab('我的收藏 '+s.settings.pins.length,a.pins===true,()=>{a.pins=!a.pins;c.repaint()}),link('知识路径',()=>c.open('trails')),link('进书屋逛逛',()=>c.roomOpen('library')),link('只读接入',()=>c.open('shelfTool'))),out)
 await find()
}
function shelfTool(c,a){
 const r=a.proof
 async function check(){
  if(a.pending)return
  a.proof=null;a.checked=null;a.issue='';a.pending=true;c.repaint()
  try{
   a.proof=await c.request('shelf-probe',{})
   a.checked=Date.now()
  }catch(e){a.issue=e.message}
  finally{a.pending=false;if(c.visible())c.repaint()}
 }
 const cfg=r?JSON.stringify(r.config,null,2)+'\n':''
 c.render('让其他工具查书',row(tag('只读'),tag('仅本机'),tag('MCP · stdio')),
  p('给支持 MCP 的客户端提供公开书架。其他工具可查书章、演讲和产品的出处，不能通过它读取私人手帐、委托、设备或登录信息。'),
  note('自检会在这台 Mac 上启动一次独立的书架进程，用固定题“自主提问”查一条书章。不会调用模型、联网或修改你的客户端。'),
  a.issue&&wrap('callout',el('b','本次自检未通过'),note(a.issue)),
  a.pending?note('正在等待本机书架答复…'):primary(r?'重新自检':'在本机自检',check,'book'),
  r&&wrap('tinted',el('b','本机书架已答复'),note(r.tool+' · '+time(a.checked)),p(r.item.title),
   note(r.mode==='related'?'拓展命中“'+r.item.matched+'”。原文不一定含有整句“'+r.query+'”。':'直接命中“'+r.query+'”'),
   copy(r.item.excerpt),link('回到书章对照',()=>c.open('read',{id:r.item.id,q:r.item.matched||r.query,matched:r.item.matched||''}))),
  r&&title('怎么接到自己的客户端'),
  r&&p('如果客户端使用 mcpServers 格式，可把 yiverse-library 这一项加入原有配置，保留其他服务。按客户端说明重新打开，用同一道题核对出处。'),
  r&&disclose('查看本机配置',copy(cfg),
   note('配置里有这台 Mac 的文件路径，只供自己使用。请勿覆盖已有配置。下载不会改动现有设置。'),
   btn('下载配置示例',()=>download('yiverse-library.json',cfg,'application/json'),'secondary','download')),
  r&&note('自检只说明本机进程可以查书。外部客户端是否已接通需要单独核对。停止使用时，在客户端停用或删除对应项。'),
  btn('浏览公开书架',()=>c.open('library')))
}
function highlight(text,query){
 if(!query||!text.includes(query))return copy(text)
 const v=wrap('copy')
 const parts=text.split(query)
 parts.forEach((s,i)=>{if(i)v.append(el('mark',query));v.append(s)})
 return v
}
async function read(c,a){
 const {item:r,citation:cit,work}=await c.request('card?id='+encodeURIComponent(a.id)+'&q='+encodeURIComponent((a.q||'').slice(0,240)))
 const s=c.state(),pinned=s.settings.pins.includes(r.id)
 const url=safeURL(r.url)
 const detail=work?.verified&&safeURL(work.detailUrl)
 const pinnedNames=await load(c)
 const related=pinnedNames.filter(x=>x.id!==r.id&&x.kind!==r.kind&&x.tags?.some(tag=>r.tags?.includes(tag)&&tag.length>=2)).slice(0,3)
 const select=()=>c.open('compose',{skill:'research',sourceIds:[r.id],title:r.title,goal:'核对选定条目的本机摘录与来源。'})
 const chip=btn(pinned?'取消收藏':'加入收藏',async()=>{
  let pins=s.settings.pins
  await c.setting({pins:pinned?pins.filter(id=>id!==r.id):[r.id,...pins]});c.repaint()
 })
 const text=r.text?disclose('本机章节全文 · '+r.text.length+' 字符',highlight(r.text,a.matched||a.q)):null
 c.render('读资料',row(tag(r.kind),a.matched&&tag('扩展命中“'+a.matched+'”','warm')),el('div',r.title,'big'),note(r.source),p(r.summary),
 cit?.field==='text'&&wrap('tinted',note('原文摘录'),highlight(cit.excerpt,a.matched||a.q)),
 detail&&wrap('tinted',
  row(tag(work.previewLabel),tag('已核对 · '+work.checkedAt)),
  work.pageTitle!==r.title&&note('原页面　'+work.pageTitle),
  highlight(work.preview,a.matched||a.q),note(work.dateLabel+'　'+work.date),...work.notes.map(x=>note(x)),
  note('这段文字仅供在岛上预读。选择条目时以发送预览中的摘录为准。')),
 row(detail&&detail!==url&&external(r.kind==='产品'?'产品档案':'定位摘录',detail),url&&external('查看'+(r.catalog?'原始目录':'原文'),url),chip,link('朗读',()=>c.open('speak',{text:r.text||work?.preview||r.summary}))),
 r.catalog&&note('这条资料定位到公开目录。如果浏览器没有跳到具体条目，请在目录中搜标题。'),
 row(primary('交给范德核对',select),btn('带上圆桌',()=>c.open('meet',{sourceIds:[r.id],title:'如何应用“'+short(r.title,80)+'”？'}))),
 text,
 line('从这里探索知识路径','按共同词语找到其他资料，逐条核对原句。',()=>c.open('trails',{id:r.id}),'next','path'),
 r.tags?.length&&row(...r.tags.slice(0,5).map(t=>btn(t,()=>c.open('library',{q:t}),'chip'))),
 related.length&&title('沿着线索继续读'),...related.map(x=>line(x.title,x.kind,()=>c.open('read',{id:x.id}))))
}
const scopeNames={personal:'个人',resident:'限一位居民',team:'限指定小队',project:'限本项委托',folder:'限项目夹及指定分工'}
function memory(c,a){
 const s=c.state(),list=wrap('')
 const filter=input(a.q,'搜索原话、判断或出处',v=>{a.q=v;show()})
 function show(){
  const matches=s.memories.filter(m=>!a.q||[m.text,m.source,scopeNames[m.scope]].join('').toLowerCase().includes(a.q.toLowerCase()))
  list.replaceChildren(...matches.map(m=>{
   const folder=m.scope==='folder'&&s.projects?.find(p=>p.id===m.folder)
   const flag=m.withdrawn?'已停用':m.until&&m.until<dayKey()?'已过期':m.scope==='folder'?sameProjectTeam(m,folder)?'限项目 · '+folder.name:'待核对原项目':scopeNames[m.scope]
   return line(short(m.text,80),[flag,time(m.created),short(m.source,50)].join(' · '),()=>c.open('memoryForm',{id:m.id,...structuredClone(m)}))
  }))
  if(!matches.length)list.append(empty('留一句值得记住的话','这里的原话、经验和异议都由你决定保留多久。没有选中的记忆不会加入模型请求。'))
 }
 show()
 c.render('记忆花园',row(primary('记一条',()=>c.open('memoryForm'),'pen'),btn('我的时间轴',()=>c.open('timeline'))),filter,list)
}
function memoryForm(c,a){
 const s=c.state(),old=a.id?s.memories.find(x=>x.id===a.id):null
 if(a.id&&!old)return c.render('记忆已移除',link('回到花园',()=>c.first('memory')))
 a.scope??='personal';a.owner=a.owner||'hermes';a.team??=[];a.text??='';a.source??='亲自记录'
 const projects=s.jobs.filter(j=>j.type!=='chat')
 const original=projects.find(j=>j.id===a.job)
 const folders=s.projects?.filter(p=>p.status==='open')||[]
 const folder=folders.find(p=>p.id===a.folder)
 const changed=!!(old?.scope==='folder'&&a.scope==='folder'&&!sameProjectTeam(old,folder))
 if(folder)a.folderUpdated??=folder.updated
 const update=async action=>{
  const b={...a,action}
  if(action==='save'&&changed&&folder&&!confirm('将这条记忆的可用范围改为项目「'+folder.name+'」及当前分工 '+names(folder.team,s.guests)+'？每次引用仍要单独勾选。'))return
  if(action==='delete'&&!confirm('从当前存档永久删除这条记忆？已产生的交付、备份、导出和发出的内容仍会保留。'))return
  await c.post('memory',b);say(action==='delete'?'已移除':action==='withdraw'?'已停用':action==='renew'?'已恢复':'已保存到花园')
  c.open('memory',{},true)
 }
 c.render(old?'查看或更正记忆':'留下一段记忆',
 field('内容',input(a.text,'写下原话、判断和适用情境…',v=>a.text=v,5,3000)),
 field('出处',input(a.source,'这件事发生在哪里？',v=>a.source=v,0,250)),
 field('引用范围',select(Object.entries(scopeNames),a.scope,v=>{a.scope=v;c.repaint()}),'约束应用选用这条记录的场景。每次仍要主动勾选和预览。'),
 a.scope==='folder'&&field('只在这个项目中使用',select([['','选择进行中的项目'],...folders.map(f=>[f.id,f.name])],folder?.id||'',v=>{a.folder=v;a.folderUpdated=undefined;c.repaint()}),'仅新建于该项目的委托与圆桌可选这条记忆。事后收录的委托不会获得权限。'),
 a.scope==='folder'&&(folder?wrap('tinted',p('当前项目成员　'+names(folder.team,s.guests)),changed&&p('之前的范围已不适用。原有成员　'+names(old.team,s.guests)),note('成员变动或项目归档后需核对范围。每次发送仍由你指定。')):note('请先选择一个进行中的项目，或更换引用范围。')),
 a.scope==='resident'&&field('允许引用的居民',select([...roster,...s.guests.filter(g=>g.status==='active')].map(r=>[r.id,r.name]),a.owner,v=>a.owner=v)),
 a.scope==='team'&&teamPicker(s,a.team,team=>{a.team=team;c.repaint()},true),
 a.scope==='project'&&field('仅本任务再次提交时可选',select([['','请选择任务'],...projects.map(j=>[j.id,short(j.title,40)])],a.job||'',v=>a.job=v)),
 original&&link('查看关联任务',()=>c.open('detail',{id:a.job})),
 field('有效至 · 留空表示长期保留',dateField(a.until,v=>a.until=v)),
 row(primary('保存记忆',()=>update('save')),old&&btn(old.withdrawn?'恢复引用':'停用',()=>update(old.withdrawn?'renew':'withdraw')),old&&btn('删除',()=>update('delete'),'danger')),
 note('更正或删除只改变以后能引用的记忆。不会改写既有对话、交付或历史副本。'))
}
function timeline(c,a){
 const s=c.state(),period=a.period||7,statsNow=measure(s,{days:period}).current
 const range=new Date();range.setHours(0,0,0,0);range.setDate(range.getDate()-period+1)
 const events=s.events.filter(e=>e.at>=range&&(a.kind?e.kind===a.kind:true))
 const display=e=>{
  const j=s.jobs.find(j=>j.id===e.ref),m=s.memories.find(m=>m.id===e.ref)
  const txt=time(e.at)+' · '+(e.actor==='owner'?'本人':e.actor==='system'?'岛上系统':namesOf(s,e.actor))
  if(e.kind==='checkin'&&/^plan-Q?\d\d$/.test(e.ref))return line(e.label,txt,()=>c.open('planStep',{id:e.ref.slice(5)}))
  const project=s.projects?.find(p=>p.id===e.ref)
  if(project)return line(e.label+'　'+short(project.name,36),txt,()=>c.open('project',{id:project.id}))
  if(j){
   const v=j.versions.find(v=>v.n===e.n)
   return line(e.label+'　'+short(v?.brief.title||j.title,36),txt+(v?' · 第 '+v.n+' 稿':''),()=>c.open('detail',{id:j.id,n:v?.n}))
  }
  if(m)return line(e.label+'　'+short(m.text,28),txt,()=>c.open('memoryForm',structuredClone(m)))
  return wrap('break',el('b',e.label),note(txt))
 }
 const limit=a.limit||40
 c.render('时间轴与回顾',row(...[[1,'今天'],[7,'近 7 天'],[30,'近 30 天'],[90,'近 90 天']].map(([n,label])=>tab(label,period===n,()=>{a.period=n;a.limit=40;c.repaint()}))),
 wrap('tinted',p('发起 '+statsNow.created.length+' 项，采纳 '+statsNow.accepted.length+' 项，'+statsNow.returned.length+' 项退回过。'),note('协作采纳 '+statsNow.teams.length+' 项 · 主动使用 '+statsNow.days.length+' 天 · 记忆 '+statsNow.memories.length+' 条 · 复盘 '+statsNow.reflections.length+' 项')),
 note('统计实际委托，不含一般聊天和试岗。“协作”按有输出的不同岗位计算，共享客户端也可参与。'),
 line('查看数字明细','按同一时段回查每一项的事实依据',()=>c.open('progress',{days:period,mode:'events'})),
 line('看各岗位参与记录','工作量、实际工具与返工',()=>c.open('growth')),
 title('发生在岛上的事'),row(...[['','全部'],['submitted','发起'],['accepted','采纳'],['step','交接'],['handover','跨单接续'],['todo','待办'],['memory','记忆'],['reflection','复盘']].map(([key,n])=>tab(n,(a.kind||'')===key,()=>{a.kind=key;c.repaint()}))),
 events.length?null:note('这段时间还没有匹配的记录。'),...events.slice(0,limit).map(display),
 events.length>limit&&link('继续看',()=>{a.limit=limit+40;c.repaint()}))
}
function growth(c){
 const s=c.state()
 c.render('成员成长记录',note('只按留有实际操作的委托记录，展示证据供人回看。'),
 ...[...roster,...s.guests].map(r=>{
  const jobs=s.jobs.filter(j=>j.type!=='chat'&&!j.trial&&!j.demo&&!j.simulated&&!j.test&&j.versions.some(v=>v.steps.some(t=>t.actor===r.id&&t.output?.trim())))
  const tools=[...new Set(jobs.flatMap(j=>j.versions.flatMap(v=>v.steps.filter(x=>x.actor===r.id).map(x=>x.tool))))]
  const good=jobs.filter(j=>j.status==='accepted'&&!j.trial)
  return disclose(r.name+' · 参与 '+jobs.length+'，采纳 '+good.length,p(r.description||r.goal),note('交过多稿 '+jobs.filter(j=>j.versions.length>1).length+' 项。'),note(tools.join(' · ')||'还没有交付记录。'),...jobs.map(j=>line(short(j.title),time(j.updated),()=>c.open('detail',{id:j.id}))))
 }),
 title('我的判断练习'),p('先在圆桌写下初判，看过不同意见后再写复盘。下次遇到类似场景，先独立判断。'),
 primary('发起圆桌',()=>c.open('meet')), ...s.jobs.filter(j=>j.prior&&!j.trial&&!j.test&&!j.simulated&&!j.demo).map(j=>disclose(short(j.title),note('最初判断'),copy(j.prior),note('后来的判断'),copy(j.reflection||'还没有复盘'),link('打开记录',()=>c.open('detail',{id:j.id})))))
}
function news(c,a){
 const s=c.state(),unread=c.messages()
 const notices=s.events.filter(e=>['ready','blocked','changes','started'].includes(e.kind)&&s.jobs.some(j=>j.id===e.ref))
 const found=suggestions(s),todos=s.todos||[]
 const issues=found.filter(x=>!todos.some(t=>t.key===x.key))
 const pending=todos.filter(t=>!t.done),done=todos.filter(t=>t.done)
 const within=arr=>arr.slice(0,a.limit||40)
 async function save(action,t){
  await c.post('todo',{action,key:t.key,id:t.id,updated:t.updated})
  if(action==='add')say('记入待办。未派发工作。')
  c.repaint()
 }
 function issue(t){
  const j=t.type==='job'&&s.jobs.find(j=>j.id===t.ref)
  const m=t.type==='memory'&&s.memories.find(m=>m.id===t.ref)
  const v=j?.versions?.find(v=>v.n===t.n)
  if(!m&&!j)return note('原记录已删除')
  const active=found.some(x=>x.key===t.key)
  const info=m?'有效至 '+m.until:'第 '+t.n+' 稿'+(t.kind==='late'?'　原定 '+v.brief.due:t.kind==='sources'?'　'+(v.flags?.[0]||'找到 '+v.sources.length+' 条，未满 3 条'):t.kind==='blocked'?'　'+short(v.error,84):'')
  return wrap('break',el('b',issueLabels[t.kind]+' · '+short(m?.text||v?.brief.title||j?.title)),
   note(info+(t.id&&!active?'　原件或状态已有变化，请核对后处理。':'')),
   row(link(m?'检查范围':'去处理',()=>m?c.open('memoryForm',structuredClone(m)):c.open('detail',{id:j.id,n:t.n})),
    !t.id&&btn('加入待办',()=>save('add',t)),
    !t.id&&link('忽略本次',async()=>{await c.post('dismiss',{id:t.key});c.repaint()}),
    t.id&&btn(t.done?'重开待办':'完成待办',()=>save(t.done?'reopen':'done',t)),
    t.id&&link('移出待办',()=>save('remove',t))))
 }
 const more=arr=>arr.length>(a.limit||40)&&link('再看一页',()=>{a.limit=(a.limit||40)+40;c.repaint()})
 async function read(){
  for(let i=0;i<unread.length;i+=250)await c.post('read',{ids:unread.slice(i,i+250).map(e=>e.id)})
  c.repaint()
 }
 c.render('岛上收件箱',note('这里只在岛内显示。待办是你选中的原件链接，完成待办不会替你验收委托。'),
 title('我的待办 · '+pending.length),!pending.length&&note('可从下方建议中选一件。'),
 ...within(pending).map(issue),more(pending),
 done.length&&disclose('已完成 · '+done.length,...within(done).map(issue),more(done)),
 issues.length&&title('可以先看这些'),...within(issues).map(issue),more(issues),
 title('往来消息'),row(btn('标记为已读',read),btn(s.settings.quiet?'恢复提示':'安静模式',async()=>{await c.setting({quiet:!s.settings.quiet});c.repaint()})),
 !notices.length&&note('还没有消息。你委托的事有进展后，会在这里留下记录。'),
 ...within(notices).map(e=>{
  const j=s.jobs.find(r=>r.id===e.ref),v=j.versions.find(v=>v.n===e.n)
  return line(e.label+' · '+short(v?.brief.title||j.title,34),time(e.at)+(s.read.includes(e.id)?'':'　未读'),async()=>{await c.post('read',{ids:[e.id]});c.open('detail',{id:e.ref,n:v?.n})})
 }),more(notices),link('回看每次交接',()=>c.open('timeline',{kind:'step'})))
}
export const knowledgeViews={library,shelfTool,read,memory,memoryForm,timeline,growth,news,diary:(c,a)=>{a.source??='我的家 · '+dayKey();memoryForm(c,a)}}
