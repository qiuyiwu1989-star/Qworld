import {$,el,btn,icon,input,wrap,note,short,say,error,external,copy,disclose} from './dom.js'
import {roster,rooms,role,palette,safeURL,providerName} from '../shared/catalog.js'
import {dictate,stopDictation} from './dictate.js'
import {buildExample} from '../shared/place-names.js'
import {activity} from './activity.js'
import {islandQuestion,activitySummary,isAssignment} from '../shared/presence.js'
import {savedPages} from '../shared/saved-pages.js'

const prompts=[
 ['把两份方案摆在一起，你最想先看哪里变了？','交接设计稿时，最容易遗漏什么？'],
 ['说个你想做的东西，哪怕还只是一个念头。','帮我设计一堂让孩子主动提问的体验课'],
 ['哪一步不顺手？我们可以从那一步做个小实验。','帮我设计一个验证语音输入好不好用的实验'],
 ['今天想一起做点什么？','下周要讲 AI 教育，帮我找个能让学生主动提问的开场'],
 ['你想找哪段原话？记得几个词就行。','从我的课里找让孩子自主提问的依据'],
 ['哪条判断你还拿不准？我来试着找个反例。','帮我挑错，提问次数越多就说明学得越好']
]
const indexOf=id=>roster.findIndex(a=>a.id===id)
const small=(text,fn,glyph)=>btn(text,fn,'talk-small',glyph)
const action=(text,fn,icon)=>btn(text,fn,'talk-action',icon)
function roundIcon(text,name,fn,style=''){
 const b=btn('',fn,'talk-icon '+style,name)
 b.setAttribute('aria-label',text);b.title=text
 return b
}
function art(index){
 const n=el('img')
 n.src='/face-'+index+'.png';n.width=32;n.height=32;n.alt=''
 return n
}
function readable(s){
 return s.replace(/\*\*([^*\n]+)\*\*/g,'$1').replace(/^#{1,4}\s/gm,'').replace(/\n{3,}/g,'\n\n').trim()
}
const copyAnswer=async t=>{
 try{await navigator.clipboard.writeText(t);say('已复制这份回答')}
 catch{say('请选中回答，用系统菜单拷贝。',true)}
}
export function createConversation(c){
 const screen=$('conversation'),entry=$('talk'),view=$('view')
 let active=false,returnTo=null,chosen='',speaker='hermes',phase='listen',abort=null,draft='',history=[],theme='',
     answer=null,letter=null,choices=null,send=null,closeButton=null,inputBar=null,modal='',warning='',speakerNode=null,
     greeting=null,voice=null,live=null,waiting=null,lastOffer=null,inFlight=false,pendingDraft='',lockedBefore=false
 let parked=false,mail=false,expiryTimer,returnNotice='',localRead=null
 const last=()=>history.at(-1)
 function nextExpiry(){
  clearTimeout(expiryTimer)
  if(!history.length)return
  const due=Math.min(...history.map(item=>item.expires))
  expiryTimer=setTimeout(()=>{
   const t=Date.now(),recent=last()
   history=history.filter(item=>item.expires>t)
   if(!history.includes(recent)){
    mail=false;theme='';chosen=''
    warning='这段对话已过半小时，收到手帐的稿件还在。'
   }
   nextExpiry()
   if(active&&!abort&&!voice?.hasAttribute('aria-busy')&&(!history.includes(recent)||modal==='history'))compose()
   update()
  },Math.max(1,due-Date.now()+10))
 }
 const old=()=>last()&&last().expires<=Date.now()
 const enabled=()=>!!c.state()?.providers.some(p=>p.name==='qwen'&&p.ready)
 const update=()=>{
  const s=c.state().settings
  const locked=!enabled()||s.paused||!s.islandLimit||!s.limit
  const changed=locked!==lockedBefore
  lockedBefore=locked
  if(locked&&history.length){purge();chosen='';theme=''}
  if(locked&&abort)abort.abort()
  entry.hidden=!enabled()
  $('dock').classList.toggle('talk-ready',!entry.hidden)
  entry.dataset.turn=parked?'waiting':mail?'reply':'idle'
  entry.querySelector('strong').textContent=parked?'在忙呢':mail?'有回信':last()&&!old()?'继续聊':'说句话'
  const who=parked?speaker:mail?(last()?.speaker||speaker):''
  const activity=parked?(live?.textContent||'处理中'):''
  const badge=mail?'回信':!parked?'':/资料|书屋|出处|原文/.test(activity)?'翻书':/反例|复核/.test(activity)?'复核':/修改|接着/.test(activity)?'改稿':'思考'
  c.world()?.markDialogue?.(who,badge)
  entry.title=parked?role(who).name+' · '+activity:mail?'看看伙伴捎回来的消息':'和伙伴说句话　/'
  entry.setAttribute('aria-label',who?(role(who).name+' · '+(mail?'有回信':activity)+'，点这里继续'):'和伙伴说句话')
  const glyph=entry.querySelector('.talkGlyph')
  if(glyph&&glyph.dataset.actor!==who){
   glyph.dataset.actor=who
   glyph.replaceChildren(who?art(indexOf(who)):icon('chat'))
  }
  if(active&&changed){
   if(locked&&abort)abort.abort()
   else if(!abort&&speakerNode)compose()
  }
  if(active&&modal==='local')localRead?.()
 }
 function cover(){
  if(!active||!letter)return
  const top=letter.getBoundingClientRect().top
  const h=view.getBoundingClientRect().height||innerHeight
  c.world()?.converse?.(speaker,phase,Math.min(.8,Math.max(.18,(h-top+12)/h)))
 }
 const observer=new ResizeObserver(cover)
 function setSpeaker(id,mode){
  const i=indexOf(id)
  if(i<0)return
  speaker=id;phase=mode
  const who=roster[i]
  speakerNode.replaceChildren(art(i),el('b',who.name),el('small',who.role))
  speakerNode.style.setProperty('--badge',palette[i])
  speakerNode.title='查看'+who.name+'的分工'
  speakerNode.setAttribute('aria-label',speakerNode.title)
  speakerNode.disabled=!!abort
  screen.dataset.stage=mode;cover()
 }
 let placeRequest=null
 function purge(){
  placeRequest=null
  const ids=history.map(h=>h.id)
  clearTimeout(expiryTimer);history=[];warning='';mail=false
  if(ids.length)c.request('island-forget',{ids}).catch(()=>{})
 }
 function close(background=false){
  localRead=null
  if(!active&&!parked)return
  // A sign chosen on a chart overrides the current shore only while this
  // conversation is open. Resuming after a walk uses the new physical shore.
  placeRequest=null
  parked=!!abort&&background===true
  active=false;stopDictation()
  if(!parked){
   if(abort){draft=pendingDraft||draft;abort.abort();abort=null}
   pendingDraft=''
   screen.replaceChildren()
  }
  c.world()?.converse?.(null)
  observer.disconnect();screen.hidden=true
  view.classList.remove('talking');view.inert=false
  if(returnTo?.isConnected&&returnTo.offsetWidth)returnTo.focus({preventScroll:true})
  else if(!entry.hidden)entry.focus({preventScroll:true})
  if(returnNotice){say(returnNotice);returnNotice=''}
  update()
 }
 function leave(fn){close();fn()}
 function remember(result){
  if(result.retired){
   const item=history.find(v=>v.id===result.retired)
   if(item?.offer?.kind==='build'&&!item.offer.done){
    item.offer=null;item.basis='已退回上一版';item.hint='这一版已撤回。'
   }
  }
  if(result.discard){
   for(const item of history)if(item.offer?.kind==='build'&&item.offer.island.id===result.discard&&!item.offer.done){
    item.offer=null;item.basis='草图已放下';item.hint='这一版已取消。'
   }
   c.coast.discard(result.discard)
  }
  if(history.length>=32){
   const gone=history.shift()
   c.request('island-forget',{ids:[gone.id]}).catch(()=>{})
  }
  history.push(result);theme='';chosen='';nextExpiry()
 }
 async function bring(id,n){
  if(abort||inFlight){say('先看完正在进行的对话，再带上这一稿。');return}
  if(!enabled()||allow()){say(allow()||'本机千问还没就绪。',true);return}
  if(draft.trim()&&!confirm('当前草稿还没有发出。把这份草稿和选定的原稿放在一起吗？'))return
  const detail=$('panel')
  const from=detail.dataset.page
  if(detail.hidden||!['detail','desk'].includes(from))return
  const tab=$('sheet').firstElementChild
  inFlight=true
  try{
   const result=await c.request('island-bring',{id,n})
   if(active||detail.hidden||detail.dataset.page!==from||$('sheet').firstElementChild!==tab){
    c.request('island-forget',{ids:[result.id]}).catch(()=>{})
    return
   }
   remember(result)
   open()
  }finally{inFlight=false}
 }
 // Keep the rest of the page's conversation available in history. A selected
 // island, just like a selected draft, is explicitly brought into this turn.
 async function design(id,slot,region='main',suggestion=''){
  if(abort||inFlight||parked){say('先看看伙伴的回信，再来改建这里。');return}
  if(!enabled()||allow()){say(allow()||'本机千问还没就绪。',true);return}
  if(suggestion&&draft.trim()&&draft.trim()!==suggestion&&!confirm('用扩建建议替换还没发出的草稿？'))return
  const where=c.room(),page=$('sheet').firstElementChild,version=c.state().atlas.version
  const shore=c.coast.shore,at=c.coast.region
  inFlight=true
  try{
   const result=await c.request('island-place',{id,region,version,...(slot?{slot}:{})})
   if(active||c.room()!==where||shore!==c.coast.shore||at!==c.coast.region||version!==c.state().atlas.version||!$('panel').hidden&&$('sheet').firstElementChild!==page){
    c.request('island-forget',{ids:[result.id]}).catch(()=>{})
    return
   }
   remember(result)
   placeRequest={id:result.id,region,picked:true}
   if(suggestion)draft=suggestion
   open()
  }finally{inFlight=false}
 }
 function cue(text=buildExample,id=''){
  if(!enabled()||allow()){say(allow()||'本机千问还没就绪。',true);return}
  if(parked||inFlight||abort){say('伙伴还在忙，等回信后再来。');return}
  if(draft.trim()&&text&&draft.trim()!==text.trim()&&!confirm('用这句开头替换输入框里的草稿？'))return
  if(text)draft=text
  if(old())purge()
  theme='fresh';chosen=id
  open()
  chosen=id;theme='fresh'
  compose(true)
  greeting?.setSelectionRange?.(draft.length,draft.length)
 }
 function resume(frame,region){
  if(abort||parked||inFlight)return say('先看完这一轮对话。')
  if(!history.includes(frame)||frame.expires<=Date.now())return say('草图已过期，请重新描述想要的地方。',true)
  history=history.filter(x=>x!==frame).concat(frame)
  placeRequest={id:frame.id,region}
  theme='';chosen=''
  open()
 }
 function open(id=''){
  if(active||!enabled())return
  if(id&&indexOf(id)<0)return
  if(old())purge()
  c.dismiss();returnTo=document.activeElement
  $('toast').hidden=true
  if(parked){
   active=true;parked=false;view.classList.add('talking');view.inert=true;screen.hidden=false
   observer.observe(letter);cover()
   $('stopTalk')?.focus({preventScroll:true})
   update();return
  }
  mail=false;update()
  if(id&&id!==speaker){chosen=id;theme='';if(history.length)theme='fresh'}
  else if(id)chosen=id
  if(!id&&!history.length)chosen=''
  if(id&&theme==='fresh'&&draft)theme='resume'
  active=true;modal='';if(!draft)warning=''
  view.classList.add('talking');view.inert=true;screen.hidden=false
  const reset=small('新话题',()=>{
   if(abort)return
   if(draft.trim()&&!confirm('新话题会清空这次对话和没送出的草稿。继续吗？'))return
   purge();theme='';chosen='';draft='';compose(true);update()
  },'plus')
  reset.id='newTopic'
  closeButton=small('回到岛上',close,'back');closeButton.id='endTalk'
  const trail=small('这段对话',()=>openPage('history'),'paper')
  trail.id='talkHistory'
  const tray=wrap('talk-tray',closeButton,wrap('talk-links',trail,reset))
  speakerNode=btn('',()=>leave(()=>c.first('resident',{id:speaker})),'talk-speaker')
  const stamp=small('本机千问',()=>openPage('about'),'star')
  stamp.id='talkProvider'
  live=el('span','','talk-status');live.setAttribute('role','status')
  answer=wrap('talk-body')
  answer.id='talkAnswer';answer.tabIndex=0
  choices=wrap('talk-choices')
  inputBar=wrap('talk-form')
  letter=wrap('talk-letter',wrap('talk-heading',speakerNode,live,stamp),answer,choices,inputBar)
  screen.replaceChildren(tray,letter)
  observer.observe(letter)
  compose(true)
 }
 function allow(){
  const s=c.state()
  if(!enabled())return '本机千问没有就绪。不会改用外部通道。'
  if(s.settings.paused)return '你已暂停接单，岛上对话也暂停了。'
  if(!s.settings.limit||!s.settings.islandLimit)return '本机对话已关闭，可在设置里恢复。'
  if(s.islandCalls>=s.settings.islandLimit)return '今天的岛上对话次数已用完。'
  return ''
 }
 function question(text){
  const n=el('div',text,'talk-quote');n.title=text;return n
 }
 function fill(text,focus=true){
  if(!greeting?.isConnected)return
  if(draft.trim()&&draft.trim()!==text.trim()&&!confirm('用这句话替换输入框里的草稿？'))return
  draft=text;greeting.value=draft;greeting.dispatchEvent(new Event('input',{bubbles:true}))
  if(focus){greeting.focus();greeting.setSelectionRange(text.length,text.length)}
 }
 function showAnswer(item){
  const content=item.selected?[copy(item.output)]:item.turns?.length>1?item.turns.map(t=>wrap('talk-statement',el('strong',role(t.actor).name),el('span',readable(t.text)))):[el('div',readable(item.output),'talk-reply')]
  const bar=wrap('talk-reading')
  if(item.sources.length){
   const citation=small('看出处 · '+item.sources.length,()=>openPage('citations'),'book')
   citation.id='talkCitations';bar.append(citation)
  }
  if(item.turns?.length)bar.append(roundIcon('朗读这段话','voice',()=>leave(()=>c.first('speak',{text:item.output}))))
  bar.append(roundIcon('复制回答','paper',()=>copyAnswer(item.output)))
  if(item.manuscript&&item.action==='挑错')content.push(disclose('一起看 '+role(item.manuscript.actor).name+' 的原稿',copy(item.manuscript.text),note('改稿可以参考原稿和复核意见。你另定顺序只要一句时，执笔人可能只看开头和新要求。')))
  answer.replaceChildren(question(item.message),...content,...(item.hint?[note(item.hint)]:[]),bar)
  answer.scrollTop=0
 }
 function compose(focus=false){
  localRead=null
  if(!active)return
  modal='';stopDictation()
  screen.classList.remove('talk-depth','talk-wait')
  const result=theme==='fresh'?null:last()
  const actor=result?.speaker||chosen||'hermes'
  const locked=allow()
  setSpeaker(actor,result?'reply':'listen')
  live.textContent=result?.basis||(chosen?'在听':'')
  $('talkHistory').hidden=!history.length
  $('newTopic').hidden=!history.length&&!draft
  $('talkProvider').hidden=false
  $('talkProvider').disabled=false
  $('endTalk').textContent=''
  $('endTalk').append(icon('back'),'回到岛上')
  choices.replaceChildren()
  lastOffer=null
  if(result){
   showAnswer(result)
   if(result.offer){
    const offer=result.offer
    const mapOnly=offer.kind==='door'&&c.flat()
    if(mapOnly)answer.append(note('平面模式不能在门口停留。我可以给你看地图，你自己决定什么时候进去。'))
    const nextLabel=mapOnly?'只看地图':offer.label
    const build=offer.kind==='build'
    lastOffer=action(build?(offer.done?(offer.done.removed?'回到群岛':'去岛上'):nextLabel):offer.done?(offer.done.kind==='project'?'打开项目':'查看试岗'):offer.used?'已记下':nextLabel,()=>followOffer(offer))
    if(build){lastOffer.id='previewBuild';lastOffer.classList.add('keep')}
    if(offer.kind==='confirm'){lastOffer.id='confirmTalk';lastOffer.classList.add('keep')}
    lastOffer.disabled=!!offer.used
    choices.append(lastOffer)
   }
   if(result.handoff&&!result.kept)answer.append(note('收下后，两份稿件会在手帐里相连，可以查到上一位伙伴。'))
   if(result.kept)choices.append(action(result.selected?'回到原稿':'打开这一稿',()=>leave(()=>c.first('detail',{id:result.kept,n:result.edition||1})),'paper'))
   else if(result.canKeep){
    const keep=action('收进手帐',()=>keepIt(result),'bag');keep.id='keepTalk';keep.classList.add('keep')
    choices.append(keep)
    if(c.state().projects.some(p=>p.status==='open'))choices.append(action('留在项目里',()=>leave(()=>c.first('deskPick',{frame:result})),'book'))
   }
   if(result.selected)choices.append(action('试着改一句',()=>fill('尽量保留原意和事实，把这段话改得像当面和人聊天。')))
   if((result.canKeep||result.selected)&&!['讨论','挑错'].includes(result.action))choices.append(action('请 Kimi 挑错',()=>sendMessage('请 Kimi 从刚才那一稿找一个反例，建议怎么核实。')))
   if(result.action==='挑错'||result.action==='讨论')choices.append(action('改成一版可用的',()=>sendMessage('根据刚才的分歧，给我一版能马上试的修订稿。')))
   if(result.action==='翻书'&&result.sources.length)choices.append(action('写成课堂开场',()=>sendMessage('沿用刚才找到的资料，帮我写一句能直接念的课堂开场白。')))
  }else{
   const [welcome,example]=prompts[indexOf(actor)]
   const index=activity(c.state()),focus=chosen&&index.members.get(chosen)?.items[0]
   const pending=c.state().jobs.filter(j=>isAssignment(j)&&j.status==='ready'&&(!chosen||j.owner===chosen))
   const activeWork=focus&&['running','blocked','queued','changes'].includes(focus.status)
   const firstLine=activeWork?activitySummary(index,{kind:'member',id:chosen}).text:
    pending.length&&!locked?(chosen?'我这边有 ':'有 ')+pending.length+' 份稿子等你看。要从哪件事开始？':welcome
   answer.replaceChildren(el('div',firstLine,'talk-welcome'))
   answer.scrollTop=0
   if(chosen)choices.append(action('你在忙什么？',()=>sendMessage('你在忙什么？'),'circle'))
   if(!activeWork)choices.append(action(chosen?'试着问一句':'帮我备课',()=>fill(example)))
   if(!chosen)choices.append(action('一起造岛',()=>fill(buildExample),'boat'))
   if(!chosen)choices.append(action('谁在等我？',()=>sendMessage('谁在等我？')))
   else if(pending.length)choices.append(action('看手边的稿子',()=>leave(()=>c.first('detail',{id:pending[0].id}))))
   if(!chosen)choices.append(action('大家在忙什么？',()=>sendMessage('大家在忙什么？')))
   choices.append(action('找伙伴',()=>openPage('people'),'people'))
  }
  if(warning){
   const alert=el('p',warning,'talk-warning');alert.setAttribute('role','alert')
   answer.prepend(alert)
  }
  if(locked){
   if(locked.includes('用完')&&result){
    for(const b of choices.querySelectorAll('button:not(#keepTalk):not(#confirmTalk):not(#previewBuild)'))if(!result.kept)b.remove()
    choices.append(action('去设置',()=>leave(()=>c.first('settings'))))
   }else choices.replaceChildren(action('去设置',()=>leave(()=>c.first('settings'))))
   inputBar.replaceChildren(note(locked));return
  }
  greeting=input(draft,result?.action==='造岛'?'试试“右边再加一座灯塔”…':result?'接着这件事说，或另起新话题…':'想到什么，直接说吧…',()=>adjust(),1,1200)
  greeting.id='talkInput';greeting.setAttribute('aria-label','和伙伴说句话')
  greeting.autocomplete='off';greeting.spellcheck=false
  greeting.onkeydown=e=>{
   if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing&&e.keyCode!==229){e.preventDefault();sendMessage(greeting.value)}
  }
  send=roundIcon('发给本机伙伴','arrow',()=>sendMessage(greeting.value),'talk-send');send.id='sendTalk'
  voice=dictate(c,greeting);voice.className='talk-mic'
  inputBar.replaceChildren(greeting,voice,send)
  function adjust(){
   draft=greeting.value;send.disabled=!draft.trim()
   greeting.style.height='auto';greeting.style.height=Math.min(greeting.scrollHeight,94)+'px'
   $('newTopic').hidden=!history.length&&!draft
  }
  adjust()
  if(focus){
   if(matchMedia('(pointer:fine)').matches)greeting.focus({preventScroll:true})
   else closeButton.focus({preventScroll:true})
  }
  cover()
 }
 function openPage(key){
  localRead=null
  if(abort||!active)return
  stopDictation();modal=key
  screen.classList.add('talk-depth')
  const item=last(),s=c.state()
  const back=small('接着聊',()=>compose(true),'back')
  back.id='resumeTalk'
  const nodes=[]
  if(key==='people'){
   nodes.push(el('h2','想和谁说话？'),wrap('talk-faces',...roster.map((r,i)=>{
    const face=btn('',()=>{chosen=r.id;theme='fresh';compose(true)},'talk-face')
    face.append(art(i),el('strong',r.name),note(r.role));return face
   })))
  }else if(key==='history'){
   nodes.push(el('h2','留在这一页里的对话'),note('每次接上你选定的前一轮。改稿时还会附上这轮的受评原稿。换个话题会清空这一页，收到手帐的稿件会保留。'))
   for(const v of history.slice().reverse())nodes.push(wrap('talk-piece',note('我　'+v.message),el('b',role(v.speaker).name+'　'+v.basis),copy(v.output),
    v.action==='挑错'&&v.manuscript&&disclose('这轮的受评原稿',copy(v.manuscript.text)),
    small('从这里接着聊',()=>{history=history.filter(x=>x!==v).concat(v);theme='';chosen='';compose(true)})))
  }else if(key==='citations'&&item){
   nodes.push(el('h2','范德找到的依据'),note(item.hint||'摘录已和本机书架核对。伙伴的理解仍需你判断。'))
   item.sources.forEach((v,i)=>{
    const url=safeURL(v.url)
    nodes.push(wrap('talk-piece',el('b','['+(i+1)+'] '+v.title),
     note(v.source+' · '+(v.field==='text'?'正文':'条目摘要')),copy(v.excerpt),
     small('在书架里看',()=>leave(()=>c.first('read',{id:v.id,q:v.matched||''})),'book'),
     url&&external('原始出处',url)))
   })
  }else{
   nodes.push(el('h2','这句话交给了谁？'),
    note('本机千问 Qwen3-4B 负责理解和写作。几个岗位可以接力，同一个模型会有共同盲点。'),
    note('只带上这里选中的上一轮和相关书架材料。根据复核意见改稿时，会一起带上可见的受评原稿。询问进度只在本机统计，不将手帐全文交给模型。没有外发或自动采纳。'),
    note('选中一座岛改建时，本机千问会看到这座岛的名字、风景和场所。确认后才把布局写进本机存档。'),
    note('每轮最多三次本机推理。重新打开页面会清除对话。想保留哪一稿，请在半小时内点「收进手帐」。'),
    note('今天已聊 '+(s.islandCalls||0)+' / '+s.settings.islandLimit+' 轮。只记录本机使用量。'))
   if(item)nodes.push(el('h2','上一次怎么做的'),...item.trace.map(t=>note(role(t.actor).name+'　'+t.label)),note(item.usage.map(u=>'输入 '+u.input+' · 输出 '+u.output+' tokens').join(' / ')))
   if(item?.canKeep){
    const others=s.providers.filter(p=>p.ready&&['codex','claude'].includes(p.name))
    if(others.length)nodes.push(el('h2','需要另一个模型复核吗？'),note('可以先检查要交给外部客户端的文字，包含岗位说明、这一问、这一稿和列出的公开摘录与链接。单独确认后才会使用账户额度。'),
     ...others.map(p=>small('预览交给 '+providerName[p.name]+' 的文字',()=>secondLook(item,p.name),'paper')))
   }
   nodes.push(small('查看各个通道',()=>leave(()=>c.first('channels')),'compass'))
  }
  answer.replaceChildren(...nodes)
  choices.replaceChildren(back)
  inputBar.replaceChildren();answer.scrollTop=0
  back.focus({preventScroll:true})
 }
 async function secondLook(item,provider){
  if(!item.canKeep||inFlight)return
  const payload={type:'task',skill:'write',owner:'kimi-code',team:['kimi-code'],provider,
   title:'复核这一稿 · '+short(item.message,182),
   goal:'只根据本次资料，找出草稿中风险最大的一处。说明如何查证和改写。没有证据时请不要编造。',
   context:['原问题',item.message,'待复核的本机建议',item.output].join('\n'),
   sourceIds:item.sources.map(s=>s.id),islandSources:item.sources,
   ...(item.kept?{parent:{id:item.kept,n:1,actors:[...new Set(item.turns.map(t=>t.actor))]}}:{})}
  const preview=await c.post('preview',payload)
  if(active&&modal==='about'&&last()===item)leave(()=>c.first('preview',{preview,payload,fromIsland:true}))
 }
 async function followOffer(offer){
  const {kind,key}=offer
  if(kind==='example')return fill(buildExample)
  if(kind==='sail')return leave(()=>c.coast.sail(key,offer.region))
  if(kind==='sketch'){
   const prior=history.slice().reverse().find(h=>h.offer?.kind==='build'&&!h.offer.done)
   if(prior)return leave(()=>c.coast.preview(prior))
   return say('请重新描述想要的地方。')
  }
  if(kind==='build'){
   const frame=last()
   if(!frame||frame.offer!==offer||inFlight)return
   if(offer.done)return leave(()=>offer.done.removed?c.first('atlas'):c.coast.sail(offer.done.id,offer.region))
   return leave(()=>c.coast.preview(frame))
  }
  if(kind==='confirm'){
   const frame=last()
   if(offer.done)return leave(()=>offer.done.kind==='project'?c.first('project',{id:offer.done.id}):c.first('guests'))
   if(!frame||frame.offer!==offer||inFlight)return
   inFlight=true
   try{
    offer.done=await c.post('island-approve',{id:frame.id})
    frame.hint=offer.done.kind==='project'?'项目已建好。没有自动派单。':'已登记为试岗候选，尚未转正。'
    if(active&&frame===last()&&!abort)compose()
    say(frame.hint)
   }finally{inFlight=false}
   return
  }
  if(kind==='memory'&&!offer.used){
   await c.post('memory',{scope:'personal',text:offer.text,source:'岛上对话 · 本人确认'})
   offer.used=true
   if(lastOffer){lastOffer.disabled=true;lastOffer.textContent='已记下'}
   say('已记入个人记忆，可在手帐里更正或撤回。')
   return
  }
  leave(()=>{
   if(kind==='job')c.first('detail',{id:key})
   else if(kind==='page')c.first(key)
   else if(kind==='person')c.first('resident',{id:key})
   else if(kind==='room')c.roomOpen(key)
   else if(kind==='door')c.flat()?c.first('map'):c.world()?.approach(key==='home'?6:rooms.indexOf(key))
   else if(kind==='near')c.flat()?c.first('people'):c.world()?.nearestResident()
   else if(kind==='meet'){
    if(c.flat())c.first('meet',{team:[...offer.team]})
    else{c.world()?.gather(offer.team);c.interaction()}
   }
   else if(kind==='visit'||kind==='stroll'){
    if(c.flat())c.first('resident',{id:key})
    else if(kind==='visit')c.visit(indexOf(key))
    else{c.world()?.accompany(indexOf(key));c.interaction()}
   }
  })
 }
 async function keepIt(result){
  if(inFlight||result.kept)return
  inFlight=true
  try{
   const {id}=await c.post('island-keep',{id:result.id})
   result.kept=id
   if(active&&last()===result&&!abort)compose()
   if(active&&last()===result&&!abort)live.textContent='已收稿 · 待验收'
   else say('原稿已留在委托里，等你验收。')
  }finally{inFlight=false}
 }
 function receiving(e){
  setSpeaker(e.actor,'working')
  live.textContent=e.label
  if(parked)update()
  if(e.kind==='part'){waiting.replaceChildren(el('strong',role(e.actor).name),copy(e.text))}
  else if(e.kind==='source'){
   waiting.replaceChildren(el('b',e.sources[0].title),note(e.sources[0].excerpt))
  }else if(!waiting.childElementCount)waiting.textContent=e.label+'…'
 }
 // An on-island status question is a read. It is never inserted in a
 // conversation frame or carried into the next model call as prior context.
 async function askHere(query,message){
  stopDictation()
  const pane=answer
  if(draft.trim()===message)draft=''
  const requestId=Symbol()
  modal='local';localRead=null
  pane.localRead=requestId
  if(query.kind==='chart'||query.kind==='bookmarks'){
   leave(()=>c.first(query.kind==='chart'?'seaChart':'bookmarks'));return
  }
  const subject=query.id&&indexOf(query.id)>=0?query.id:speaker
  setSpeaker(subject,'listen')
  $('talkProvider').hidden=true
  $('newTopic').hidden=false
  screen.classList.add('talk-depth')
  live.textContent='本机手帐'
  const back=small('接着聊',()=>compose(true),'back')
  back.id='resumeTalk'
  choices.replaceChildren(back);inputBar.replaceChildren()
  answer.replaceChildren(question(message),note('正在核对手帐…'))
  back.focus({preventScroll:true})
  const here=()=>active&&answer===pane&&modal==='local'&&pane.localRead===requestId
  let previous=''
  const refresh=()=>{
   if(!here())return
   const saved=query.kind==='saved'
   const report=saved?savedPages(c.state(),query.term):activitySummary(activity(c.state()),query,subject)
   const visible=report.rows.slice(0,3)
   const signature=JSON.stringify([report.text,visible])
   if(signature===previous)return
   const focus=answer.contains(document.activeElement)?document.activeElement.dataset.workId:null
   const y=answer.scrollTop
   if(!previous)setSpeaker(subject,'reply')
   const rows=visible.map(item=>{
    const n=btn('',()=>{
     if(!saved)return leave(()=>c.first('detail',{id:item.id,n:item.n}))
     const page=savedPages(c.state(),query.term).rows.find(r=>r.id===item.id)
     if(!page||page.jobId!==item.jobId||page.n!==item.n){refresh();return}
     leave(()=>c.first('desk',{projectId:item.id}))
    },'talk-work')
    n.dataset.workId=item.id
    n.append(el('strong',(item.memberName||item.by)+' · '+item.tag),el('span',short(item.title,56)),note('第 '+item.n+' 稿 · '+(item.tool||item.provider)),icon('next'))
    return n
   })
   const reply=el('div',report.text,'talk-reply')
   reply.setAttribute('role','status')
   answer.replaceChildren(question(message),reply,...rows)
   answer.scrollTop=previous?y:0
   if(!previous&&saved){
    choices.prepend(action('查看项目书签',()=>leave(()=>c.first('bookmarks')),'book'))
   }else if(!previous){
    const all=query.kind==='member'?'工作与签收':'看看大家'
    choices.prepend(action(all,()=>leave(()=>query.kind==='member'?c.first('onDuty',{id:query.id}):c.first('activity',{kind:query.kind})),'people'))
    if(query.kind==='member'&&indexOf(query.id)<0&&!c.flat()&&c.world())choices.prepend(action('约到广场',()=>{
     if(!activity(c.state()).members.has(query.id)){say('这位伙伴已离岗。');return}
     leave(()=>c.invite([query.id]))
    },'path'))
   }
   const mark=choices.querySelector('[data-no-work]')
   const more=saved&&report.rows.length>3
   const empty=!visible.length&&query.kind!=='member'
   const label=more?'看全部匹配':empty?(saved?'打开委托簿':'翻开项目书签'):''
   if(label!==(mark?.dataset.noWork||'')){
    if(mark&&document.activeElement===mark)back.focus({preventScroll:true})
    mark?.remove()
    if(label){
     const tasks=saved&&!more
     const jump=action(label,()=>leave(()=>c.first(tasks?'tasks':'bookmarks',more?{term:query.term}:{})),tasks?'paper':'book')
     jump.dataset.noWork=label;choices.prepend(jump)
    }
   }
   if(focus)(rows.find(n=>n.dataset.workId===focus)||back).focus({preventScroll:true})
   previous=signature
   cover()
  }
  try{await c.sync()}catch{
   if(here()){
    answer.replaceChildren(question(message),note('还没连上本机服务，暂时看不到最新进展。'))
    choices.prepend(action('再查一次',()=>askHere(query,message),'circle'))
   }
   return
  }
  if(here()){localRead=refresh;refresh()}
 }
 async function sendMessage(raw){
  if(!active||abort||modal||inFlight||!raw?.trim()||allow()||voice?.hasAttribute('aria-busy'))return
  if(draft.trim()&&draft.trim()!==raw.trim()&&!confirm('暂时放下输入框中的草稿，先问这一句？'))return
  const message=raw.trim()
  const query=islandQuestion(message,activity(c.state()),chosen||speaker)
  if(query)return askHere(query,message)
  const previous=theme==='fresh'?null:last()
  if(previous&&old()){warning='上一段对话已过半小时。点「新话题」开始，或去手帐看保留的稿件。';compose();return}
  stopDictation()
  const controller=new AbortController()
  abort=controller
  warning=''
  const original=draft
  let scenery
  pendingDraft=draft||message
  if(draft.trim()===message)draft=''
  screen.classList.add('talk-wait')
  $('talkHistory').hidden=true;$('newTopic').hidden=true;$('talkProvider').disabled=true
  choices.replaceChildren();inputBar.replaceChildren()
  waiting=el('div','','talk-waiting')
  waiting.setAttribute('role','status')
  const stop=action('停下来',()=>controller.abort());stop.id='stopTalk'
  const walk=action('我去逛逛，等你回信',()=>close(true),'boat');walk.id='roamTalk'
  closeButton.replaceChildren(icon('back'),'停下并回岛')
  answer.replaceChildren(question(message),waiting);choices.append(walk,stop);walk.focus({preventScroll:true})
  setSpeaker(chosen||previous?.speaker||'hermes','working')
  live.textContent='本机处理中'
  try{
   const shore=c.coast.shore,chosenPlace=placeRequest&&placeRequest.id===previous?.id?placeRequest:null
   // A sign selected on the map can be on another shore. Use its server-
   // held context once, then return to the visitor's current location.
   const location=chosenPlace?.picked?{}:chosenPlace?.region&&previous.offer?.kind==='build'&&!previous.offer.done
    ?(chosenPlace.region!==previous.offer.region?{region:chosenPlace.region}:{})
    :shore?{shore,region:c.coast.region}:{}
   const result=await c.talkRequest({message,target:chosen,previous:previous?.id||'',...location},controller.signal,e=>{
    if((active||parked)&&abort===controller)receiving(e)
   })
   if(controller.signal.aborted||(!active&&!parked)||abort!==controller)return
   remember(result)
   if(result.offer?.kind==='build'&&!parked&&active)scenery=result
  }catch(e){
   if(abort===controller&&(active||parked)){
    warning=controller.signal.aborted?'已停下，问题还在。':e instanceof TypeError?'没能连接这座岛。你的问题还在这里。':e.message
    draft=original||message
   }
  }finally{
   if(abort===controller){
    abort=null;pendingDraft=''
    if(parked){
     parked=false;screen.replaceChildren()
     mail=true
     if(!c.state().settings.quiet)say(warning||!last()?'伙伴留了消息，点「有回信」看看。':role(last().speaker).name+' 有回信了，点名签或下方头像查看。')
     update()
    }
    try{await c.sync()}catch{}
    if(active&&!abort){
     if(scenery&&last()===scenery)leave(()=>c.coast.preview(scenery))
     else{compose();update()}
    }
   }
  }
 }
 function key(e){
  if(e.key==='Escape'){
   e.stopImmediatePropagation();e.preventDefault()
   if(abort)abort.abort()
   else if(voice?.hasAttribute('aria-busy'))stopDictation()
   else if(modal)compose(true)
   else close()
  }
  if(e.key==='Tab'){
   const items=[...screen.querySelectorAll('button:not(:disabled),textarea,a[href],summary,[tabindex="0"]')].filter(n=>n.getClientRects().length)
   const i=items.indexOf(document.activeElement)
   if(items.length){
    e.preventDefault()
    items[(i<0?(e.shiftKey?items.length-1:0):i+(e.shiftKey?-1:1)+items.length)%items.length].focus()
   }
  }
 }
 window.addEventListener('pagehide',()=>{close();purge();draft='';chosen='';theme=''})
 return {open,close,key,update,bring,design,cue,resume,has:frame=>history.includes(frame)&&frame.expires>Date.now(),onReturn(text){returnNotice=text},get visible(){return active},get enabled(){return enabled()}}
}
