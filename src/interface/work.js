import {handoff} from './handoff.js'
import {dictate} from './dictate.js'
import {plazaReview} from './plaza-brief.js'
import {markButton} from '../projects/worktable.js'
import {pairDetail} from './comparison.js'
import {retestNotes} from './practice.js'
import {el,btn,primary,line,row,p,title,note,copy,time,tag,short,tab,link,select,field,input,wrap,disclose,empty,say,external,download} from './dom.js'
import {roster,role,names,rooms,skill,skills,statuses,providerName,active,latest,unique,memoryAvailable,suggestTeam,focusOf,commonInputs,safeURL} from '../shared/catalog.js'
import {teamPicker} from './people.js'
const channel=s=>s.providers.find(p=>p.ready&&p.name==='qwen')?.name||s.providers.find(p=>p.ready)?.name||'codex'
const providers=(s,local)=>[...(local?[['local','本机工具 · 不调用模型']]:[]),...s.providers.map(a=>[a.name,providerName[a.name]+(a.name==='qwen'?(a.ready?' · 离线可用':' · 未就绪'):(a.ready?' · 外部服务':' · 需登录'))])]
const tagFor=j=>tag(statuses[j.status],j.status==='blocked'?'warn':j.status==='ready'?'warm':'')
const peer=(s,id)=>role(id,s.guests)
const label=(s,id)=>peer(s,id)?.name||'离岛成员'
const minutes=t=>Math.max(0,Math.round(t/100)/10)+' 秒'
const readyCall=(s,a)=>!s.settings.paused&&(a.provider==='local'||s.providers.some(p=>p.name===a.provider&&p.ready))
const checkFail=(c,s,a)=>s.settings.paused?line('当前已暂停','在设置里恢复接单',()=>c.open('settings')):!readyCall(s,a)?line('通道暂不可用','请检查是否已就绪或切换执行方式。',()=>c.open('channels')):null
function memoryChoice(s,a){
 const folder=s.projects?.find(p=>p.id===a.projectId||a.id&&p.id===s.jobs.find(j=>j.id===a.id)?.originFolder&&p.tasks.includes(a.id))
 const available=s.memories.filter(m=>memoryAvailable(m,a.owner,a.team,a.id,Date.now(),folder))
 const missing=a.memoryIds.filter(id=>!available.some(m=>m.id===id))
 if(!available.length&&!missing.length)return null
 return disclose('本次引用的记忆 · '+a.memoryIds.length,
 missing.length&&wrap('callout',p('部分已选记忆在此范围不可用。'),link('移除无效选择',e=>{a.memoryIds=a.memoryIds.filter(i=>!missing.includes(i));e.currentTarget.parentNode.remove()})),
 ...available.map(m=>{
  const b=tab(short(m.text,70),a.memoryIds.includes(m.id),()=>{
   const included=a.memoryIds.includes(m.id)
   if(!included&&a.memoryIds.length>=5)return say('一次最多引用 5 条')
   a.memoryIds=included?a.memoryIds.filter(i=>i!==m.id):[...a.memoryIds,m.id]
   b.setAttribute('aria-pressed',!included)
   b.closest('details').querySelector('summary').textContent='本次引用的记忆 · '+a.memoryIds.length
  })
  return wrap('row',b,note((m.scope==='folder'?'限项目「'+folder.name+'」 · ':'')+m.source))
 }))
}
function citationBox(c,src,index){
 const url=safeURL(src.url)
 return wrap('break',el('b','['+(index+1)+'] '+src.title),note(src.source+' · '+(src.field==='text'?'正文':'摘要')+(src.matched?' · 扩展命中“'+src.matched+'”':'')),copy(src.excerpt),row(link('读这一条',()=>c.open('read',{id:src.id,q:src.matched||''})),url&&external('查看原始出处',url)))
}
function submitObject(a){
 const keys=['id','n','demo','parent','improvement','projectId','projectUpdated','status','type','owner','team','skill','provider','title','goal','context','prior','sourceIds','memoryIds','history','due','feedback']
 return Object.fromEntries(keys.filter(k=>a[k]!==undefined).map(k=>[k,a[k]]))
}
function previewButton(c,a,caption){
 return primary(caption||'核对后再发出',async()=>{
  const payload=submitObject(a)
  const preview=await c.post('preview',payload)
  c.open('preview',{preview,payload,origin:a})
 },'arrow')
}
function preview(c,params){
 if(params.plaza)return plazaReview(c,params)
 const {preview:v,payload:b,origin,fromIsland=false}=params
 const s=c.state(),local=b.provider==='local'
 c.render(local?'确认这份委托':'检查发送内容',row(tag(providerName[b.provider]),tag(local?'本机完成':v.prompts.length+' 次模型调用','warm')),
 v.demo&&wrap('callout',el('b','演练委托'),note('这份示例和后续稿不计入正式交付和组织协作。选用文字通道仍会实际调用模型。'),
  !b.id&&!b.parent&&!s.guests.some(g=>g.id===b.owner&&g.status==='trial')&&btn('转为正式委托',async()=>{
   const payload={...b,demo:false}
   const preview=await c.post('preview',payload)
   c.open('preview',{preview,payload,origin},true)
  })),
 !v.demo&&b.demo===false&&tag('正式委托'),
 b.parent&&note('接续第 '+b.parent.n+' 稿 · '+names(b.parent.actors,s.guests)+'。上游关系只保存在本机，下方是实际提交内容。'),
 b.improvement&&note('建设手帐第 '+b.improvement.item+' 项 · 只关联这一条试用意见。采纳委托后仍需亲自复验。'),
 b.projectId&&note('本机项目夹　'+(s.projects||[]).find(p=>p.id===b.projectId)?.name),
 p(b.title),note('交给 '+names(b.team,s.guests)),
 local?wrap('tinted',p(b.goal),note('只在这台电脑执行。执行完成后请亲自核对。')):
 b.provider==='qwen'?wrap('tinted',p('只在这台 Mac 上运行千问。每位成员计一次正式模型调用，不产生外部费用。'),note('小模型可能出错。每份输入包含岗位提示，总长不超过 4800 字。')):
 wrap('callout',p('仅在你按下发送后，预览文字才会交给 '+providerName[b.provider]+' 的模型服务处理。'),note('客户端会附带自己的系统上下文。下列各角色共用同一客户端。每次执行消耗账户额度，价格依账户而定。')),
 v.feedback&&p('修改要求　'+v.feedback),
 local&&b.context&&disclose('查看本机材料',copy(b.context)),
 local&&b.memoryIds?.length>0&&disclose('选定的记忆',...s.memories.filter(m=>b.memoryIds.includes(m.id)).map(m=>copy(m.text))),
 v.sources.length>0&&disclose('核对指定或检索到的材料 · '+v.sources.length,...v.sources.map((x,i)=>citationBox(c,x,i))),
 ...v.prompts.map(({actor,prompt})=>wrap('break',row(el('b',label(s,actor)),tag(prompt.length+' 字符')),copy(prompt))),
 row(primary(local?'开始处理':'确认发送 '+v.prompts.length+' 次',async()=>{
  const {id}=await c.post('submit',{...b,confirmation:v.key})
  if(origin)origin.sent=true
  if(b.type==='chat')c.first('chat',{id:b.owner,provider:b.provider})
  else c.first('detail',{id})
 }),btn(fromIsland?'回到对话':'返回修改',fromIsland?()=>c.talk():c.pop)))
}
function compose(c,a){
 if(!Object.keys(a).length)a.spoken=true
 if(a.spoken)return handoff(c,a)
 const s=c.state()
 const round=a.type==='round'
 a.skill??=round?'round':'research'
 const k=skill(a.skill)
 a.type=round?'round':'task'
 a.owner??=k.lead
 const chosen=peer(s,a.owner)
 const suggested=a.owner===k.lead?k.team:[a.owner]
 a.team=chosen?.status==='trial'?[a.owner]:unique([a.owner,...(a.team||suggested)])
 a.provider??=round||a.skill==='write'?channel(s):'local'
 a.goal??=k.goal;a.title??='';a.context??='';a.prior??='';a.due??=''
 a.memoryIds??=[];a.sourceIds??=[];a.history??=[]
 const locked=!!a.id
 const local=a.provider==='local'
 if(local){a.memoryIds=[];if(k.id!=='research')a.sourceIds=[]}
 const trial=peer(s,a.owner)?.status==='trial'
 const folder=s.projects?.find(p=>p.id===a.projectId)
 const candidates=[...roster,...s.guests.filter(g=>g.status==='active'||g.id===a.owner)].filter(m=>!folder||folder.team.includes(m.id))
 const roles=row(...(local?roster.filter(r=>!folder||folder.team.includes(r.id)):candidates).map(({id,name})=>{
  const b=tab(id===a.owner?name+' · 主责':name,a.team.includes(id),()=>{
   if(id===a.owner)return say('请在主责栏更换负责人。')
   if(a.team.length>=6&&!a.team.includes(id))return say('每次最多六人')
   a.team=a.team.includes(id)?a.team.filter(i=>i!==id):[...a.team,id]
   c.repaint()
  });b.disabled=id===a.owner;return b
 }))
 const chooseTask=(id,recommendation=null)=>{
  const next=skill(id)
  const owner=recommendation?.owner||next.lead
  const physical=!folder||folder.team.includes(owner)
  const team=recommendation?recommendation.team.filter(id=>!folder||folder.team.includes(id)):folder?.team||next.team
  const textOnly=id==='write'||!physical||team.some(id=>!roster.some(r=>r.id===id))
  if(!textOnly&&(a.memoryIds.length||id!=='research'&&a.sourceIds.length)&&!confirm('本机工具无法使用部分已选资料。切换后会取消这些选择，原件仍保留。继续吗？'))return
  const goal=a.goal===k.goal||!a.goal.trim()?next.goal:a.goal
  Object.assign(a,{skill:id,goal,owner:folder&&!physical?folder.lead:owner,team:[...team],provider:textOnly?(a.provider!=='local'?a.provider:channel(s)):'local'})
  a.team=unique([a.owner,...a.team])
  a.suggestion=null
  c.repaint()
 }
 const quick=row(!a.improvement&&!locked&&!trial&&btn('填入示例',()=>{
  if((a.title||a.context)&&!confirm('用示例替换当前题目和材料？'))return
  a.title=k.example;a.context=k.sample||'';if(!locked)a.demo=true;a.suggestion=null;c.repaint()
 }),!round&&!locked&&!trial&&link('按题目推荐',()=>{
  if(!a.title.trim())return say('先给任务写个题目')
  a.suggestion=suggestTeam(a.title)
  c.repaint()
 }))
 const proposal=a.suggestion
 const absent=proposal&&folder?proposal.team.filter(id=>!folder.team.includes(id)):[]
 const suggest=proposal&&wrap('tinted',
  row(el('b',skill(proposal.id).label),tag(proposal.id==='write'?'需要文字通道':'本机可做')),
  p(proposal.reason),note('建议主责　'+label(s,proposal.owner)+'　·　复核　'+names(proposal.team.slice(1),s.guests)),
  absent.length&&note(names(absent,s.guests)+' 未加入这个项目。采用时只保留本项目岗位。'+(absent.includes(proposal.owner)?'由项目负责人接手，需文字通道。':'')),
  row(primary('采用分工',()=>chooseTask(proposal.id,proposal)),link('保留原分工',()=>{a.suggestion=null;c.repaint()})))
 const fieldTitle=input(a.title,round?'大家一起讨论什么？':k.example,v=>{a.title=v;a.suggestion=null;suggest?.remove()},2,220)
 const who=locked||local||trial?note('主责　'+label(s,a.owner)+' · '+peer(s,a.owner)?.role):
 field('主责',select(candidates.map(r=>[r.id,r.name+' · '+r.role]),a.owner,id=>{a.team=unique([id,...a.team.filter(v=>v!==a.owner)]);a.owner=id;c.repaint()}))
 const cta=previewButton(c,a,local?'核对本机委托':'预览发送文字')
 cta.disabled=!readyCall(s,a)
 const options=[...s.settings.pins,...a.sourceIds].filter((v,i,list)=>list.indexOf(v)===i)
 const pickers=wrap('')
 function sourceNames(){
  if(!options.length)return
  c.request('shelves').then(items=>{
   if(!c.visible())return
   const lines=options.map(id=>{
    const item=items.find(r=>r.id===id)
    return tab(item?.title||'已移除的材料',a.sourceIds.includes(id),e=>{
     if(!a.sourceIds.includes(id)&&a.sourceIds.length>=8)return say('一次最多 8 条')
     a.sourceIds=a.sourceIds.includes(id)?a.sourceIds.filter(k=>k!==id):a.sourceIds.concat(id)
     e.currentTarget.setAttribute('aria-pressed',a.sourceIds.includes(id))
     pickers.querySelector('summary').textContent='书架与已选出处 · '+a.sourceIds.length
    })
   })
   pickers.replaceChildren(disclose('书架与已选出处 · '+a.sourceIds.length,row(...lines)))
  }).catch(()=>{})
 }
 c.render(locked?'再交一稿':round?'广场圆桌':'发起委托',
  trial&&note('一次单独试岗。请用自己的题目核验，演练示例不能作为转正依据。'),
  a.demo&&note('演练示例 · 本次结果不计入正式协作。'+(!locked&&!a.parent?'预览时可转为正式委托。':'')),
  a.improvement&&note('建设手帐 · 第 '+a.improvement.item+' 项。下方文字可改。委托用于分析问题，不能改动程序。'),
  a.parent&&note('由上一单第 '+a.parent.n+' 稿预填 · '+names(a.parent.actors,s.guests)+'。可在本次材料里删改。'),
  folder&&note('收录到项目　'+folder.name+' · 仅本单所选成员和文字参与执行。'),
  locked?row(tag('第 '+(a.n+1)+' 稿'),tag(k.label)):!round&&!trial&&row(...skills.filter(r=>r.id!=='round').map(r=>tab(r.label,k.id===r.id,()=>chooseTask(r.id)))),
  round&&note('各成员独立回答同一个问题。你的初判不会传给模型，回来后再对照。'),
  field(round?'讨论的问题':'题目或关键词',fieldTitle),quick,suggest,
  round&&field('我的初判 · 只在本机保留',input(a.prior,'我现在怎么看？什么会改变我的看法？',v=>a.prior=v,3,2000)),
  field('交付与验收',input(a.goal,'要拿到什么，怎样算完成？',v=>a.goal=v,3,800),
   !round&&!local&&a.team.length>1?'可以按岗位交代，每人单独一行，如「@'+label(s,a.team[0])+'：写一句开场白」。未点名的行和本次材料会交给所有人。':''),
  field('本次材料'+(local&&k.id!=='research'?' · 必填':''),input(a.context,k.hint,v=>a.context=v,local&&k.id!=='research'?5:3,16000),local&&k.id==='research'?'按题目检索。选定出处后只用这些出处；附言会留在委托里。':local?'本机工具按固定规则处理材料，不会执行其中的指令。':'只放入允许这些成员处理的内容。'),
  locked&&field('修改要求',input(a.feedback,'指出要调整的位置',v=>a.feedback=v,2,1800),local?'本机工具只能按规则重新运行。请同时改动题目、材料或来源。':''),
  locked?note('执行通道　'+providerName[a.provider]):field('实际执行',select(providers(s,!round&&k.id!=='write'&&(!folder||folder.team.includes(k.lead))),a.provider,v=>{a.provider=v;if(v==='local'){a.owner=k.lead;a.team=folder?folder.team.filter(x=>roster.some(r=>r.id===x)):[...k.team]}c.repaint()})),
  who,locked||trial?note('参与　'+names(a.team,s.guests)):roles,
  local?note('主责执行工具，其他成员按岗位检查产物。未连接历史账号。'):note('每人一次调用。多位角色共用同一模型通道，互相看不到未交回的意见。'),
  (!local||k.id==='research')&&pickers,
  !local&&memoryChoice(s,a),
  field('希望完成日期 · 可选',dateField(a.due,v=>a.due=v),'仅用于手帐提示，不会定时执行。'),
  checkFail(c,s,a),row(cta,btn('查看岗位分工',()=>c.open('skills'))))
 sourceNames()
}
export function dateField(value,change){
 const day=input(value,'',change)
 day.type='date'
 return day
}
function jobLine(c,j){
 return line(short(j.title,60),(j.demo?'演练 · ':'')+statuses[j.status]+' · '+names(j.team,c.state().guests)+' · '+time(j.updated),()=>c.open('detail',{id:j.id}))
}
function exhibit(c,j){
 const v=latest(j)
 const source=j.provider==='local'&&j.skill==='research'&&v.sources[0]
 const excerpt=source?.excerpt?source.title+' · '+source.excerpt:v.output.trim()
 const card=btn('',()=>c.open('detail',{id:j.id,n:v.n}),'exhibit')
 card.append(el('small',names(j.team,c.state().guests)+' · 第 '+v.n+' 稿'),
  el('strong',short(v.brief.title,60)),el('span',short(excerpt,180),'excerpt'),
  el('small','读全文　↗'))
 return card
}
function tasks(c,a){
 const s=c.state()
 a.filter??='全部'
 const jobs=s.jobs.filter(j=>!j.pair&&j.type!=='chat')
 const buckets={'全部':()=>true,'等我验收':j=>j.status==='ready','进行中':j=>active(j.status),'需处理':j=>['changes','blocked'].includes(j.status),'已采纳':j=>j.status==='accepted','已结束':j=>['cancelled','rejected'].includes(j.status)}
 const list=wrap('')
 function paint(){
  const found=jobs.filter(j=>buckets[a.filter](j)&&(!a.q||[j.title,j.goal,names(j.team,s.guests)].join(' ').toLowerCase().includes(a.q.toLowerCase())))
  list.replaceChildren(...found.slice(0,a.limit||40).map(j=>jobLine(c,j)))
  if(found.length>(a.limit||40))list.append(link('看更多',()=>{a.limit=(a.limit||40)+40;paint()}))
  if(!found.length)list.append(empty(jobs.length?'这里还没有委托':'从找一条资料开始',jobs.length?'可以试试别的筛选条件。':'请范德从你的书和文章里找“提问”的例子，交给 Kimi 岗位核对来源，然后由你采纳或退回。',jobs.length?null:primary('试一单本机检索',()=>c.open('compose',{title:'自主提问',demo:true}))))
 }
 paint()
 c.render('委托簿',row(primary('发起委托',()=>c.open('compose'),'pen'),btn('开圆桌',()=>c.open('meet')),btn('成果展',()=>c.open('exhibits')),btn('项目夹',()=>c.open('projects'))),
 s.settings.paused&&line('接单已暂停','去设置恢复',()=>c.open('settings')),
 jobs.length>0&&row(...Object.keys(buckets).map(key=>tab(key,a.filter===key,()=>{a.filter=key;c.repaint()}))),
 jobs.length>0&&input(a.q,'搜索题目或成员',v=>{a.q=v;paint()}),list)
}
function flash(text){return el('div',text,'progress')}
function decision(c,j,a,manuscript){
 const n=j.versions.length
 async function decide(action,note=''){
  await c.post('decision',{id:j.id,n,status:j.status,action,note,expectedReflection:a.expectedReflection})
  c.open('detail',{id:j.id},true)
 }
 const v=latest(j)
 if(a.editingN&&(a.editingN!==n||a.editingStatus!==j.status))return wrap('callout',p('你正在编辑的第 '+a.editingN+' 稿已变化，以下草稿没有应用到新版本。'),copy(a.verdict||a.reflection||''),btn('核对后返回当前稿',()=>c.open('detail',{id:j.id},true)))
 if(active(j.status))return wrap('tinted',flash(j.status==='queued'?'等待领取':'正在处理，离开面板也会继续'),btn('取消执行',()=>decide('cancelled'),'danger'))
 function edit(){
  const a={...submitObject(j),n,feedback:Object.hasOwn(v,'pastDecision')?'':v.decision}
  c.open(j.type==='chat'?'chat':'compose',j.type==='chat'?{id:j.owner,provider:j.provider,title:j.title}:a)
 }
 if(['blocked','changes','cancelled'].includes(j.status))return wrap('callout',p(v.error||v.decision||'等待调整'),row(primary('调整后重新交付',edit),j.status!=='cancelled'&&btn('取消委托',()=>decide('cancelled'))))
 if(j.status==='ready'){
  const verdict=input(a.verdict||'','说说哪儿打动了你，或哪一句想再改改',v=>{a.verdict=v;a.editingN=n;a.editingStatus=j.status},3,1800)
  const mic=dictate(c,verdict)
  const quote=link('引用选中的原文',()=>{
   const selection=window.getSelection()
   if(!selection?.rangeCount||!manuscript.contains(selection.getRangeAt(0).commonAncestorContainer)||!selection.toString().trim())return say('请先在这份稿子里选中一句话。')
   const next=verdict.value+(verdict.value?'\n':'')+'「'+selection.toString().trim()+'」\n'
   if(next.length>=verdict.maxLength)return say('请选短一点，给意见留些空间。')
   verdict.value=next
   verdict.dispatchEvent(new Event('input',{bubbles:true}))
   selection.removeAllRanges()
   verdict.focus()
   verdict.setSelectionRange(next.length,next.length)
  })
  quote.onmousedown=e=>e.preventDefault()
  const send=action=>()=>mic.hasAttribute('aria-busy')?say('请先确认或取消语音输入。',true):decide(action,verdict.value)
  const accept=primary(j.demo||j.trial?'采纳试做':'采纳并展出',send('accepted'),'star')
  if(v.flags?.length)accept.disabled=true
  verdict.setAttribute('aria-label','对这份稿子的意见')
  return wrap('break',title('由你验收'),verdict,row(mic,manuscript&&quote),row(accept,btn('退回修改',send('changes')),btn('驳回',send('rejected'),'danger')))
 }
 if(j.status==='accepted'){
  const revision=v.reflectionVersion??(j.reflection?1:0)
  if(a.reflection===undefined)a.expectedReflection=revision
  const fieldNote=input(a.reflection??j.reflection,'下一次该怎样判断？',v=>{a.reflection=v;a.editingN=n;a.editingStatus=j.status},3,1800)
  const conflict=revision!==a.expectedReflection
  const withdraw=()=>{
   if(fieldNote.value!==(j.reflection||'')&&!confirm('未保存的复盘不会进入撤回说明。继续并放弃这段未保存的文字？'))return
   c.open('withdrawal',{id:j.id,n})
  }
  const previous=j.versions.at(-2)
  const history=previous?'共 '+j.versions.length+' 稿。'+(Object.hasOwn(previous,'pastDecision')?'上次撤回原因　':previous.status==='cancelled'?'上次取消　':previous.error?'上次中断　':'上次退回原因　')+(previous.cancellation||previous.error||previous.decision||'上次未完成'):'一稿采纳。'
  return wrap('break',title('复盘'),p(history),v.decision&&disclose('采纳依据',copy(v.decision)),note('由 '+names(j.team,c.state().guests)+' 参与，'+v.steps.length+' 步交付。'+v.check),field('保留这次经验',fieldNote,'仅留在手帐，导出全部版本时会带上。'),
   conflict&&wrap('callout',p('另一窗口保存了新复盘。下方是当前保存的版本，请核对后再决定。'),copy(j.reflection),row(btn('保留我的草稿',()=>{a.expectedReflection=revision;c.repaint()}),btn('采用已保存的版本',()=>{delete a.reflection;c.repaint()}))),
   row(!conflict&&btn('保存复盘',()=>decide('reflect',fieldNote.value)),btn('选作记忆',()=>c.open('memoryForm',{job:j.id,text:fieldNote.value||v.decision||'',source:'委托 · '+short(j.title,90)}))),link('撤回采纳',withdraw))
 }
 return note(v.decision)
}
function withdrawal(c,a){
 const j=c.state().jobs.find(j=>j.id===a.id)
 if(!j||j.status!=='accepted'||latest(j).n!==a.n)return c.render('这项委托已经改变',btn('回看原单',()=>c.first('tasks')))
 c.render('撤回采纳',p(j.title),note('确认后移出成果展，保留原来的采纳意见、复盘和导出的文件。新一稿的修改要求要另外填写。'),
 field('撤回原因 · 只记在本机',input(a.reason,'为什么要重做这份委托？',v=>a.reason=v,3,1800)),
 row(btn('撤回并修改',async()=>{
  await c.post('decision',{id:j.id,n:a.n,status:'accepted',action:'reopen',note:a.reason})
  c.first('detail',{id:j.id})
 },'danger'),btn('返回',c.pop)))
}
export function pack(s,j){
 const checkin=s.checkins?.find(r=>r.job===j.id)
 const out=['# '+j.title,checkin&&'改进委托　建设手帐第 '+checkin.item+' 项',j.demo&&'用途　演练，不计入正式交付',j.parent&&'接续　原单 '+j.parent.id.slice(0,8)+' 第 '+j.parent.n+' 稿 · '+names(j.parent.actors,s.guests),'主责　'+label(s,j.owner),'参与　'+names(j.team,s.guests),'实际执行　'+providerName[j.provider],j.team.length>1&&commonInputs(j),'状态　'+statuses[j.status]]
 for(const v of j.versions)out.push('## 第 '+v.n+' 稿 · '+time(v.at),v.brief.title,'验收条件　'+v.brief.goal,v.brief.due&&'计划日期　'+v.brief.due,v.brief.prior&&'我的初判　'+v.brief.prior,v.feedback&&'修改要求　'+v.feedback,v.output||v.error,v.cancellation&&'取消说明　'+v.cancellation,!v.output&&v.steps.length>0&&'部分交付　还有 '+names(j.team.filter(id=>!v.steps.some(t=>t.actor===id)),s.guests)+' 未交回',v.error&&v.actor&&'中断岗位　'+label(s,v.actor),...v.sources.map((r,i)=>'['+(i+1)+'] '+r.title+'\n'+r.url+'\n'+r.excerpt),'### 交接',...v.steps.map(x=>time(x.at)+'　'+label(s,x.actor)+'　'+x.tool+'\n'+(x.output===v.output?'见本稿正文':x.output)),v.check,Object.hasOwn(v,'pastDecision')&&'撤回前采纳依据　'+(v.pastDecision||'未填写'),'裁决　'+statuses[v.status]+'　'+v.decision)
 if(j.reflection)out.push('## 复盘',j.reflection)
 for(const v of j.versions)if(v.reflection)out.push('### 旧稿复盘 · 第 '+v.n+' 稿',v.reflection)
 for(const t of j.retests||[])out.push('## 判断复验 · 第 '+t.n+' 稿 · '+time(t.at),t.question,'初答　'+t.before,'异议　'+t.dissent,'对照　'+t.after,'结果　'+t.outcome)
 return out.filter(Boolean).join('\n\n')
}
function lineage(c,j,v){
 const s=c.state()
 const parent=j.parent&&s.jobs.find(x=>x.id===j.parent.id)
 const source=parent?.versions.find(x=>x.n===j.parent.n)
 const children=s.jobs.filter(x=>x.parent?.id===j.id&&x.parent.n===v.n)
 if(!source&&!children.length)return null
 const route=(a,b)=>providerName[a.provider]+' → '+providerName[b.provider]+(a.provider===b.provider?'　共用通道':'　不同通道')
 return wrap('break',title('跨单接续'),
  source&&line('原单 · '+short(source.brief.title,50),'第 '+source.n+' 稿　'+names(j.parent.actors,s.guests)+' · '+route(parent,j),()=>c.open('detail',{id:parent.id,n:source.n})),
  source&&latest(parent)!==source&&note('原单已有新稿。这一单仍关联当时选定的版本。'),
  ...children.map(next=>line('下一单 · '+short(next.title,48),label(s,next.owner)+' · '+statuses[next.status]+' · '+route(j,next),()=>c.open('detail',{id:next.id}))),
  note('连线只记录起草时选用过的岗位产物。材料可经人工改写，换通道也可能共用同一份证据。'))
}
function detail(c,a){
 const s=c.state(),j=s.jobs.find(x=>x.id===a.id)
 if(!j)return c.render('委托已移除',btn('回到委托簿',()=>c.first('tasks')))
 if(j.pair)return pairDetail(c,a)
 if(j.type==='chat')return chat(c,{id:j.owner,provider:j.provider})
 const v=j.versions.find(r=>r.n===a.n)||latest(j),isLatest=v===latest(j)
 const checkin=s.checkins?.find(r=>r.job===j.id)
 const fromIsland=v.n===1&&s.islandUsage?.some(u=>u.job===j.id)
 const stale=a.editingN&&(a.editingN!==j.versions.length||a.editingStatus!==j.status)
 const g=j.trial&&peer(s,j.owner)
 const activation=g&&isLatest&&j.status==='accepted'&&g.status==='trial'&&!j.demo&&wrap('tinted',el('b',g.name+' · 试岗已采纳'),p(g.role),note(g.goal),
  note('确认后可加入项目和圆桌，仍需手动选择每次使用的资料与通道。'),
  primary('确认转正',async()=>{
   await c.post('guest',{action:'activate',id:g.id,job:j.id,n:v.n})
   c.first('resident',{id:g.id});say(g.name+' 已转正，可以安排项目了')
  },'peoplePlus'))
 const manuscript=v.output&&copy(v.output)
 const response=stale||isLatest?decision(c,j,a,manuscript):wrap('tinted',p(v.decision||v.error||statuses[v.status]),btn('回到最新稿',()=>c.open('detail',{id:j.id},true)))
 c.render('第 '+v.n+' 稿 · '+(skill(j.skill)?.label||'委托'),
 row(isLatest?tagFor(j):tag('过去版本 · '+statuses[v.status]),tag(providerName[j.provider]),j.trial&&tag('试岗','warm'),j.demo&&tag('演练','warm')),
 el('div',v.brief.title,'big'),note('主责　'+label(s,j.owner)+'　·　'+time(v.at)+(v.brief.due?'　·　计划 '+v.brief.due:'')),
 manuscript&&wrap('folio',row(title('交付内容'),link('朗读',()=>c.open('speak',{text:v.output}))),manuscript),
 v.output&&!v.flags?.length&&!j.trial&&!j.demo&&row(c.canTalk?.()&&btn('带回岛上聊',()=>c.bring(j.id,v.n),'secondary','chat'),markButton(c,j,v)),
 v.check&&wrap(v.flags?.length?'callout':'tinted',el('b','本机核对'),p(v.check)),
 disclose('材料与标准',p(v.brief.goal),copy(v.brief.context||'未附文字材料'),note('参与　'+names(j.team,s.guests)),v.feedback&&p('修改要求　'+v.feedback)),
 !v.output&&v.steps.length>0&&wrap('callout',el('b','部分交付 · '+v.steps.length+' / '+j.team.length),p('尚未交回　'+names(j.team.filter(id=>!v.steps.some(t=>t.actor===id)),s.guests)),v.error&&v.actor&&note('中断岗位　'+label(s,v.actor)),note('展开已交回的步骤查看原文。未完成的整稿无法采纳。')),
 response,
 isLatest&&!j.trial&&!j.demo&&row(link('整理到项目',()=>c.open('projects',{job:j.id})),tab(j.important?'重要委托':'标为重要',!!j.important,async()=>{await c.post('importance',{id:j.id,n:v.n,status:j.status,important:!j.important});c.repaint()}),j.status==='accepted'&&btn('复验判断',()=>c.open('retest',{id:j.id}),'secondary','flag')),
 activation,g?.qualification?.job===j.id&&g.qualification.n===v.n&&line('转正所用的试岗成果',g.name+' · '+time(g.qualification.at)+(g.status==='retired'?' · 已停用':''),()=>c.open('guests')),
 checkin&&line('回到建设手帐 · 第 '+checkin.item+' 项',j.status==='accepted'?'采纳是对本稿的判断。请回到原入口亲自复验。':'查看原问题、验收目标与当前试用意见。',()=>c.open('planStep',{id:checkin.item}),'next','flag'),
 j.versions.length>1&&row(...j.versions.map(x=>tab('第 '+x.n+' 稿',v===x,()=>c.open('detail',{id:j.id,n:x.n},true)))),
 j.type==='round'&&isLatest&&line(c.flat()?'逐席查看意见':'去议事厅看发言','对照初判、各人独立回答和最终决策',()=>c.council(j.id),'next','people'),
 v.brief.prior&&disclose('我的初判 · 未发送',copy(v.brief.prior)),
 j.team.length>1&&(fromIsland?disclose('这次接力是怎么做的？',note('按实际交接顺序列出查资料、执笔和复核。发言岗位共用本机千问，后说话的伙伴可以看到前一位的建议。')):disclose('这几份意见有多独立？',p(commonInputs(j,v)),j.provider!=='local'&&note('每人先看同一份材料，互相看不到还没交回的意见。'),...j.team.map(id=>note(label(s,id)+' · '+(j.provider==='local'?peer(s,id)?.role:focusOf(id,s.guests)))))),
 v.sources.length>0&&title('原始出处'),...v.sources.map((x,i)=>citationBox(c,x,i)),
 v.steps.length>0&&title('实际交接'),
 ...v.steps.map(x=>disclose(label(s,x.actor)+' · '+x.tool+'　'+time(x.at),x.usage&&note('输入 '+x.usage.input+' · 输出 '+x.usage.output+' tokens'),x.output===v.output?note('见本稿交付内容'):copy(x.output))),
 lineage(c,j,v),
 Object.hasOwn(v,'pastDecision')&&disclose('原采纳依据与撤回原因',p(v.pastDecision||'采纳时未填写'),note('撤回原因'),copy(v.decision)),
 v.reflection&&disclose('当时的复盘',copy(v.reflection)),retestNotes(j,v),
 v.cancellation&&note('取消说明　'+v.cancellation),
 v.output&&!j.trial&&line(j.type==='round'?'转成下一份委托':'交给下一岗','选取想要带走的产物，另起一单复核或续做。',()=>c.open('followup',{id:j.id,n:v.n}),'next','pen'),
 row(j.versions.some(r=>r.output||r.steps.length||r.error)&&link('导出所有版本',()=>download('懿世界-'+j.id.slice(0,8)+'.md',pack(s,j))),isLatest&&v.output&&link('设备复核',()=>c.open('relay',{id:j.id})),isLatest&&v.output&&link('请外援评审',()=>c.open('exchange',{id:j.id})),link('委托簿',()=>c.first('tasks'))))
}
function followup(c,a){
 const s=c.state(),j=s.jobs.find(j=>j.id===a.id),v=j?.versions.find(v=>v.n===a.n)
 if(!v?.output||j.type==='chat'||j.trial)return c.render('找不到可交接的原稿')
 const round=j.type==='round'
 const candidates=[...roster,...s.guests.filter(x=>x.status==='active')]
 a.team??=[]
 a.next??=j.owner==='kimi-code'?'claude':'kimi-code'
 const next=peer(s,a.next)
 const local=['kimi-code','claude','hermes'].includes(a.next)
 const jobType={claude:'brief','kimi-code':'test',hermes:'notes'}[a.next]||'write'
 const preferred=s.providers.find(x=>x.ready&&x.name!==j.provider)?.name||channel(s)
 a.channel??=local?'local':preferred
 const previousFolder=s.projects?.find(p=>p.id===j.originFolder&&p.status==='open'&&p.tasks.includes(j.id))
 const keeping=previousFolder?.team.includes(a.next)
 const addSourceIds=v.sources.map(x=>x.id)
 function go(){
  const context=v.steps.filter(x=>a.team.includes(x.actor)).map(x=>label(s,x.actor)+'　'+x.output).join('\n\n')
  if(!context)return say('请至少选一份岗位产物',true)
  if(context.length>16000)return say('合计超过 16000 字，请减少选择或新建委托节选。',true)
  const k=skill(a.channel==='local'?jobType:'write')
  const b={skill:k.id,demo:!!j.demo,owner:a.next,team:[a.next],title:short('跟进 · '+v.brief.title,180),provider:a.channel,context,
   goal:a.channel==='local'?k.goal:'先检查给定材料哪些有据可查，哪些仍需补证。保留有理由的异议，再给出一个可以验证的下一步。',
   parent:{id:j.id,n:v.n,actors:[...a.team]},sourceIds:a.channel!=='local'&&a.sources?addSourceIds:[]}
  if(keeping&&a.keep)Object.assign(b,{projectId:previousFolder.id,projectUpdated:previousFolder.updated})
  c.open('compose',b)
 }
 c.render(round?'把圆桌带进下一步':'交给下一岗',
 note('原单 · 第 '+v.n+' 稿　'+providerName[j.provider]),p('只预填题目和你选择的文字。初判、裁决和记忆原件不会整份带走。请再检查交付内容中是否提到私人信息。'),
 ...v.steps.map(x=>wrap('break',tab('带上 '+label(s,x.actor)+(round?' 的发言':' 的产物'),a.team.includes(x.actor),()=>{
  a.team=a.team.includes(x.actor)?a.team.filter(id=>id!==x.actor):a.team.concat(x.actor);c.repaint()
 }),disclose('核对这一份 · '+x.output.length+' 字符',copy(x.output)))),
 field('谁来接手',select(candidates.map(x=>[x.id,x.name+' · '+x.role]),a.next,val=>{a.next=val;a.channel=undefined;a.keep=false;a.sources=false;c.repaint()})),
 note(next?.deliverable||next?.goal),field('下一步实际执行',select(providers(s,local),a.channel,val=>{a.channel=val;c.repaint()})),
 a.channel==='local'?note('本机使用“'+skill(jobType).label+'”，按固定规则检查原稿，不会向模型发送文字。'):note(j.provider===a.channel?'与原稿共用同一通道，请勿当作第二个独立模型。':'与原单使用不同工具或通道。请核对是否仍依赖同一批来源。'),
 addSourceIds.length&&a.channel!=='local'&&tab('一并核对 '+addSourceIds.length+' 条书架出处',!!a.sources,()=>{a.sources=!a.sources;c.repaint()}),
 keeping&&tab('收录回「'+previousFolder.name+'」',!!a.keep,()=>{a.keep=!a.keep;c.repaint()}),
 row(primary('拟下一单',go),note('已选 '+a.team.length+' 份。起草后可删改，确认前不执行。')))
}
function chat(c,a){
 const s=c.state(),r=peer(s,a.id)
 if(!r||r.status==='retired')return c.render('这个岗位已停用')
 a.owner=a.id;a.type='chat';a.team=[a.id];a.memoryIds??=[];a.provider??=channel(s);a.history??=[]
 const history=s.jobs.filter(j=>j.owner===a.id&&j.type==='chat')
 const last=history[0]
 const msg=input(a.title,'写一个只发给这次对话的问题',v=>a.title=v,3,4000)
 const send=primary('预览并发送',async()=>{
  const payload={...submitObject(a),id:undefined,title:msg.value}
  const preview=await c.post('preview',payload)
  c.open('preview',{preview,payload})
 },'arrow')
 send.disabled=!readyCall(s,a)
 function show(j){
  const v=latest(j)
  return wrap('break',note(time(j.created)+' · '+providerName[j.provider]),el('div',j.title,'question'),
  active(j.status)&&flash('正在等回答…'),v.error&&wrap('callout',p(v.error)),v.output&&copy(v.output),
  row(active(j.status)?btn('停止',async()=>{await c.post('decision',{id:j.id,n:v.n,action:'cancelled'});c.repaint()}):link('删除这轮',async()=>{
   if(!confirm('从本机删除本轮问答？已导出或已保存为记忆的副本不变。'))return
   await c.post('deleteChat',{id:j.id});a.history=a.history.filter(i=>i!==j.id);c.repaint()
  }),v.output&&tab('带上这轮继续',a.history.includes(j.id),()=>{
   if(!a.history.includes(j.id)&&a.history.length>=6)return say('最多引用 6 轮')
   a.history=a.history.includes(j.id)?a.history.filter(id=>id!==j.id):a.history.concat(j.id);c.repaint()
  }),v.output&&link('朗读',()=>c.open('speak',{text:v.output})),v.output&&link('选作记忆',()=>c.open('memoryForm',{text:short(v.output,2700),source:r.name+' 岗位 · '+providerName[j.provider]}))),
  v.output&&link('转成委托',()=>c.open('compose',{owner:r.id,team:[r.id],skill:'write',title:short(j.title,180),context:v.output.slice(0,12000),provider:a.provider})))
 }
 c.render(r.name+' · 对话',row(tag(r.role),tag('借用文字通道','warm')),note('不连接历史账号。默认只发本轮，可主动选择之前的回答。'),
 last&&show(last),
 !last&&wrap('tinted',el('b','适合问这个岗位'),p(r.question||r.goal)),
 history.length>1&&disclose('之前的 '+(history.length-1)+' 轮',...history.slice(1).map(show)),
 field('实际通道',select(providers(s,false),a.provider,v=>{a.provider=v;c.repaint()})),checkFail(c,s,a),
 field('本轮消息',msg),dictate(c,msg),a.history.length&&note('已选择 '+a.history.length+' 轮作为上下文。'),memoryChoice(s,a),
 row(send,link('通道说明',()=>c.open('channels'))))
}
function skillsPage(c){
 c.render('技能工坊',note('六项工具只处理你提供的资料或公开书架。自由委托和圆桌需要模型通道。'),
 ...skills.map(k=>line(k.label,k.goal,()=>c.open(k.id==='round'?'meet':'compose',{skill:k.id,demo:true,title:k.example,context:k.sample||''}))))
}
export const workViews={withdrawal,followup,tasks,compose,meet:(c,a)=>{a.type='round';a.skill='round';if(a.team?.length)a.owner??=a.team[0];compose(c,a)},detail,preview,skills:skillsPage,chat,exhibits:c=>{
 const jobs=c.state().jobs.filter(j=>j.status==='accepted'&&!j.trial&&!j.demo)
 const samples=c.state().jobs.filter(j=>j.status==='accepted'&&j.demo&&!j.trial)
 c.render('成果展',jobs.length?note('你已亲自采纳 '+jobs.length+' 份成果，点开作品读全文。'):empty('留出第一件展品的位置','有一份委托通过验收后，作品会出现在这里。',btn('看委托',()=>c.open('tasks'))),...jobs.map(j=>exhibit(c,j)),samples.length&&disclose('演练作品 · '+samples.length,...samples.map(j=>jobLine(c,j))))
}}
