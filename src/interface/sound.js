import {el,btn,primary,row,p,title,note,copy,link,field,wrap,disclose,say,error} from './dom.js'
const layers={}
let enabled=false,volumes={},readout=null
function adjust(){
 const playing=[]
 for(const [key,file] of [['sound','shore'],['music','waltz']]){
  const volume=volumes[key]/100||0
  if(!enabled||!volume||document.hidden){layers[key]?.pause();continue}
  const a=layers[key]??=new Audio('/'+file+'.mp3')
  a.loop=true;a.volume=volume
  playing.push(a.play())
 }
 return Promise.all(playing)
}
export function audioChanged(next){
 if(volumes.sound===next.sound&&volumes.music===next.music)return
 volumes={music:next.music,sound:next.sound}
 adjust().catch(()=>{enabled=false;adjust();say('请在声音设置里点一次播放。')})
}
export function stopReading(){
 if(!readout)return
 const prev=readout;readout=null;prev.dispose()
}
document.addEventListener('visibilitychange',()=>{
 if(document.hidden)stopReading()
 adjust().catch(()=>{enabled=false;adjust()})
})
function silence(){enabled=false;adjust();stopReading()}
window.addEventListener('pagehide',silence)
export function soundPanel(c){
 const s=c.state().settings
 const slider=(key,name)=>{
  const v=el('output',s[key]+'%'),r=el('input')
  r.type='range';r.min=0;r.max=100;r.step=1;r.value=s[key];r.setAttribute('aria-label',name)
  r.oninput=()=>{v.textContent=r.value+'%';if(layers[key])layers[key].volume=Number(r.value)/100}
  r.onchange=async()=>{try{await c.setting({[key]:Number(r.value)})}catch(e){error(e);adjust()}}
  return field(name,row(r,v))
 }
 c.render('声音和朗读',note('每次进岛由你决定是否播放，切到其他标签页会暂停。两条音轨可以分别调节。'),
 slider('sound','海岸 · 浪声和鸟鸣'),slider('music','风铃岛小曲 · 吉他与钢琴'),
 row(primary(enabled?'暂停声音':'播放岛上声音',async()=>{
  if(enabled){silence();c.repaint();return}
  const patch=!volumes.sound&&!volumes.music?{sound:35,music:20}:null
  if(patch)volumes=patch
  enabled=true
  try{await adjust();if(patch)await c.setting(patch)}catch{silence();say('播放未成功，请再点一次播放。',true)}
  c.repaint()
 },'voice'),btn('全部静音',async()=>{silence();await c.setting({sound:0,music:0});c.repaint()})),
 title('普通话朗读'),p('在书架、委托和对话中点「朗读」，使用这台 Mac 的系统声音。关闭朗读页立即停止。'),
 btn('试听系统声音',()=>c.open('speak',{text:'欢迎来到风铃岛。你今天想和谁一起，把哪个问题弄明白？'})),
 disclose('怎样用语音输入？',p('在对话里点「语音输入」。同意并点「开始录音」后才会申请麦克风，每段最长 20 秒。停止后由你决定要不要在本机识别，确认文字后再加入草稿。音频不写入手帐。还可以用 Mac 系统听写，是否联网取决于系统设置。')))
}
function split(text){
 const parts=[]
 let cur=''
 for(const ch of text||''){
  cur+=ch
  if(cur.length>=490||cur.length>=180&&/[。；？！\n.!?]/.test(ch)){
   if(cur.trim())parts.push(cur.trim())
   cur=''
  }
 }
 if(cur.trim())parts.push(cur.trim())
 return parts
}
export function speak(c,{text}){
 const parts=split(text),a=el('audio'),status=note('准备就绪 · '+parts.length+' 段')
 if(!parts.length)return c.render('朗读',note('还没有可以朗读的文字。'))
 a.controls=true;a.hidden=true
 let pos=0,url=null
 const cleanup=()=>{
  a.pause();a.onended=null;a.removeAttribute('src');a.load();a.hidden=true
  if(url)URL.revokeObjectURL(url);url=null
  status.textContent='已停止'
 }
 const instance={dispose:cleanup}
 const start=async()=>{
  if(readout)return
  readout=instance
  const next=async()=>{
   if(readout!==instance)return
   if(pos>=parts.length){stopReading();pos=0;status.textContent='已读完';return}
   status.textContent='正在准备第 '+(pos+1)+' 段，共 '+parts.length+' 段'
   try{
    const sound=await c.request('voice',{text:parts[pos]})
    if(readout!==instance||!c.visible())return
    if(url)URL.revokeObjectURL(url)
    a.onended=()=>{pos++;next()}
    a.src=url=URL.createObjectURL(sound);a.hidden=false
    status.textContent='第 '+(pos+1)+' / '+parts.length+' 段'
    try{await a.play()}catch{status.textContent='请点播放按钮朗读第 '+(pos+1)+' 段'}
   }catch(e){if(readout===instance){stopReading();status.textContent=e.message}}
  }
  await next()
 }
 c.render('本机朗读',note('使用 macOS 系统声音“婷婷”，文字只交给本机朗读服务。'),row(primary('开始朗读',start,'voice'),btn('停止朗读',()=>{stopReading();pos=0})),status,a,copy(text))
}
