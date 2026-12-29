import {createConversation} from './conversation.js'
import {archipelagoViews,createArchipelago} from './archipelago.js'
import {stopDictation} from './dictate.js'
import {comparisonViews} from './comparison.js'
import {visitor} from '../visit/host.js'
import {buildViews} from './buildboard.js'
import {trails} from '../trails/view.js'
import {projectViews} from '../projects/view.js'
import {deskViews,station} from '../projects/worktable.js'
import {activityViews,activity} from './activity.js'
import {relayViews} from './relay.js'
import {councilViews} from './council.js'
import {agendaOf} from '../world/routines.js'
import {retest,evaluations} from './practice.js'
import {progress} from '../progress/view.js'
import {exchange} from '../exchange/view.js'
import {stopReading,audioChanged} from './sound.js'
import {$,icon,el,btn,primary,wrap,say,error,safely,link,row,note,line,time,tag} from './dom.js'
import {roster,rooms,active,latest,dayKey} from '../shared/catalog.js'
import {createWorld,climate} from '../world/engine.js'
import {peopleViews} from './people.js'
import {workViews} from './work.js'
import {plazaBrief,present} from './plaza-brief.js'
import {knowledgeViews} from './knowledge.js'
import {extras} from './extras.js'
const routes={visitor,plazaBrief,...archipelagoViews,...comparisonViews,...buildViews,...projectViews,...deskViews,...activityViews,trails,...relayViews,...councilViews,progress,retest,evaluations,exchange,...peopleViews,...workViews,...knowledgeViews,...extras}
const keyIn=location.hash.slice(1)
if(keyIn)history.replaceState(null,'','/')
let session=keyIn||''
try{session=session||localStorage.getItem('yiverse-access')||''}catch{}
async function request(route,body,{signal}={}){
 let response
 try{response=await fetch('/api/'+route,{cache:'no-store',signal,keepalive:route==='island-forget',method:body?'POST':'GET',headers:{'x-isle-key':session,...(body?{'content-type':'application/json'}:{})},body:body&&JSON.stringify(body)})}
 catch{throw new Error('连不上风铃岛，请双击“启动懿世界”再试。')}
 if(['voice','device-kit'].includes(route)&&response.ok)return response.blob()
 const data=await response.json()
 if(!response.ok)throw new Error(data.error||'未完成操作，请重试')
 return data
}
async function talkRequest(body,signal,receive){
 const res=await fetch('/api/island-talk',{method:'POST',cache:'no-store',signal,headers:{'x-isle-key':session,'content-type':'application/json'},body:JSON.stringify(body)})
 if(!res.ok)throw new Error((await res.json()).error||'对话没有开始')
 const reader=res.body.getReader(),decoder=new TextDecoder()
 let rest=''
 try{
  for(;;){
   const {value,done}=await reader.read()
   if(done)break
   rest+=decoder.decode(value,{stream:true})
   const parts=rest.split('\n');rest=parts.pop()
   for(const line of parts){
    if(!line)continue
    const e=JSON.parse(line)
    if(e.kind==='error')throw new Error(e.message)
    if(e.kind==='answer')return e.result
    receive(e)
   }
  }
  throw new Error('没有收到完整的回答。岛上对话不会自动重发。')
 }finally{reader.cancel().catch(()=>{})}
}
let dialog
let state,world,stack=[],current=null,flat=false,refreshing=false,ready=false,room='',near=-1,seenStamp=new Set(),connection=true,hasWorld=false
let returnFocus=null,waitingForEdit=null,lastDay=dayKey()
function mobilePanel(){
 const active=current&&(current.key==='plazaBrief'||matchMedia('(max-width:880px)').matches)
 $('view').inert=!!active||!!dialog?.visible
 if(active){
  $('panel').setAttribute('role','dialog')
  $('panel').setAttribute('aria-modal','true')
  $('panel').setAttribute('aria-labelledby','title')
 }else{
  $('panel').removeAttribute('role')
  $('panel').removeAttribute('aria-modal')
  $('panel').removeAttribute('aria-labelledby')
 }
}
const titles={...Object.fromEntries(rooms.map((key,i)=>[key,roster[i].home])),home:'我的家',council:'议事厅',reading:'问津岛',makers:'工匠岛',memories:'拾光岛'}
const setLocation=key=>{
 if(key!=='frontier')ctx.coast.stop()
 room=key
 $('location').textContent=titles[key]||'风铃岛'
 $('leave').hidden=!room
 $('leave').textContent=['reading','makers','memories'].includes(room)?'返航':'出门'
 $('camera').hidden=flat||!!room
 $('tips').lastElementChild.textContent=room==='council'?'点成员查看发言':room?'点气泡或物件互动':'点地面走动，点名字拜访'
 interaction()
}
function data(next){
 if(state&&state.revision>next.revision)return
 state=next
 dialog?.update()
 audioChanged(next.settings)
 if(state.queueFault){$('fault').hidden=false;$('fault').textContent=state.queueFault}
 else $('fault').hidden=true
 const before=world?.party?.join()
 world?.config(state)
 ctx.coast?.sync()
 if(before!==world?.party?.join()||near>=0)interaction()
 const news=messages(state).length
 if(news)$('news').dataset.count=news>99?'99+':news
 else delete $('news').dataset.count
 const needs=state.jobs.filter(j=>!j.pair&&j.type!=='chat'&&['blocked','ready'].includes(j.status)).length
 if(needs)$('tasks').dataset.count=needs
 else delete $('tasks').dataset.count
 clock()
}
function messages(s){return s.events.filter(e=>['blocked','ready','started','changes'].includes(e.kind)&&!s.read.includes(e.id)&&s.jobs.some(j=>j.id===e.ref))}
async function post(path,body={}){
 const reply=await request(path,body);data(reply.state);return reply.result
}
function bind(id,fn){const n=$(id);n.onclick=e=>safely(n,fn,e)}
function dismiss(){
 if($('panel').hidden)return
 stopReading();stopDictation();current=null;stack=[];$('panel').hidden=true;world?.setPanel(false);interaction()
 waitingForEdit=null;mobilePanel()
 if(returnFocus?.isConnected&&returnFocus.offsetWidth>0)returnFocus.focus({preventScroll:true})
 returnFocus=null
}
function pop(){
 if(!stack.length)return dismiss()
 const last=stack.pop()
 current=last
 paint(last.top)
}
function open(key,params={},replace=false){
 if(dialog?.visible)dialog.close()
 if(key==='plazaBrief'&&!$('toast').classList.contains('warn'))$('toast').hidden=true
 if(!routes[key])return say('这个入口暂时无法打开',true)
 if(!replace&&current){current.top=$('sheet').scrollTop;stack.push(current);if(stack.length>30)stack.shift()}
 if(!current)returnFocus=document.activeElement?.closest('#view button')
 current={key,params,top:0}
 interaction()
 paint()
}
function first(key,params={}){stack=[];open(key,params,true)}
function repaint(){if(current)paint($('sheet').scrollTop)}
function paint(top=0){
 if(!current)return
 stopReading();stopDictation()
 const view=current
 const {key,params}=view
 const panel=$('panel'),sheet=$('sheet')
 waitingForEdit=null;$('updates').hidden=true
 panel.hidden=false;mobilePanel();panel.dataset.page=key;$('title').textContent='懿世界';$('back').hidden=!stack.length
 sheet.replaceChildren()
 world?.setPanel(true,['resident','chat'].includes(key)?params.id:undefined)
 const render=(title,...nodes)=>{
  if(view!==current)return
  $('title').textContent=title;sheet.replaceChildren(...nodes.filter(Boolean));sheet.scrollTop=top
 }
 const handle=e=>{if(view===current)render('需要再试一次',note(e.message),primary('重试',repaint))}
 try{
  const task=routes[key]({...ctx,render,visible:()=>view===current},params)
  if(task?.catch)task.catch(handle)
 }catch(e){console.warn(e.message);handle(e)}
 if(document.activeElement?.tagName==='BODY'||!top&&!panel.contains(document.activeElement))$('title').focus({preventScroll:true})
}
function setting(values){return post('settings',{values})}
let meeting
function invite(ids,projectId){
 if(!world||flat||ids.some(id=>!activity(state).members.has(id)))return
 meeting={team:[...ids],projectId,draft:''}
 world.gather(ids,true)
 interaction()
}
function interaction(){
 const n=$('interaction')
 n.replaceChildren();n.hidden=true
 if(room||flat||current)return
 const party=(world?.party||[]).map(k=>Number.isInteger(k)?roster[k]?.id:state.guests.find(g=>g.id===k&&g.status==='active')?.id).filter(Boolean)
 if(present(ctx,meeting))n.append(btn('当面交代',()=>first('plazaBrief',meeting),'','chat'))
 if(party.length>=2)n.append(btn('开始圆桌',()=>{
  const saved=state.settings.team
  const same=saved.length===party.length&&saved.every(id=>party.includes(id))
  open('meet',{team:same?[...saved]:party})
 },'','people'))
 else if(party.length===1)n.append(btn('查看伙伴',()=>first('resident',{id:party[0]}),'','people'))
 else if(near>=0){
  const id=roster[near].id
  n.append(btn('和 '+roster[near].name+' 聊聊',()=>visit(near),'','chat'))
  const item=activity(state).members.get(id)?.items[0]
  if(item&&['running','ready','blocked','changes','queued'].includes(item.status))n.append(btn('看工作',()=>first('onDuty',{id}),'','paper'))
 }
 else if(world?.companion>=0)n.append(btn('去栈桥看海',()=>world.sail(),'','boat'))
 if(world?.visiting)n.append(btn('道别',()=>{meeting=null;world.gather([]);interaction()},'','back'))
 n.hidden=!n.childElementCount
}
function visit(i){
 if(i<0||i>5)return
 if(world&&!flat)world.visit(i)
 else event('resident',i)
}
function council(id=null){
 dismiss()
 if(!world||flat)return first('councilRecords',{id})
 world.agenda(id)
}
function roomOpen(key){
 if(key==='council')return council()
 dismiss()
 if(!world||flat)return first('flatRoom',{key})
 world.enter(key)
}
function building(i){
 if(!world||flat)return roomOpen(i===6?'home':rooms[i])
 world.goBuilding(i)
}
function loadingDone(){
 if(!ready){$('start').hidden=true;ready=true}
}
function event(type,value){
 if(type==='notice')return say(value)
 if(type==='ready'){hasWorld=true;loadingDone();return}
 if(type==='fallback'){
  world=null;flat=true;$('fallback').hidden=false;$('scene').hidden=true;$('camera').hidden=true
  $('flat').hidden=false;$('labels').replaceChildren();setLocation('');loadingDone();return
 }
 if(type==='resident'){
  const id=roster[value].id
  if(dialog?.enabled&&!current)dialog.open(id)
  else first('resident',{id})
  if(!state.settings.visited.includes(id)){
   const visited=[...state.settings.visited,id]
   setting({visited}).then(()=>{
    const text=visited.length===6?'六枚岛民印记收齐了':'获得 '+roster[value].name+' 的印记 · '+visited.length+' / 6'
    if(dialog?.visible)dialog.onReturn(text)
    else say(text)
   }).catch(error)
  }
 }
 if(type==='stamp'){
  const id=roster[value].id
  if(seenStamp.has(id))return
  seenStamp.add(id)
  setting({stamps:[...state.settings.stamps,id]}).then(()=>say('和 '+roster[value].name+' 看海 · 码头纪念章')).catch(e=>{error(e);seenStamp.delete(id)})
 }
 if(type==='near'){near=value;interaction()}
 if(type==='room')setLocation(value)
 if(type==='action'){
  const id=world?.agendaId
  if(room==='frontier'&&value.startsWith('plot:'))return ctx.coast.select(value.slice(5))
  if(room==='frontier'&&value.startsWith('host:'))return ctx.coast.greet(value.slice(5))
  if(value.startsWith('plaza-guest-')){
   const guestId=value.slice('plaza-guest-'.length)
   if(!room&&world?.party.includes(guestId)&&state.guests.some(g=>g.id===guestId&&g.status==='active'))first('resident',{id:guestId})
  }else if(value.startsWith('guest-seat-')){
   const guestId=value.slice('guest-seat-'.length)
   const team=agendaOf(state,id)?.team||state.settings.team
   if(team.includes(guestId)&&state.guests.some(g=>g.id===guestId))first('seat',{id:guestId,job:id})
  }else if(value.startsWith('seat-')){
   const r=roster[Number(value.slice(5))]
   if(r)first('seat',{id:r.id,job:id})
  }else if(value==='meet'&&room==='council'){
   const team=(agendaOf(state,id)?.team||state.settings.team).filter(key=>!state.guests.some(g=>g.id===key&&g.status!=='active'))
   first('meet',team.length?{team:[...team]}:{})
  }else first(value)
 }
 if(type==='view')$('mode').title={island:'全岛',follow:'跟随',first:'第一人称'}[value]
 if(type==='dismiss')dismiss()
}
const ctx={
 state:()=>state,world:()=>world,room:()=>room,flat:()=>flat,
 station:id=>station(ctx,id),
 open,first,repaint,pop,dismiss,request,post,setting,visit,roomOpen,building,
 talkRequest,dialogue:()=>dialog,talk:id=>dialog.open(id),bring:(id,n)=>dialog.bring(id,n),canTalk:()=>dialog?.enabled,sync:async()=>data(await request('state')),
 messages:()=>messages(state),interaction,invite,titles,council,agendaId:()=>world?.agendaId
}
function clock(){
 const d=new Date(),m=climate(state.settings,d)
 $('time').textContent=d.toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit',hour12:false})
 $('climate').firstChild.replaceChildren(icon(m.night?'moon':'sun'))
}
let revisionTimer,revisionRead,suspended=false
function pauseRefresh(){
 suspended=true
 clearTimeout(revisionTimer)
 revisionRead?.abort()
}
function resumeRefresh(){
 if(document.hidden)return
 suspended=false
 refresh()
}
async function refresh(){
 clearTimeout(revisionTimer)
 if(!state||refreshing||document.hidden||suspended)return
 refreshing=true
 revisionRead=new AbortController()
 const {signal}=revisionRead
 const started=performance.now(),after=state.revision
 let changed=false
 try{
  const ver=await request('revision?after='+after,null,{signal})
  changed=ver.revision>after
  // A notification can arrive just before this window's own action
  // response, or during reload. Coalesce it before reading the journal.
  if(changed)await new Promise(resolve=>setTimeout(resolve,45))
  if(signal.aborted||document.hidden)return
  if(!connection){say('风铃岛已重新连接');connection=true}
  const newDay=!!ver.day&&ver.day!==lastDay
  const checking=state.providers.some(p=>p.checking)
  if(!checking&&!newDay&&ver.revision<=state.revision&&ver.queueFault===state.queueFault)return
  const fresh=await request('state',null,{signal})
  if(signal.aborted||document.hidden)return
  const settled=checking&&!fresh.providers.some(p=>p.checking)
  if(!settled&&!newDay&&fresh.revision<=state.revision&&fresh.queueFault===state.queueFault)return
  lastDay=ver.day||dayKey()
  const prior=state
  data(fresh)
  const incoming=state.jobs.find(j=>['ready','blocked'].includes(j.status)&&!prior.jobs.some(a=>a.id===j.id&&a.status===j.status&&a.updated===j.updated))
  if(incoming&&!state.settings.quiet&&!dialog?.visible)say(incoming.status==='blocked'?'有一件事需要你处理':incoming.type==='chat'?'收到新的回答':'有一份新稿等你验收')
  if(current&&['tasks','detail','news','chat','resident','timeline','exhibits','councilRecords','seat','network','project','projects','more','settings','channels','progress','evaluations','pairDetail','comparisons','atlas','chartPage','seaside','seaChart','activity','onDuty','bookmarks','desk'].includes(current.key)&&!current.params.editing){
   if(document.activeElement?.closest('textarea,input,select')||$('sheet').querySelector('[aria-busy=true]')){
    waitingForEdit=current;$('updates').hidden=false
   }else repaint()
  }
 }catch(e){if(!signal.aborted&&connection){say('岛屿服务已断开，请重新启动懿世界。',true);connection=false}}
 finally{
  refreshing=false;revisionRead=null
  // Fast handoffs can finish between fixed polls. Wake on a committed
  // revision and coalesce a burst, retaining the previous idle request rate.
  const delay=signal.aborted?0:!connection?1350:changed?25:Math.max(50,1350-(performance.now()-started))
  if(!suspended&&!document.hidden)revisionTimer=setTimeout(refresh,delay)
 }
}
async function init(){
 document.querySelectorAll('[data-icon]').forEach(n=>{n.append(icon(n.dataset.icon));if(n.getAttribute('aria-label'))n.title=n.getAttribute('aria-label')})
 if(/^join=/.test(keyIn)){
  session=keyIn.slice(5)
  try{session=(await request('pair',{})).session}
  catch(e){let old='';try{old=localStorage.getItem('yiverse-access')||''}catch{};if(!old)throw e;session=old}
 }
 ctx.coast=createArchipelago(ctx)
 dialog=createConversation(ctx)
 data(await request('state'))
 try{if(keyIn)localStorage.setItem('yiverse-access',session)}catch{}
 bind('identity',()=>first('map'))
 bind('seaMap',()=>{if(!ctx.coast.previewing)first('seaChart')})
 bind('people',()=>first('people'))
 bind('tasks',()=>first('tasks'))
 bind('compose',()=>first('compose'))
 bind('talk',()=>dialog.open())
 bind('library',()=>first('library'))
 bind('home',()=>roomOpen('home'))
 bind('more',()=>first('more'))
 bind('flat',()=>first('map'))
 bind('climate',()=>first('climate'))
 bind('settings',()=>first('settings'))
 bind('tips',()=>first(room==='council'?'councilRecords':'help'))
 bind('news',()=>first('news'))
 bind('close',dismiss);bind('back',pop);bind('updates',repaint)
 matchMedia('(max-width:880px)').addEventListener('change',mobilePanel)
 $('sheet').addEventListener('focusout',()=>{
  const view=waitingForEdit
  if(!view)return
  // Let the next click finish before touching any DOM it might still need.
  setTimeout(()=>{
   if(waitingForEdit===view&&current===view&&!document.activeElement?.closest('textarea,input,select,button,[aria-busy=true]')&&!$('sheet').querySelector('[aria-busy=true]'))repaint()
  },180)
 })
 bind('zoomIn',()=>world?.magnify(1.18));bind('zoomOut',()=>world?.magnify(.85))
 bind('reset',()=>{dismiss();world?.reset()})
 bind('mode',()=>first('camera'))
 bind('leave',()=>ctx.coast.close())
 addEventListener('keydown',e=>{
  if(dialog.visible){dialog.key(e);return}
  if(!current&&room==='frontier'&&e.key==='Escape'){
   e.stopImmediatePropagation();e.preventDefault();ctx.coast.close();return
  }
  if(!current&&dialog.enabled&&e.key==='/'&&!e.altKey&&!e.metaKey&&!e.ctrlKey&&!e.target.closest('input,textarea,select,[contenteditable]')){e.preventDefault();ctx.coast.revise();return}
  if(e.key==='Escape'&&current){e.stopImmediatePropagation();e.preventDefault();pop()}
  if(e.key==='Tab'&&current&&$('view').inert){
   const tabs=[...$('panel').querySelectorAll('button:not(:disabled),a[href],summary,input,textarea,select')].filter(n=>n.getClientRects().length)
   const index=tabs.indexOf(document.activeElement)
   if(tabs.length){
    // WebKit follows macOS preferences and may skip button-only forms entirely.
    const position=index<0?(e.shiftKey?tabs.length-1:0):(index+(e.shiftKey?-1:1)+tabs.length)%tabs.length
    e.preventDefault();tabs[position].focus()
   }
  }
 },true)
 refresh()
 setInterval(()=>{clock();world?.config(state)},30000)
 document.addEventListener('visibilitychange',()=>document.hidden?pauseRefresh():resumeRefresh())
 addEventListener('pagehide',pauseRefresh)
 addEventListener('pageshow',e=>{if(e.persisted)resumeRefresh()})
 try{
  world=createWorld({canvas:$('scene'),labels:$('labels'),emit:event,snapshot:state})
 }catch(e){console.warn('3D unavailable',e.message);event('fallback')}
}
init().catch(e=>{
 $('start').replaceChildren(el('strong','请从本机入口进岛'),note(e.message),note('在“懿世界”文件夹中双击“启动懿世界.command”，浏览器将自动打开。'),primary('重新连接',()=>location.reload()))
})
