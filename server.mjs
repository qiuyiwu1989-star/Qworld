import {recheck} from './src/eval/replay.mjs'
import {createVisits} from './src/visit/server.mjs'
import {createRelay} from './src/device/index.js'
import {roleEvidence} from './src/device/evidence.js'
import {speech} from './src/bridge/voice.js'
import {dictationStatus,dictateLocally} from './src/bridge/dictation.js'
import {generate,stopQwen,localProbe} from './src/bridge/qwen.js'
import {makeIsland} from './src/island/mind.js'
import {TextServiceError,probe} from './src/bridge/text.js'
import http from 'node:http'
import {readFileSync as read, writeFileSync as write,existsSync,mkdirSync} from 'node:fs'
import {randomBytes,timingSafeEqual} from 'node:crypto'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {resolve,join} from 'node:path'
import {createLibrary} from './src/library/index.js'
import {readWorkLinks} from './src/library/links.mjs'
import {createEngine} from './src/runtime/engine.js'
import {openStore,backup,must,string,plain,InputError} from './src/runtime/store.js'
import {dayKey,textProviders,role} from './src/shared/catalog.js'
const root=fileURLToPath(new URL('.',import.meta.url))
// Capture the running build once. Editing the source tree must not convince a
// still-running process that it already supports a newer journal protocol.
export const release=JSON.parse(read(join(root,'package.json'),'utf8')).version
export const portNumber=47826
const readJSON=(name,empty)=>existsSync(name)?JSON.parse(read(name,'utf8')):empty
export function installKey(folder){
 mkdirSync(folder,{recursive:true,mode:0o700})
 const file=join(folder,'session')
 if(!existsSync(file))write(file,randomBytes(32).toString('hex'),{flag:'wx',mode:0o600})
 const key=read(file,'utf8').trim();if(!/^[0-9a-f]{64}$/.test(key))throw Error('本地访问文件格式错误')
 return key
}
export function makeHistory(raw){
 const rows=raw?.rows||[]
 return {at:raw?.at||'',items:rows.map(r=>({id:r.id,topic:r.topic,date:r.ts?.slice(0,10)||'',last:r.last?.slice(0,10)||'',to:r.to||'',from:r.from||'',by:r.by||'',state:r.state||''}))}
}
function reply(res,status,body,mime='application/json; charset=utf-8'){
 res.writeHead(status,{'Content-Type':mime})
 res.end(Buffer.isBuffer(body)?body:JSON.stringify(body))
}
const trusted=(value,secret)=>{
 const a=Buffer.from(value||''),b=Buffer.from(secret)
 return a.length===b.length&&timingSafeEqual(a,b)
}
async function parse(req,limit){
 must(req.headers['content-type']?.split(';')[0]==='application/json','仅支持 JSON',415)
 let bytes=0,buffers=[]
 for await(const chunk of req){bytes+=chunk.length;must(bytes<=limit,'文件太大',413);buffers.push(chunk)}
 let body
 try{body=JSON.parse(Buffer.concat(buffers).toString('utf8'))}catch{must(false,'无法读取 JSON')}
 must(plain(body),'请求内容不符合要求')
 return body
}
// Disk readiness is synchronous. A first visit can arrive while the optional
// clients are still checking their own accounts, before the journal changes.
export function startingProviders(){
 return textProviders.map(name=>name==='qwen'?{...localProbe(),checkedAt:Date.now()}:
  {name,ready:false,checking:true,reason:'核对客户端中'})
}
export async function serve({port=portNumber,folder=join(root,'local'),dir=join(root,'dist'),key=installKey(folder),library=createLibrary(readJSON(join(root,'local/library.json'),[])),history=makeHistory(readJSON(join(root,'local/history.json'),{})),model,providers,islandModel}={}){
 const pages=new Map([['/',['index.html','text/html']],['/app.js',['app.js','text/javascript']],['/app.css',['app.css','text/css']],['/plan',['plan.html','text/html']],['/fallback.webp',['fallback.webp','image/webp']],['/favicon.svg',['favicon.svg','image/svg+xml']]])
 for(let i=0;i<6;i++)pages.set('/face-'+i+'.png',['face-'+i+'.png','image/png'])
 for(let n of ['shore','waltz'])pages.set('/'+n+'.mp3',[n+'.mp3','audio/mpeg'])
 pages.set('/Three-LICENSE.txt',['Three-LICENSE.txt','text/plain'])
 const workFor=readWorkLinks()
 const visits=createVisits(dir)
 const tickets=new Map(),readings=new Set()
 // Only the owner's authenticated revision call can wait. Reserve browser
 // connections for actions and never send work contents with a wake-up.
 const watchers=new Set()
 const notify=()=>{for(const finish of watchers)finish()}
 function untilEdit(res){
  return new Promise(resolve=>{
   const finish=()=>{
    clearTimeout(timeout);watchers.delete(finish);res.off('close',finish);resolve()
   }
   const timeout=setTimeout(finish,1300)
   res.once('close',finish)
   watchers.add(finish)
  })
 }
 let origin,store,engine,probing,relay,island,closing=false
 const devices=()=>relay??=createRelay({folder:join(folder,'device'),getState:()=>store.state})
 const channels=providers||startingProviders()
 function check(){
  if(providers)return Promise.resolve(providers)
  if(!probing)probing=Promise.all(textProviders.map(probe)).then(a=>{channels.splice(0,channels.length,...a.map(x=>({...x,checkedAt:Date.now()})));return channels}).finally(()=>{probing=null})
  return probing
 }
 const server=http.createServer({requestTimeout:30000,headersTimeout:10000},async(req,res)=>{
  try{
   res.setHeader('Cache-Control','no-store')
   res.setHeader('X-Content-Type-Options','nosniff')
   res.setHeader('Referrer-Policy','no-referrer')
   res.setHeader('X-Frame-Options','DENY')
   res.setHeader('Permissions-Policy','camera=(), microphone='+(req.url==='/'&&dictationStatus().ready?'(self)':'()')+', geolocation=()')
   res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'"+(req.url==='/plan'?" 'unsafe-inline'":"")+"; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; media-src 'self' blob:; object-src 'none'; frame-ancestors 'none'; form-action 'none'; base-uri 'none'")
   must(origin&&'http://'+req.headers.host===origin,'仅限本机地址',403)
   const {pathname:path,searchParams:params}=new URL(req.url,origin)
   if(path==='/ping'&&req.method==='GET')return reply(res,200,{app:'YiVerse',version:1})
   if(req.method==='GET'&&pages.has(path)){
    const [file,mime]=pages.get(path)
    must(existsSync(join(dir,file)),'前端文件尚未生成',404)
    if(mime==='audio/mpeg'){
     const data=read(join(dir,file))
     res.setHeader('Accept-Ranges','bytes')
     const range=req.headers.range
     if(range){
      const match=/^bytes=(\d*)-(\d*)$/.exec(range)
      const start=match?.[1]?Number(match[1]):Math.max(0,data.length-Number(match?.[2]))
      const end=match?.[2]&&match[1]?Math.min(Number(match[2]),data.length-1):data.length-1
      if(!match||!Number.isSafeInteger(start)||start>end){
       res.setHeader('Content-Range','bytes */'+data.length);return reply(res,416,{error:'范围无效'})
      }
      res.setHeader('Content-Range','bytes '+start+'-'+end+'/'+data.length)
      res.setHeader('Content-Length',end-start+1)
      return reply(res,206,data.subarray(start,end+1),mime)
     }
     res.setHeader('Content-Length',data.length)
     return reply(res,200,data,mime)
    }
    return reply(res,200,read(join(dir,file)),mime+(/^(image|audio)/.test(mime)?'':'; charset=utf-8'))
   }
   must(path.startsWith('/api/'),'未找到入口',404)
   must(!req.headers.origin||req.headers.origin===origin,'来源不符',403)
   if(path==='/api/pair'&&req.method==='POST'){
    must(req.headers.origin===origin&&engine&&!closing,'请重新启动本机入口',403)
    const id=req.headers['x-isle-key'],expires=tickets.get(id)
    tickets.delete(id)
    must(expires&&expires>=Date.now(),'这次进岛链接已用过或已过期，请重新双击启动入口',401)
    return reply(res,200,{session:key})
   }
   must(trusted(req.headers['x-isle-key'],key),'请从本机启动入口重新进岛',401)
   must(!closing,'服务正在关闭',503)
   must(engine,'正在加载本地存档',503)
   const route=path.slice(5)
   if(req.method==='GET'){
    if(route==='dictation')return reply(res,200,dictationStatus())
    if(route==='visit')return reply(res,200,visits.info())
    if(route==='relay')return reply(res,200,devices().list())
    if(route==='role-evidence'){
     const id=params.get('role')
     const person=role(id,store.state.guests)
     must(params.size===1&&person&&(!person.status||person.status==='active'),'请从在岗伙伴这里查看接力记录',404)
     const available=relay||existsSync(join(folder,'device','relay.sqlite'))
     return reply(res,200,roleEvidence(available?devices().list():{devices:[],tickets:[]},id))
    }
    if(route==='device-kit'){
     must(existsSync(join(dir,'device.zip')),'暂时没有设备工具包',404)
     return reply(res,200,read(join(dir,'device.zip')),'application/zip')
    }
    if(route==='plan'){
     const data=readJSON(join(dir,'plan-data.json'),null)
     must(data?.items?.length===64,'请先构建计划',404)
     return reply(res,200,data)
    }
    if(route==='state')return reply(res,200,engine.getState())
    if(route==='revision'){
     if(params.has('after')){
      const after=params.get('after')
      must(params.size===1&&/^(0|[1-9]\d*)$/.test(after)&&Number.isSafeInteger(Number(after)),'进度编号无效')
      if(Number(after)===store.state.revision&&watchers.size<3&&!res.destroyed)await untilEdit(res)
      if(res.destroyed)return
      must(!closing,'服务正在关闭',503)
     }
     return reply(res,200,{revision:store.state.revision,queueFault:engine.queueFault,day:dayKey(),release})
    }
    if(route==='backup')return reply(res,200,backup(store.state))
    if(route==='history')return reply(res,200,history)
    if(route==='shelf-size')return reply(res,200,{count:library.items.length})
    if(route==='shelves')return reply(res,200,library.items)
    if(route==='find'){
     const q=string(params.get('q')||'',240,false),kind=params.get('kind')||undefined
     const items=library.search(q,{kind,limit:320})
     const extra=q&&!items.length?library.related?.(q,{kind,limit:20})||[]:[]
     return reply(res,200,{items,extra})
    }
    if(route==='card'){
     const item=library.get(params.get('id'));must(item,'资料已移除',404)
     return reply(res,200,{item,work:workFor(item),citation:library.cite(item.id,string(params.get('q')||'',240,false))})
    }
    must(false,'无此查询',404)
   }
   must(req.method==='POST'&&req.headers.origin===origin,'仅允许同源提交',403)
   const body=await parse(req,['inspect','restore'].includes(route)?50*1024*1024:route==='dictation'?855000:190000)
   must(!closing,'服务正在关闭',503)
   if(route==='island-talk'){
    must(!params.size,'请只发送本轮问题')
    const controller=new AbortController()
    const send=data=>{if(!res.destroyed&&!res.writableEnded)res.write(JSON.stringify(data)+'\n')}
    res.writeHead(200,{'Content-Type':'application/x-ndjson; charset=utf-8'})
    const abort=()=>controller.abort()
    res.once('close',abort);readings.add(controller)
    try{
     const result=await island.speak(body,controller.signal,send)
     send({kind:'answer',result})
    }catch(err){
     const message=err instanceof InputError||err instanceof TextServiceError?err.message:'这轮对话没有完成。没有发送到外部服务。'
     send({kind:'error',message})
    }finally{
     readings.delete(controller)
     if(!res.destroyed)res.end()
    }
    return
   }
   if(['island-place','island-bring','island-approve','island-keep','island-forget'].includes(route))must(!params.size,'只接收本次岛上对话编号')
   if(route==='island-place')return reply(res,200,island.place(body))
   if(route==='island-bring')return reply(res,200,island.bring(body))
   if(route==='island-approve')return reply(res,200,{result:island.approve(body),state:engine.getState()})
   if(route==='island-keep')return reply(res,200,{result:island.keep(body),state:engine.getState()})
   if(route==='island-forget')return reply(res,200,island.forget(body))
   if(route==='shelf-probe'){
    must(!Object.keys(body).length&&!params.size,'书架自检只接受固定试题')
    const {probeShelf}=await import('./src/library/probe.mjs')
    return reply(res,200,await probeShelf())
   }
   if(route==='recheck')return reply(res,200,await recheck(body,()=>store.state.pickedCases||[]))
   if(route==='launch'){
    const at=Date.now()
    for(const [id,expiry] of tickets)if(expiry<at)tickets.delete(id)
    if(tickets.size>8)tickets.delete(tickets.keys().next().value)
    const ticket=randomBytes(24).toString('hex')
    tickets.set(ticket,at+120000)
    return reply(res,200,{ticket})
   }
   if(route==='visit'){
    must(['begin','revoke'].includes(body.action),'请选择创建或结束')
    const result=body.action==='begin'?await visits.begin(body.place):visits.revoke(body.id)
    return reply(res,200,{result,state:engine.getState()})
   }
   if(route==='dictation'){
    must(!params.size,'请使用本机语音输入')
    const controller=new AbortController()
    res.once('close',()=>controller.abort())
    readings.add(controller)
    try{return reply(res,200,await dictateLocally(body,controller.signal))}
    finally{readings.delete(controller)}
   }
   if(route==='voice'){
    const controller=new AbortController()
    res.once('close',()=>controller.abort())
    readings.add(controller)
    try{return reply(res,200,await speech(body.text,controller.signal),'audio/wav')}
    finally{readings.delete(controller)}
   }
   if(route==='stop'){
    must(!island.working&&!store.state.jobs.some(j=>['queued','running'].includes(j.status)),'请先在设置中暂停接单，或等所有任务完成。',409)
    reply(res,200,{stopped:true})
    close()
    return
   }
   if(route.startsWith('relay/')){
    const result=devices().action(route.slice(6),body)
    return reply(res,200,{result,state:engine.getState()})
   }
   if(route==='probe')await check()
   const epoch=store.islandEpoch
   const result=route==='probe'?null:engine.action(route,body)
   if(store.islandEpoch!==epoch)island.clear()
   return reply(res,200,{result:result??null,state:engine.getState()})
  }catch(e){
   if(res.headersSent||res.destroyed)return
   if(!e.status)console.error('请求处理失败',e.code||e.name)
   reply(res,e.status||500,{error:e.status?e.message:'本地服务无法完成操作，请保留输入并重试'})
  }
 })
 await new Promise((ok,bad)=>{server.once('error',bad);server.listen(port,'127.0.0.1',ok)})
 origin='http://127.0.0.1:'+server.address().port
 try{
  store=openStore(join(folder,'island.sqlite'))
  engine=createEngine({store,library,model,providers:channels,notify,benchmarks:readJSON(join(root,'src/eval/report.json'),{}).cases||[]})
  island=makeIsland({engine,library,infer:islandModel||generate,
   available:()=>channels.some(c=>c.name==='qwen'&&c.ready)&&
     (!!islandModel||(!providers&&!model&&localProbe().ready))})
  await check()
 }catch(e){server.close();throw e}
 function close(){
  if(closing)return
  closing=true;notify();for(const r of readings)r.abort()
  island?.clear();visits.close();relay?.close();engine.shutdown();if(!providers)stopQwen();server.close();server.closeIdleConnections();store.close()
 }
 return {origin,key,close,store,engine}
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 process.umask(0o077)
 const {origin,close}=await serve()
 console.log('懿世界已就绪 '+origin+' · 仅本机访问')
 for(const sig of ['SIGTERM','SIGINT'])process.once(sig,close)
}
