// BROWSER=webkit node tests/dictate-browser.mjs  (or BROWSER=chromium)
// No app server, backend, storage, microphone permission or physical audio.
// Intercept every browser request and serve the entire page from memory.
import {build} from 'esbuild'
import {fileURLToPath} from 'node:url'
import {join} from 'node:path'
import {readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'

const root=fileURLToPath(new URL('../',import.meta.url))
const engine=process.env.BROWSER||'webkit'
assert.ok(['webkit','chromium'].includes(engine))
process.env.PLAYWRIGHT_BROWSERS_PATH??=join(root,'local/webkit')
const browsers=await import('playwright-core')
const bundle=await build({entryPoints:[join(root,'src/interface/dictate.js')],platform:'browser',
 format:'iife',globalName:'VoiceUI',target:'es2022',bundle:true,write:false,minify:true})
const base='http://127.0.0.1:42163/'
const files=new Map([
 [base,['text/html; charset=utf-8',`<!doctype html><html lang="zh-CN"><meta charset="utf-8">
 <meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/app.css">
 <body><form id="sheet"><label>本轮消息<textarea id="message" rows="3" maxlength="4000"></textarea></label>
 <section id="host"></section><button type="submit">预览并发送</button></form>
 <script src="/dictate.js"></script></body></html>`]],
 [base+'app.css',['text/css',await readFile(join(root,'src/interface/app.css'))]],
 [base+'dictate.js',['text/javascript',bundle.outputFiles[0].text]],
 [base+'favicon.ico',['image/x-icon','']]
])

function install(){
 const h=window.h={streams:[],contexts:[],checks:0,posts:[],aborts:0,inputs:0,sent:0,
  rate:48000,mode:'ok',text:'合成识别文字',violations:[],delays:new Map()}
 const expect=(what,why)=>{if(!what)h.violations.push(why)}
 const realTimeout=window.setTimeout.bind(window),clear=window.clearTimeout.bind(window)
 let id=-1
 window.setTimeout=(fn,delay,...args)=>{
  if(delay!==20000)return realTimeout(fn,delay,...args)
  h.delays.set(--id,fn);return id
 }
 window.clearTimeout=n=>{h.delays.delete(n);clear(n)}
 h.expire=()=>{for(const [id,fn] of h.delays){h.delays.delete(id);fn()}}
 class Audio {
  constructor(){
   h.contexts.push(this);this.state='suspended';this.sampleRate=h.rate;this.destination={}
  }
  async resume(){
   if(h.mode==='audioFail')throw Error('PRIVATE')
   if(h.mode==='waitAudio')await new Promise(r=>h.resume=r)
   if(this.state!=='closed')this.state='running'
  }
  node(){return {connect(to){this.to=to},disconnect(){this.to=null}}}
  createMediaStreamSource(stream){
   expect(h.streams.includes(stream),'unknown stream')
   if(h.mode==='graphFail')throw Error('PRIVATE')
   return this.source=this.node()
  }
  createScriptProcessor(size,nIn,nOut){
   expect(size===2048&&nIn===1&&nOut===1,'unexpected audio graph')
   return this.processor=this.node()
  }
  createGain(){return this.mute={...this.node(),gain:{value:1}}}
  async close(){this.state='closed'}
 }
 h.nativeCapture=typeof (window.AudioContext||window.webkitAudioContext)?.prototype?.createScriptProcessor==='function'
 for(const key of ['AudioContext','webkitAudioContext'])Object.defineProperty(window,key,{value:Audio,configurable:true})
 for(const key of ['webkitSpeechRecognition','SpeechRecognition','MediaRecorder']){
  Object.defineProperty(window,key,{value:class{constructor(){h.violations.push(key);throw Error('PRIVATE')}},configurable:true})
 }
 h.devices={async getUserMedia(options){
  h.permissions=(h.permissions||0)+1
  expect(options.video===false&&!!options.audio,'requested something other than audio')
  if(h.mode==='deny')throw new DOMException('PRIVATE','NotAllowedError')
  if(h.mode==='wait')await new Promise(resolve=>h.grant=resolve)
  const tracks=Array.from({length:2},()=>({readyState:'live',stops:0,
   stop(){this.stops++;this.readyState='ended'}}))
  const s={tracks,getTracks:()=>tracks,getAudioTracks:()=>h.mode==='noTracks'?[]:tracks}
  h.streams.push(s);return s
 }}
 Object.defineProperty(navigator,'mediaDevices',{value:h.devices,configurable:true})
 h.feed=(count,channels=[[.5],[0]],rate=h.rate)=>{
  const a=h.contexts.at(-1),node=a.processor
  expect(a.source.to===node&&node.to===a.mute&&a.mute.to===a.destination&&a.mute.gain.value===0,'audible graph')
  for(let i=0;i<count&&node.onaudioprocess;i+=2048){
   const length=Math.min(2048,count-i)
   const frames=channels.map(samples=>{
    const data=new Float32Array(length)
    if(samples.length===1)data.fill(samples[0])
    else for(let j=0;j<length;j++)data[j]=samples[(i+j)%samples.length]
    return data
   })
   node.onaudioprocess({inputBuffer:{sampleRate:rate,numberOfChannels:frames.length,length,getChannelData:i=>frames[i]}})
  }
 }
 h.client={async request(...args){
  const [route,body,options]=args
  expect(route==='dictation','unexpected endpoint')
  if(args.length===1){
   h.checks++
   if(h.mode==='checkFail')throw Error('PRIVATE')
   if(h.mode==='waitCheck')await new Promise(resolve=>h.checked=resolve)
   return {ready:h.mode!=='missing',reason:'本机语音包尚未就绪'}
  }
  expect(args.length===3&&Object.keys(body).join()==='pcm'&&Object.keys(options).join()==='signal','unexpected request data')
  expect(options.signal instanceof AbortSignal&&!options.signal.aborted,'bad signal')
  options.signal.addEventListener('abort',()=>h.aborts++)
  const raw=atob(body.pcm),bytes=Uint8Array.from(raw,c=>c.charCodeAt(0)),view=new DataView(bytes.buffer)
  expect(btoa(raw)===body.pcm&&bytes.length>=12800&&bytes.length<=640000,'wrong encoding or length')
  expect(h.released(),'submitted before releasing microphone')
  h.posts.push({size:bytes.length,samples:Array.from({length:8},(_,i)=>view.getInt16(i*2,true)),
   tail:view.getInt16(bytes.length-2,true)})
  if(h.mode==='recognizeFail')throw Error('PRIVATE')
  if(h.mode==='waitText')await new Promise(resolve=>h.resolveText=resolve)
  return {text:h.text}
 }}
 h.released=()=>h.streams.every(s=>s.tracks.every(t=>t.stops===1&&t.readyState==='ended'))&&
  h.contexts.every(a=>a.state==='closed'&&!a.source?.to&&!a.processor?.to&&!a.mute?.to&&!a.processor?.onaudioprocess)&&!h.delays.size
 h.mount=()=>{
  const form=document.getElementById('sheet'),msg=document.getElementById('message'),host=document.getElementById('host')
  form.onsubmit=e=>{e.preventDefault();h.sent++}
  msg.oninput=()=>h.inputs++
  form.oninput=e=>{if(e.target===msg)h.bubbled=(h.bubbled||0)+1}
  const box=window.VoiceUI.dictate(h.client,msg)
  expect(box.tagName==='DIV','dictation must return div')
  host.replaceChildren(box)
 }
 h.hide=()=>{
  Object.defineProperty(document,'hidden',{value:true,configurable:true})
  document.dispatchEvent(new Event('visibilitychange'))
  delete document.hidden
  document.dispatchEvent(new Event('visibilitychange'))
 }
}
const browser=await browsers[engine].launch({headless:true})
const failures=[]
try{
 const context=await browser.newContext({viewport:{width:320,height:740},permissions:[],serviceWorkers:'block'})
 await context.route('**/*',route=>{
  if(process.env.DEBUG_TEST)console.log('request',route.request().url())
  const item=files.get(route.request().url())
  if(!item){failures.push('unexpected browser request');return route.abort()}
  return route.fulfill({contentType:item[0],body:item[1],headers:{
   'Permissions-Policy':'camera=(), microphone=(), geolocation=()',
   'Content-Security-Policy':"default-src 'self'; script-src 'self'; connect-src 'none'; form-action 'none'; object-src 'none'",
   'Cache-Control':'no-store'}})
 })
 await context.addInitScript(install)
 const page=await context.newPage()
 page.on('pageerror',e=>failures.push(e.message))
 page.setDefaultTimeout(5500)
 const action=name=>page.getByRole('button',{name,exact:true})
 const click=name=>action(name).click()
 const see=text=>page.getByText(text,{exact:false}).first().waitFor({state:'visible'})
 const host=page.locator('#host'),msg=page.locator('#message'),preview=host.locator('textarea')
 const run=(fn,arg)=>page.evaluate(fn,arg)
 const counts=()=>run(()=>[h.checks,h.permissions||0,h.posts.length,h.inputs,h.sent,h.aborts])
 const clean=async()=>{
  assert.ok(await run(()=>h.released()),'audio resource still in use')
  assert.deepEqual(await run(()=>h.violations),[])
  assert.deepEqual(failures,[])
  assert.equal(await run(()=>h.sent),0)
  assert.ok(!(await host.textContent()).includes('PRIVATE'))
  assert.ok(await run(()=>document.documentElement.scrollWidth<=innerWidth),'horizontal overflow')
 }
 const reset=async(mode='ok')=>{
  await page.goto(base,{waitUntil:'domcontentloaded'})
  await run(mode=>{h.mode=mode;h.mount()},mode)
  assert.ok(await run(()=>h.nativeCapture),'browser does not support tested capture primitive')
  assert.deepEqual(await counts(),[0,0,0,0,0,0])
  assert.equal((await host.textContent()).trim(),'语音输入')
 }
 const intro=async()=>{
  await click('语音输入')
  await see('仅在内存中暂存')
  assert.deepEqual(await counts(),[1,0,0,0,0,0])
 }
 const begin=async()=>{
  await intro();await click('开始录音')
 }
 const record=async()=>{
  await begin();await see('正在录音')
  assert.ok(await run(()=>!h.released()))
  assert.equal(await host.locator(':scope > div').getAttribute('aria-busy'),'true')
 }
 const feed=n=>run(n=>h.feed(n),n)
 const done=async()=>{
  await record();await feed(24000);await click('停止录音')
  await clean();assert.equal(await run(()=>h.posts.length),0)
 }
 const recognize=()=>click('在本机识别')

 await reset('missing')
 await click('语音输入');await see('本机语音包尚未就绪')
 assert.deepEqual(await counts(),[1,0,0,0,0,0]);await clean()
 await reset('checkFail')
 await click('语音输入');await see('暂时无法检查');await clean()
 await reset('waitCheck')
 await click('语音输入');await click('取消')
 await run(()=>h.checked());await action('语音输入').waitFor()
 assert.equal(await action('开始录音').count(),0);await clean()
 await reset()
 await intro();await click('取消');await clean()
 assert.deepEqual(await counts(),[1,0,0,0,0,0])
 for(const mode of ['deny','graphFail','audioFail','noTracks']){
  await reset(mode);await begin()
  await see(mode==='deny'?'权限未开启':'未能启动录音')
  await clean();assert.deepEqual(await counts(),[1,1,0,0,0,0])
 }
 for(const how of ['cancel','replace','background','slowAudio']){
  await reset(how==='slowAudio'?'waitAudio':'wait')
  await begin();await see('等待麦克风授权')
  if(how==='cancel')await click('取消')
  if(how==='replace')await run(()=>{VoiceUI.stopDictation();h.mount()})
  if(how==='background')await run(()=>h.hide())
  if(how==='slowAudio')await run(()=>{VoiceUI.stopDictation();h.resume()})
  else await run(()=>h.grant())
  await action('语音输入').waitFor()
  assert.equal(await run(()=>h.streams.length),1)
  await clean();assert.deepEqual(await counts(),[1,1,0,0,0,0])
 }
 console.log(engine,'检查、拒绝、晚到的授权和音频启动错误均可安全退出')

 for(const how of ['discard','detach','background','pagehide','blur','ended','badSample','redraw']){
  await reset();await record();await feed(24000)
  if(how==='discard')await click('丢弃录音')
  else await run(how=>{
   if(how==='detach')document.getElementById('host').replaceChildren()
   if(how==='background')h.hide()
   if(how==='pagehide'||how==='blur')window.dispatchEvent(new Event(how))
   if(how==='ended')h.streams[0].tracks[0].onended()
   if(how==='badSample')h.feed(1,[[NaN]])
   if(how==='redraw'){VoiceUI.stopDictation();VoiceUI.stopDictation();h.mount()}
  },how)
  await clean()
  assert.deepEqual(await counts(),[1,1,0,0,0,0])
 }
 await reset();await done();await click('丢弃录音');await clean()
 assert.deepEqual(await counts(),[1,1,0,0,0,0])
 await reset();await record();await feed(24000)
 await run(()=>h.expire())
 await see('已到时限');await clean()
 assert.equal(await run(()=>h.posts.length),0)
 await click('丢弃录音')
 console.log(engine,'丢弃、后台、设备断开、离开、重复清理和墙钟上限都关麦且不提交')

 await reset();await run(()=>h.rate=44100);await record();await feed(17639);await click('停止录音')
 await see('不足 0.4 秒');await clean()
 assert.equal(await action('在本机识别').count(),0)
 await reset();await run(()=>h.rate=44100);await record();await feed(17640);await click('停止录音')
 assert.equal(await run(()=>h.posts.length),0);await recognize()
 assert.deepEqual(await run(()=>h.posts),[{size:12800,samples:Array(8).fill(8192),tail:8192}])
 await click('丢弃文字');await clean()
 await reset();await run(()=>h.rate=16000);await record()
 await run(()=>h.feed(6400,[[-1,1,-.25,.5,0,1.5,-2,.125]]))
 await click('停止录音');await recognize();await clean()
 assert.deepEqual(await run(()=>h.posts),[{size:12800,samples:[-32768,32767,-8192,16384,0,32767,-32768,4096],tail:4096}])
 await reset();await record();await feed(980000)
 await see('已到时限');await clean()
 assert.equal(await run(()=>h.posts.length),0)
 await recognize();await clean()
 assert.deepEqual(await run(()=>h.posts),[{size:640000,samples:Array(8).fill(8192),tail:8192}])
 console.log(engine,'0.4 至 20 秒、16/44.1/48 kHz、单声道、PCM16LE 和标准 base64 均已核对')

 for(const how of ['cancel','background','replace']){
  await reset('waitText');await done();await recognize()
  await see('正在本机识别')
  if(how==='cancel')await click('取消识别')
  else if(how==='background')await run(()=>h.hide())
  else await run(()=>{VoiceUI.stopDictation();h.mount()})
  await run(()=>h.resolveText())
  await clean()
  assert.equal(await preview.count(),0);assert.equal(await msg.inputValue(),'')
  assert.deepEqual(await counts(),[1,1,1,0,0,1])
 }
 await reset('recognizeFail');await done();await recognize();await see('识别没有完成');await clean()
 await reset();await done();await run(()=>h.text=' ');await recognize();await see('没有识别出文字');await clean()
 await reset('waitText');await done();await recognize()
 await msg.fill('识别时刚刚打下的字')
 await run(()=>h.resolveText())
 assert.equal(await preview.inputValue(),'合成识别文字')
 assert.equal(await msg.inputValue(),'识别时刚刚打下的字')
 await preview.fill('我校对过的内容')
 await msg.fill('最后的草稿')
 await run(()=>document.getElementById('message').select())
 await click('添加到草稿')
 assert.equal(await msg.inputValue(),'最后的草稿\n我校对过的内容')
 assert.equal(await run(()=>h.bubbled),3)
 assert.deepEqual(await counts(),[1,1,1,3,0,0])
 assert.equal(await host.locator('[aria-busy=true]').count(),0)
 await clean()
 await reset();await done();await run(()=>h.text='长'.repeat(4001));await recognize()
 assert.equal((await preview.inputValue()).length,4001)
 assert.ok(await action('添加到草稿').isDisabled())
 await see('超过 4000 字限制')
 await preview.fill('字'.repeat(3998));await msg.fill('两个')
 assert.ok(await action('添加到草稿').isDisabled())
 await msg.fill('一');assert.ok(await action('添加到草稿').isEnabled())
 await run(()=>document.getElementById('message').value='刚增')
 await click('添加到草稿')
 assert.equal(await msg.inputValue(),'刚增')
 assert.ok(await action('添加到草稿').isDisabled())
 await preview.fill('编辑后');await click('添加到草稿')
 assert.equal(await msg.inputValue(),'刚增\n编辑后')
 await clean()
 assert.deepEqual(await run(()=>[localStorage.length,sessionStorage.length]),[0,0])
 console.log(engine,'迟到的识别结果无效，校对后仅追加到最新输入，超长保留原文，不自动发送或持久化')
 await context.close()
}finally{await browser.close()}
