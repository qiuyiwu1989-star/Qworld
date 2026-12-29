// System speech into a disposable WAV file. No microphone, outside service,
// project record or sign-in. Check the raw transcripts, never repair a name.
import {execFileSync} from 'node:child_process'
import {readFileSync,mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import assert from 'node:assert/strict'
import {dictateLocally} from '../src/bridge/dictation.js'
import {parsePlazaBrief} from '../src/shared/plaza-brief.js'

process.umask(0o077)
const dir=mkdtempSync(join(tmpdir(),'qworld-brief-'))
const team=[{name:'范德',id:'fande'},{name:'阿榆',id:'guest-sample'}]
async function speak(line){
 const file=join(dir,'example.wav')
 execFileSync('/usr/bin/say',['-v','Tingting','--file-format=WAVE','--data-format=LEI16@16000','-o',file],
  {input:line,timeout:15000})
 const wav=readFileSync(file),i=wav.indexOf('data')
 assert.ok(i>8)
 const pcm=wav.subarray(i+8,i+8+wav.readUInt32LE(i+4)).toString('base64')
 const {text}=await dictateLocally({pcm})
 console.log('本机听写',text)
 return text
}
function split(text){
 const {tasks,shared}=parsePlazaBrief(text,team)
 assert.doesNotMatch(shared,/开场白|观察标准/)
 assert.match(tasks[0].work,/开场白/)
 assert.doesNotMatch(tasks[0].work,/观察标准/)
 assert.match(tasks[1].work,/观察标准/)
 assert.doesNotMatch(tasks[1].work,/开场白/)
}
try{
 const spoken=await speak('备一节自然课。请范德写一句开场白，再请阿榆列一条观察标准。')
 if(team.every(p=>spoken.includes(p.name)))split(spoken)
 else{
  assert.throws(()=>parsePlazaBrief(spoken,team),/名字|还没说到/)
  console.log('名字有疑问，需用户核对。')
 }
 split(await speak('备一节自然课。请第一位写一句开场白，再请第二位列一条观察标准。'))
 // Match the line breaks appended by the dictation input after chip taps.
 const line=await speak('写一句开场白。')
 const note=await speak('列一条课堂观察标准。')
 split('@范德：\n'+line+'\n@阿榆：\n'+note)
 const common=await speak('你们各自提一个学生可能会问的问题。')
 const request=parsePlazaBrief(common,team)
 assert.ok(request.tasks.every(x=>!x.work))
 assert.equal(request.shared,common)
 console.log('通过 · 按顺序、点名后听写、共同要求。没有发出委托。')
}finally{rmSync(dir,{recursive:true,force:true})}
