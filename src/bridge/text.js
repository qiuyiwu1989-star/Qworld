// Only fixed, installed clients are permitted. No files, tokens, tools or URL supplied by the page.
import {cliNetwork} from './network.js'
import {spawn} from 'node:child_process'
import {mkdtempSync,rmSync,accessSync,constants} from 'node:fs'
import {join,dirname} from 'node:path'
import {homedir,tmpdir} from 'node:os'
// Only curated, user-facing messages may be written to a task record.
export class TextServiceError extends Error {}
const pathParts=[join(homedir(),'.npm-global/bin'),join(homedir(),'.local/bin'),'/opt/homebrew/bin','/usr/local/bin',dirname(process.execPath),'/usr/bin','/bin','/usr/sbin','/sbin']
const env={HOME:homedir(),PATH:pathParts.join(':'),LANG:'en_US.UTF-8',TERM:'dumb',TMPDIR:tmpdir(),NO_COLOR:'1'}
function executable(name){
 if(!['codex','claude'].includes(name))throw new TextServiceError('没有这个文字通道')
 for(const base of pathParts){const f=join(base,name);try{accessSync(f,constants.X_OK);return f}catch{}}
 throw new TextServiceError('本机未安装 '+name)
}
function run(name,args,stdin,signal,ms){
 const program=executable(name)
 if(signal?.aborted)throw new TextServiceError('已取消')
 const cwd=mkdtempSync(join(tmpdir(),'yiverse-text-'))
 return new Promise((resolve,reject)=>{
  const p=spawn(program,args,{cwd,env:{...env,...cliNetwork()},stdio:['pipe','pipe','pipe'],detached:true,shell:false})
  let output='',warnings='',reason='',timer,killTimer,closed=false
  const stop=what=>{
   if(closed||reason)return
   reason=what
   if(!p.pid)return
   try{process.kill(-p.pid,'SIGTERM')}catch{}
   killTimer=setTimeout(()=>{try{process.kill(-p.pid,'SIGKILL')}catch{}},1800)
  }
  const cancel=()=>stop('已取消')
  timer=setTimeout(()=>stop('执行超时，未自动重试'),ms)
  signal?.addEventListener('abort',cancel,{once:true})
  p.stdin.on('error',()=>{})
  p.stdout.setEncoding('utf8');p.stderr.setEncoding('utf8')
  p.stdout.on('data',d=>{if(output.length+d.length<=1800000)output+=d;else stop('通道返回内容过长，未能完整交付，请拆分后再试')})
  p.stderr.on('data',d=>{warnings=(warnings+d).slice(-6000)})
  p.on('error',()=>{reason='无法启动文字通道'})
  p.on('close',code=>{
   closed=true;clearTimeout(timer);clearTimeout(killTimer);signal?.removeEventListener('abort',cancel)
   try{rmSync(cwd,{force:true,recursive:true})}catch{}
   if(reason)return reject(new TextServiceError(reason))
   resolve({code,output,warnings})
  })
  p.stdin.end(stdin)
 })
}
export async function probe(name){
 if(name==='qwen')return (await import('./qwen.js')).localProbe()
 try{
  const {code,output,warnings}=await run(name,name==='codex'?['login','status']:['auth','status','--json'],'',null,6500)
  const ready=name==='codex'?code===0&&/logged in using chatgpt/i.test(warnings+output):code===0&&JSON.parse(output).loggedIn===true
  return {name,installed:true,ready,reason:ready?'已登录，发送时再核实可用性':name==='codex'?'未检测到 ChatGPT 账户登录':'客户端未登录'}
 }catch(e){return {name,installed:!e.message.includes('未安装'),ready:false,reason:e.message.includes('未安装')?'未安装':'登录状态未确认'}}
}
export function providerArgs(name){
 if(name==='codex')return ['exec','--ephemeral','--skip-git-repo-check','--ignore-user-config','-s','read-only','-c','approval_policy="never"','-c','web_search="disabled"','-c','model_reasoning_effort="low"','--disable','apps','--disable','hooks','--disable','plugins','--disable','multi_agent','--disable','shell_tool','--disable','skill_mcp_dependency_install','--enable','skip_host_skill_discovery','--json','-']
 if(name==='claude')return ['-p','--safe-mode','--restricted','--settings','{}','--disable-slash-commands','--tools','','--strict-mcp-config','--no-session-persistence','--max-budget-usd','0.25','--output-format','json']
 throw new TextServiceError('通道未登记')
}
const tokenCount=value=>Number.isSafeInteger(value)&&value>=0?value:0
const usageOf=event=>({input:tokenCount(event.usage?.input_tokens),output:tokenCount(event.usage?.output_tokens)})
export function decodeReply(name,text){
 const events=[]
 for(const line of text.trim().split('\n')){
  try{events.push(JSON.parse(line))}catch{}
 }
 if(name==='codex'){
  const answer=events.filter(e=>e?.type==='item.completed'&&e.item?.type==='agent_message').at(-1)?.item?.text
  const complete=events.find(e=>e?.type==='turn.completed')
  if(!complete||typeof answer!=='string'||!answer.trim()||events.some(e=>e?.type==='turn.failed'))throw new TextServiceError('Codex 未完成回答')
  return {text:answer.trim(),usage:usageOf(complete)}
 }
 if(name==='claude'){
  const event=events.at(-1)
  if(!event||event.is_error||event.subtype!=='success'||typeof event.result!=='string'||!event.result.trim())throw new TextServiceError('Claude 未完成回答')
  const cost=event.total_cost_usd
  return {text:event.result.trim(),usage:{...usageOf(event),usd:Number.isFinite(cost)&&cost>=0?cost:null}}
 }
 throw new TextServiceError('通道未登记')
}
export async function complete(name,prompt,signal){
 if(name==='qwen')return (await import('./qwen.js')).generate(prompt,signal)
 if(!prompt||prompt.length>24000)throw new TextServiceError('请将发给文字通道的上下文控制在 24000 字以内')
 const auth=await probe(name)
 if(!auth.ready)throw new TextServiceError(auth.reason)
 const {code,output,warnings}=await run(name,providerArgs(name),prompt,signal,120000)
 if(code!==0){
  const s=output+warnings
  if(/quota|limit reached|rate limit|usage limit/i.test(s))throw new TextServiceError('已达服务额度，请稍后手动重试')
  if(/connect|stream disconnected|timed out|network/i.test(s))throw new TextServiceError('文字服务连接中断，没有自动重新派发')
  if(/unauthorized|login required|not logged/i.test(s))throw new TextServiceError('登录已过期，请在本机客户端核对')
  throw new TextServiceError('本机 '+name+' 未完成执行（'+code+'）')
 }
 return decodeReply(name,output)
}
