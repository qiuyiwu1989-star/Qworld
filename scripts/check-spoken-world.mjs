// On a Mac with Tingting, exercise speech through a temporary file only.
// Use the actual transcript as the prompt, with no correction in the test.
import {execFileSync} from "node:child_process"
import {readFileSync,mkdtempSync,rmSync} from "node:fs"
import {join} from "node:path"
import {tmpdir} from "node:os"
import assert from 'node:assert/strict'
import {localProbe,generate,stopQwen} from '../src/bridge/qwen.js'
import {dictateLocally} from '../src/bridge/dictation.js'
import {makeIsland} from '../src/island/mind.js'
import {createEngine} from '../src/runtime/engine.js'
import {openStore,validate} from '../src/runtime/store.js'
import {createLibrary} from '../src/library/index.js'
import {describe} from '../src/island/architect.js'
process.umask(0o077)
const channel=localProbe()
assert.ok(channel.ready,'本机千问还没有就绪')
const store=openStore(':memory:'),library=createLibrary([])
const engine=createEngine({store,library,providers:[channel],model:()=>assert.fail('不使用外部客户端')})
const mind=makeIsland({engine,library,infer:generate,available:()=>channel.ready})
const dir=mkdtempSync(join(tmpdir(),'yi-spoken-world-'))
try{
 let previous,initial
 for(const [j,sample] of [
  '请在海边建一座蓝色屋顶的图书馆，我想在这里开读书会。',
  '把图书馆移到左边，再加一座红色的灯塔。',
  '还是上一版好。'
 ].entries()){
  const file=join(dir,'test'+j+'.wav')
  execFileSync('/usr/bin/say',['-v','Tingting','--file-format=WAVE','--data-format=LEI16@16000','-o',file],{input:sample,timeout:15000})
  const wav=readFileSync(file),i=wav.indexOf('data')
  assert.ok(i>8)
  const pcm=wav.subarray(i+8,i+8+wav.readUInt32LE(i+4)).toString('base64')
  const {text}=await dictateLocally({pcm})
  console.log('本机听写',text)
  const r=await mind.speak({message:text,previous:previous?.id||''})
  assert.equal(r.offer?.kind,'build')
  const island=r.offer.island
  console.log(describe(island))
  if(j===0)initial=island
  if(j===2)assert.deepEqual(island,initial)
  const {plots}=island
  assert.equal(island.biome,'coast')
  assert.equal(plots.length,j===1?2:1)
  const shop=plots.find(p=>p.kind==='library')
  assert.equal(shop.color,'blue')
  assert.equal(shop.slot,j===1?'left':'center')
  assert.equal(shop.action,'meet')
  if(j===1)assert.equal(plots.find(p=>p.kind==='lighthouse')?.color,'coral')
  previous=r
  assert.equal(engine.getState().atlas.islands.length,0)
 }
 validate(store.state)
 assert.equal(store.state.jobs.length+store.state.memories.length+store.state.usage.length,0)
 console.log('通过三轮语音造岛、改造与退回，未写入手帐。')
}finally{mind.clear();engine.shutdown();store.close();stopQwen();rmSync(dir,{recursive:true,force:true})}
