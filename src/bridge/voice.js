// A local accessibility reader. The page cannot choose paths, executables or voices.
import {execFile} from 'node:child_process'
import {mkdtemp,rm,readFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {must,string} from '../runtime/store.js'
let reading=false
export async function speech(raw,signal){
 const words=string(raw,600).replace(/[\[\]\x00-\x1f]/g,' ').trim()
 must(words.length,'没有可朗读的文字')
 must(!reading,'正在准备上一段，请稍后再试',409)
 must(process.platform==='darwin','本机系统不支持中文朗读',503)
 reading=true
 let folder
 try{
  folder=await mkdtemp(join(tmpdir(),'yi-read-'))
  const file=join(folder,'reading.wav')
  await new Promise((resolve,reject)=>{
   const child=execFile('/usr/bin/say',['-v','Tingting','-o',file,'--data-format=LEI16@22050'],{signal,timeout:20000,shell:false},e=>e?reject(e):resolve())
   child.stdin.on('error',()=>{});child.stdin.end(words)
  })
  return await readFile(file)
 }catch{
  if(signal?.aborted)must(false,'已停止朗读',409)
  must(false,'朗读不可用，请确认这台 Mac 已安装普通话系统声音“婷婷”。',503)}
 finally{reading=false;if(folder)await rm(folder,{recursive:true,force:true})}
}
