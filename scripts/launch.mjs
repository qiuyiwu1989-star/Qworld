// Starts one local instance on demand. No login item, timer or separate installer.
import {fileURLToPath} from 'node:url'
import {join} from 'node:path'
import {spawn,execFileSync} from 'node:child_process'
import {existsSync,openSync,closeSync,readFileSync} from 'node:fs'
import {setTimeout as delay} from 'node:timers/promises'
import {portNumber,installKey,release} from '../server.mjs'
import {resolveBuild} from './switch-build.mjs'
import {serviceEnv} from './service-env.mjs'

process.umask(0o077)
const root=fileURLToPath(new URL('..',import.meta.url))
process.chdir(root)
const dir=join(root,'local'),key=installKey(dir),origin='http://127.0.0.1:'+portNumber
async function ping(){
 let r
 try{r=await fetch(origin+'/ping',{signal:AbortSignal.timeout(2500),redirect:'error'})}
 catch(e){
  if(e.cause?.code==='ECONNREFUSED')return false
  throw Error('本机端口暂时不能响应，未连接其他服务。请稍后再试。')
 }
 const info=await r.json().catch(()=>({}))
 if(!r.ok||info.app!=='YiVerse'||info.version!==1)throw Error('本机端口已被其他程序占用，没有停止该程序。')
 return true
}
async function api(route,body){
 const r=await fetch(origin+'/api/'+route,{method:body?'POST':'GET',redirect:'error',signal:AbortSignal.timeout(6500),
  headers:{'x-isle-key':key,origin,'content-type':'application/json'},body:body?JSON.stringify(body):undefined})
 const data=await r.json().catch(()=>({}))
 if(!r.ok)throw Error(r.status===401?'端口上是另一份懿世界，请在对应文件夹中打开。':data.error||'请在本机重新启动懿世界。')
 return data
}
function prepare(){
 if(existsSync('dist/app.js')&&existsSync('dist/index.html')&&existsSync('dist/release')&&readFileSync('dist/release','utf8').trim()===release)return
 try{execFileSync(process.execPath,['scripts/build.mjs'],{cwd:root,stdio:'ignore',timeout:90000,env:serviceEnv()})}
 catch{throw Error('本机客户端尚未就绪，请在懿世界目录执行 npm run build。原手帐已保留。')}
}
async function boot(action){
 if(action==='boot'){
  prepare()
  const file=join(dir,'service.log')
  const fd=openSync(file,'a',0o600)
  const child=spawn(process.execPath,['server.mjs'],{cwd:root,stdio:['ignore',fd,fd],detached:true,env:serviceEnv()})
  child.on('error',()=>{});child.unref();closeSync(fd)
  let ok=false
  for(let attempt=0;attempt<60;attempt++){
   await delay(190)
   if(await ping()){ok=true;break}
   if(child.exitCode!==null)break
  }
  if(!ok)throw Error('启动失败。请查看懿世界文件夹中的 local/service.log。')
 }
 const current=await api('revision')
 if(action!=='legacy'&&current.release!==release)throw Error('启动时检测到另一个版本，请从懿世界.app 重新打开。')
}
async function main(){
 const mode=process.argv[2]
 if(mode==='--stop'){
  if(!await ping()){console.log('懿世界已经关闭。');return}
  await api('stop',{});console.log('已停止本机服务，手帐保存在原位置。');return
 }
 if(mode==='--status'){
  if(!await ping()){console.log('懿世界尚未启动。');return}
  const r=await api('revision');console.log('本机服务已启动。'+(r.queueFault||''));return
 }
 const action=await resolveBuild({mode,release,ping,api})
 if(mode==='--version-state'){console.log(action);return}
 await boot(action)
 if(action==='legacy')console.log('保留了当前版本的会话。要切换到新版，请收好临时稿后双击懿世界.app。')
 if(mode!=='--no-open'){
  const {ticket}=await api('launch',{})
  if(!/^[0-9a-f]{48}$/.test(ticket))throw Error('无法生成临时入口，请重启懿世界。')
  try{execFileSync('/usr/bin/open',[origin+'/#join='+ticket],{stdio:'ignore',timeout:12000})}
  catch{throw Error('请设置本机默认浏览器，再双击“启动懿世界.command”。')}
 }
 console.log('懿世界已就绪。可以关闭这个窗口。')
}
main().catch(e=>{console.error(e.message.startsWith('fetch failed')?'无法连接本机服务，请稍后再次打开。':e.message);process.exitCode=1})
