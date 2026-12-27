import {btn,el,field,note,row,wrap} from './dom.js'

const hz=16000,seconds=20,max=hz*seconds,min=hz*.4
let active
export function stopDictation(){active?.close()}

// Average each output interval across input samples, including fractional
// boundaries. Integer ticks keep 44.1 kHz and 48 kHz aligned across callbacks.
function recording(rate){
 if(!Number.isInteger(rate)||rate<8000||rate>192000)throw Error()
 const bytes=new Uint8Array(2*max),view=new DataView(bytes.buffer)
 let count=0,weight=0,sum=0
 function add(buffer){
  if(buffer.sampleRate!==rate||!buffer.numberOfChannels||buffer.numberOfChannels>32)throw Error()
  const channels=Array.from({length:buffer.numberOfChannels},(_,i)=>buffer.getChannelData(i))
  for(let i=0;i<buffer.length&&count<max;i++){
   let value=0
   for(const ch of channels)value+=ch[i]
   value/=channels.length
   if(!Number.isFinite(value))throw Error()
   let left=hz
   while(left&&count<max){
    const part=Math.min(left,rate-weight)
    sum+=value*part;weight+=part;left-=part
    if(weight===rate){
     const v=Math.max(-1,Math.min(1,sum/rate))
     view.setInt16(2*count++,Math.round(v<0?v*32768:v*32767),true)
     sum=weight=0
    }
   }
  }
 }
 function encode(){
  let raw=''
  for(let i=0;i<2*count;i+=8192)
   raw+=String.fromCharCode(...bytes.subarray(i,Math.min(i+8192,2*count)))
  return btoa(raw)
 }
 return {add,encode,get count(){return count},clear(){bytes.fill(0);count=weight=sum=0}}
}

function silence(stream){
 for(const t of stream.getTracks()){
  t.onended=null
  try{t.stop()}catch{}
 }
}
const audioAPI=()=>window.AudioContext||window.webkitAudioContext
const constraints={audio:{channelCount:{ideal:1}},video:false}

