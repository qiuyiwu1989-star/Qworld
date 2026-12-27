import {fileURLToPath} from 'node:url'
import {existsSync,statSync} from 'node:fs'
import {execFile} from 'node:child_process'
import {must} from '../runtime/store.js'
const folder=fileURLToPath(new URL('../../local/offline/',import.meta.url))
const model=folder+'sherpa-onnx-sense-voice-zh-en-ja-ko-yue-int8-2024-07-17/'
const script=fileURLToPath(new URL('./recognize.cjs',import.meta.url))
let busy=false

export function dictationStatus(){
 let ready=false
 try{ready=process.platform==='darwin'&&process.arch==='arm64'&&process.env.YIVERSE_VOICE_DISABLED!=='1'&&
  existsSync(folder+'speech/node_modules/sherpa-onnx-darwin-arm64/sherpa-onnx.node')&&
  existsSync(folder+'speech/node_modules/sherpa-onnx-node/package.json')&&existsSync(model+'tokens.txt')&&
  statSync(model+'model.int8.onnx').size>200000000}catch{}
 return {ready,reason:ready?'本机 SenseVoice · 无网络听写':'没有启用本机语音识别。仍可打字或使用系统听写。'}
}
export function parsePCM(body){
 must(Object.keys(body).length===1&&typeof body.pcm==='string','只接收一段单声道语音')
 const {pcm}=body
 must(pcm.length<=853336&&pcm.length>=17068&&pcm.length%4===0&&/^[a-zA-Z0-9+/]+={0,2}$/.test(pcm),'请录制 0.4 至 20 秒的语音')
 const raw=Buffer.from(pcm,'base64')
 must(raw.length<=640000&&raw.length>=12800&&raw.length%2===0&&raw.toString('base64')===pcm,'音频编码不完整，请重新录制')
 let sounded=0
 for(let i=0;i<raw.length;i+=2)if(Math.abs(raw.readInt16LE(i))>110)sounded++
 must(sounded>500,'没有听到清楚的声音，请靠近麦克风后再说一次')
 return raw
}
export async function dictateLocally(body,signal){
 const status=dictationStatus()
 must(status.ready,status.reason,503)
 must(!busy,'另一段语音还在识别中。请稍后再试。',409)
 const data=parsePCM(body)
 busy=true
 try{
  const text=await new Promise((ok,bad)=>{
   const child=execFile(process.execPath,[script],{signal,timeout:23000,killSignal:'SIGKILL',cwd:folder,
    maxBuffer:120000,env:{LANG:'en_US.UTF-8',PATH:'/usr/bin:/bin',HOME:'/var/empty'}},(err,out)=>{
     if(err)return bad(err)
     try{ok(JSON.parse(out).text)}catch{bad(Error())}
    })
   child.stdin.on('error',()=>{});child.stdin.end(data)
  }).catch(()=>must(false,signal?.aborted?'已取消识别':'本机识别中断，可以重新录制或继续打字。',409))
  must(!signal?.aborted,'已取消识别',409)
  must(typeof text==='string'&&text.trim()&&text.length<=2500,'这段话没听清，请重试或用文字输入。')
  return {text:text.trim()}
 }finally{data.fill(0);busy=false}
}
