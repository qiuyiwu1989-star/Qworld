// The model only sees a string. No local paths, URLs, tool calls or flags are
// accepted from model output. This helper never listens on a TCP port.
import http from 'node:http'
import {spawn} from 'node:child_process'
import {existsSync,mkdtempSync,rmSync,statSync,accessSync,constants} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {setTimeout as wait} from 'node:timers/promises'
import {TextServiceError} from './text.js'

const folder=fileURLToPath(new URL('../../local/offline/',import.meta.url))
const binary=folder+'llama-b13733/llama-server'
const weights=folder+'Qwen3-4B-Instruct-2507-Q4_K_M.gguf'
export const maxChars=4800
const lost='本机千问没有完成这次回答。请缩短问题或稍后再试。没有改用外部通道。'
const failure=msg=>new TextServiceError(msg)
export function localProbe(){
 let installed=false
 try{accessSync(binary,constants.X_OK);installed=statSync(weights).size===2497281120}catch{}
 const ready=installed&&process.env.YIVERSE_QWEN_DISABLED!=='1'&&process.platform==='darwin'&&process.arch==='arm64'
 return {name:'qwen',installed,ready,maxChars,reason:ready?'Qwen3-4B · 本机离线 · 无需账号':installed?'本机千问未启用':'可选离线组件还未安装'}
}

const clean=s=>s.replaceAll('<|','＜|').replaceAll('|>','|＞').replace(/\u0000/g,' ')
export function formatText(prompt,system='用简体中文直接回答。只依据提供的内容，不编造来源，信息不足时说明。不要透露思考过程。'){
 if(typeof prompt!=='string'||!prompt.trim()||prompt.length>maxChars)throw failure('本机千问一次最多接收 '+maxChars+' 字的完整提示，请减少材料。')
 return '<|im_start|>system\n'+clean(system)+'<|im_end|>\n<|im_start|>user\n'+clean(prompt)+'<|im_end|>\n<|im_start|>assistant\n'
}
function request(socketPath,body,signal){
 return new Promise((resolve,reject)=>{
  const request=http.request({socketPath,path:body?'/completion':'/health',agent:false,signal,
   method:body?'POST':'GET',headers:{'Content-Type':'application/json','Connection':'close'}},res=>{
    let data=''
    res.setEncoding('utf8')
    res.on('error',reject)
    res.on('data',s=>{data+=s;if(data.length>280000)res.destroy(failure(lost))})
    res.on('end',()=>{
     try{if(res.statusCode!==200)throw Error();resolve(JSON.parse(data))}catch{reject(failure(lost))}
    })
   })
  request.on('error',reject)
  request.end(body?JSON.stringify(body):undefined)
 })
}
let instance=null,exitBound=false
function terminate(proc){
 if(!proc||proc.stopping)return
 proc.stopping=true
 clearTimeout(proc.timer)
 if(instance===proc)instance=null
 proc.child.kill('SIGTERM')
 proc.killTimer=setTimeout(()=>proc.child.kill('SIGKILL'),1800)
 proc.killTimer.unref()
}
export function stopQwen(){terminate(instance)}
function start(){
 // A short private socket name also works on macOS with a long TMPDIR.
 const dir=mkdtempSync('/tmp/yiv-q-'),socketPath=dir+'/local.sock'
 const args=['--host',socketPath,'-m',weights,'--offline','--no-ui','--no-agent','--no-ui-mcp-proxy',
  '--no-cache-prompt','--no-slots','--no-warmup','--no-cache-idle-slots','--cache-ram','0',
  '--no-context-shift','-fit','off','--parallel','1','-t','4','-c','16384','--log-disable']
 let child
 try{child=spawn(binary,args,{cwd:dir,env:{HOME:dir,TMPDIR:dir,LANG:'en_US.UTF-8',PATH:'/usr/bin:/bin'},stdio:'ignore',shell:false})}
 catch{rmSync(dir,{recursive:true,force:true});throw failure(lost)}
 const proc={socketPath,child,ready:false,stopping:false}
 if(!exitBound){exitBound=true;process.once('exit',()=>{if(instance)instance.child.kill('SIGKILL')})}
 child.on('error',()=>{proc.dead=true})
 child.once('close',()=>{
  proc.dead=true
  clearTimeout(proc.timer);clearTimeout(proc.killTimer)
  if(instance===proc)instance=null
  try{rmSync(dir,{recursive:true,force:true})}catch{}
 })
 instance=proc
 return proc
}
export function readGenerated(value){
 const {content,stop_type:why,tokens_evaluated:input,tokens_predicted:output}=value||{}
 if(why==='limit'||value?.truncated)throw failure('回答超出本机长度上限，未当成完整结果，请缩小范围。')
 if(!['eos','word'].includes(why)||typeof content!=='string'||!content.trim()||!Number.isSafeInteger(input)||!Number.isSafeInteger(output)||input<1||output<1)throw failure(lost)
 if(/<\/?think>|<\|(?:im_start|im_end|endoftext)\|>/.test(content))throw failure('本机回答格式异常，已停止展示。请换个问法。')
 return {text:content.trim(),usage:{input,output,usd:0}}
}
export async function generate(prompt,signal,{system,grammar,max=1250,temp=.35}={}){
 const status=localProbe()
 if(!status.ready)throw failure(status.reason)
 const text=formatText(prompt,system)
 if(Buffer.byteLength(text)+max>16320)throw failure('本次材料编码后过长，请拆分为两次再试。')
 if(signal?.aborted)throw failure('已取消')
 if(instance?.busy)throw failure('本机千问正在处理另一件事，请稍后再试。')
 const proc=instance||start()
 clearTimeout(proc.timer)
 proc.busy=true
 const timeout=AbortSignal.timeout(120000)
 const combined=signal?AbortSignal.any([signal,timeout]):timeout
 try{
  for(let i=0;!proc.ready&&i<360;i++){
   if(proc.dead||proc.stopping||combined.aborted)throw failure(lost)
   if(existsSync(proc.socketPath)){
    const answer=await request(proc.socketPath,null,combined).catch(()=>null)
    if(answer?.status==='ok'){proc.ready=true;break}
   }
   await wait(75,null,{signal:combined})
  }
  if(!proc.ready)throw failure(lost)
  const value=await request(proc.socketPath,{prompt:text,n_predict:max,temperature:temp,top_p:.8,top_k:20,
    seed:42,cache_prompt:false,stream:false,grammar,stop:['<|im_end|>','<|im_start|>']},combined)
  return readGenerated(value)
 }catch(e){
  if(combined.aborted||proc.dead||!proc.ready||!(e instanceof TextServiceError))terminate(proc)
  if(signal?.aborted)throw failure('已取消')
  if(timeout.aborted)throw failure('本机千问超时，未重发')
  throw e instanceof TextServiceError?e:failure(lost)
 }finally{
  proc.busy=false
  if(!proc.stopping&&!proc.dead){proc.timer=setTimeout(()=>terminate(proc),90000);proc.timer.unref()}
 }
}