export function dictate(c,textarea){
 const box=el('div')
 function collapsed(info=''){
  const button=btn('语音输入',open,'chip','mic')
  box.removeAttribute('aria-busy')
  box.replaceChildren(row(button,info&&note(info)))
 }
 function open(){
  if(document.hidden||!box.isConnected||!textarea.isConnected||box.hasAttribute('aria-busy'))return
  stopDictation()
  const session=active={close}
  let step='check',stream,audio,source,processor,mute,limit,meter,pcm,abort,edited
  const here=phase=>active===session&&phase===step&&box.isConnected&&textarea.isConnected&&!document.hidden
  function stopMic(){
   clearTimeout(limit);clearInterval(meter)
   if(stream){silence(stream);stream=null}
   if(processor)processor.onaudioprocess=null
   for(const node of [source,processor,mute])try{node?.disconnect()}catch{}
   source=processor=mute=null
   if(audio){
    audio.onstatechange=null
    try{audio.close().catch(()=>{})}catch{}
    audio=null
   }
  }
  function discard(){
   stopMic()
   pcm?.clear();pcm=null
   abort?.abort();abort=null
   if(edited)textarea.removeEventListener('input',edited)
   edited=null
  }
  function close(info=''){
   if(active!==session)return
   active=null;step='closed'
   observer.disconnect()
   document.removeEventListener('visibilitychange',visibility)
   window.removeEventListener('pagehide',leave)
   window.removeEventListener('blur',blur)
   discard()
   collapsed(info)
  }
  function leave(){close()}
  function visibility(){
   if(document.hidden&&step!=='review')close('已暂停语音输入，未确认的录音已清除。')
  }
  function blur(){
   // System permission prompts may take focus before capture has begun.
   if(step==='record')close('窗口已切换，录音已丢弃。')
  }
  const observer=new MutationObserver(()=>{
   if(!box.isConnected||!textarea.isConnected)close()
  })
  for(const target of [box,textarea])
   for(let n=target.parentNode;n;n=n.parentNode)observer.observe(n,{childList:true})
  document.addEventListener('visibilitychange',visibility)
  window.addEventListener('pagehide',leave)
  window.addEventListener('blur',blur)
  box.setAttribute('aria-busy','true')

  function action(label,fn,cls='secondary',icon){
   const phase=step
   return btn(label,()=>{if(here(phase))return fn()},cls,icon)
  }
  function cancel(label='取消'){return action(label,leave)}
  function show(heading,...parts){
   const title=el('b',heading)
   title.setAttribute('role','status')
   box.replaceChildren(wrap(step==='error'?'callout':'tinted',title,...parts))
  }
  function fail(message){
   if(active!==session)return
   step='error';discard()
   show('语音输入已停止',note(message),cancel('收起'))
  }
  function interrupt(){
   if(here('allow')||here('record'))fail('麦克风连接中断，录音已丢弃。请检查输入设备后重试。')
  }
  function finish(full=false){
   if(!here('record'))return
   step='ready';stopMic()
   if(pcm.count<min)return fail('有效录音不足 0.4 秒，已丢弃。请稍等麦克风开启后再说话。')
   const duration=(pcm.count/hz).toFixed(1)
   show((full?'已到时限':'已录 '+duration+' 秒')+' · 麦克风已关闭',
    note('点击识别才会把这段录音交给本机处理。识别后可先校对文字。'),
    row(action('在本机识别',recognize,'primary'),cancel('丢弃录音')))
  }
  async function start(){
   step='allow'
   show('等待麦克风授权',note('可以随时取消。授权后就开始录音。'),cancel())
   try{
    const Context=audioAPI()
    audio=new Context()
    if(!audio.createScriptProcessor)throw Error()
    // Both calls start in the same button gesture. A cancelled permission
    // request may still deliver a live stream long after this view disappears.
    const media=navigator.mediaDevices.getUserMedia(constraints).then(s=>{
     if(!here('allow')){silence(s);return}
     stream=s
     limit=setTimeout(()=>here('allow')?interrupt():finish(true),seconds*1000)
     const tracks=s.getAudioTracks()
     if(!tracks.length||tracks.some(t=>t.readyState==='ended'))throw Error()
     for(const t of tracks)t.onended=interrupt
    })
    await Promise.all([media,audio.resume()])
    if(!here('allow'))return
    if(!stream||audio.state!=='running')throw Error()
    pcm=recording(audio.sampleRate)
    source=audio.createMediaStreamSource(stream)
    // Keep raw samples inside this document. No MediaRecorder file, injected
    // script URL, or remote speech service is needed under the app's CSP.
    processor=audio.createScriptProcessor(2048,1,1)
    mute=audio.createGain();mute.gain.value=0
    processor.onaudioprocess=e=>{
     if(!here('record'))return
     try{pcm.add(e.inputBuffer);if(pcm.count===max)finish(true)}
     catch{interrupt()}
    }
    source.connect(processor);processor.connect(mute);mute.connect(audio.destination)
    audio.onstatechange=()=>{if(audio&&audio.state!=='running')interrupt()}
    step='record'
    const bar=el('progress'),time=el('span','0.0 / 20 秒','note')
    bar.max=seconds;bar.value=0;bar.setAttribute('aria-label','已录时长（秒）')
    meter=setInterval(()=>{
     if(!here('record'))return
     bar.value=pcm.count/hz
     time.textContent=bar.value.toFixed(1)+' / 20 秒'
    },200)
    show('正在录音',row(bar,time),note('到时只会关麦。录音需要你确认后才会识别。'),
     row(action('停止录音',()=>finish(),'primary'),cancel('丢弃录音')))
   }catch(e){
    if(here('allow')||here('record'))fail(e?.name==='NotAllowedError'?
     '麦克风权限未开启。可以继续打字，或在浏览器和系统中允许本机页面使用麦克风后重试。':
     '未能启动录音。请检查麦克风、浏览器支持和设备权限。')
   }
  }
  async function recognize(){
   step='working'
   show('正在本机识别',note('麦克风已关闭。文字会先留在这里供你校对。'),cancel('取消识别'))
   abort=new AbortController()
   try{
    const pending=c.request('dictation',{pcm:pcm.encode()},{signal:abort.signal})
    pcm.clear();pcm=null
    const result=await pending
    if(!here('working'))return
    abort=null
    if(typeof result?.text!=='string'||!result.text.trim())return fail('没有识别出文字。可以靠近麦克风重新录一段。')
    review(result.text)
   }catch{
    if(here('working'))fail('本机识别没有完成。录音已清除，可以重新录音或继续打字。')
   }
  }
  function review(text){
   step='review'
   const draft=el('textarea'),hint=note('')
   draft.value=text;draft.rows=3;draft.autocomplete='off';draft.spellcheck=false
   hint.setAttribute('role','status')
   function joined(){
    const before=textarea.value
    return before+(before&&!before.endsWith('\n')?'\n':'')+draft.value.trim()
   }
   function update(){
    const n=joined().length,limit=textarea.maxLength
    const issue=textarea.disabled||textarea.readOnly?'当前输入框不可编辑。':
     !draft.value.trim()?'请先写下要添加的文字。':
     limit>=0&&n>limit?'合并后超过 '+limit+' 字限制，请再精简 '+(n-limit)+' 字。':''
    merge.disabled=!!issue
    hint.textContent=issue||'会追加到当前草稿末尾，保留你刚输入的内容。不会自动发送。'
    return !issue
   }
   function apply(){
    if(!update())return
    const next=joined()
    close()
    textarea.value=next
    textarea.dispatchEvent(new Event('input',{bubbles:true}))
    if(textarea.isConnected)textarea.focus()
   }
   const merge=action('添加到草稿',apply,'primary','plus')
   edited=update
   textarea.addEventListener('input',edited)
   draft.oninput=update
   update()
   show('请核对识别结果',field('可修改文字',draft),hint,row(merge,cancel('丢弃文字')))
  }
  async function check(){
   show('正在检查本机识别能力',cancel())
   try{
    const status=await c.request('dictation')
    if(!here('check'))return
    if(status?.ready!==true)return fail(typeof status?.reason==='string'&&status.reason.trim()?
     status.reason:'本机识别尚未就绪。可以继续打字。')
    if(!navigator.mediaDevices?.getUserMedia||!audioAPI())return fail('当前浏览器无法录音，请使用支持麦克风的本机浏览器。')
    step='intro'
    show('本机语音输入',
     note('只在点「开始录音」并授权后打开麦克风，每段最多 20 秒。切到后台会丢弃录音。'),
     note('声音仅在内存中暂存。停止后由你决定是否在本机识别，文字经确认才会加入草稿。'),
     row(action('开始录音',start,'primary','mic'),cancel()))
   }catch{if(here('check'))fail('暂时无法检查本机识别能力，请稍后再试。')}
  }
  return check()
 }
 collapsed()
 return box
}
