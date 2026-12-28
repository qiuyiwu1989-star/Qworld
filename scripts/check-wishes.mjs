// Independent open-ended prompts. No names, scene geometry or model prose
// are fixed, except the choices the speaker actually made.
import assert from 'node:assert/strict'
import {localProbe,generate,stopQwen} from '../src/bridge/qwen.js'
import {makeIsland} from '../src/island/mind.js'
import {createEngine} from '../src/runtime/engine.js'
import {openStore,validate} from '../src/runtime/store.js'
import {createLibrary} from '../src/library/index.js'
import {describe} from '../src/island/architect.js'

const examples=[
 ['我这个世界要拓展的话，接下来可以通过跟我的 AI 对话来生成吗？','example'],
 ['我想有个地方读书，和两三个朋友在海边交流。','coast',p=>p.action==='library'||p.kind==='library'&&p.action==='meet'],
 ['以后每当我想沉下心来写作，都能去一个望得见星空的地方。能帮我实现吗？','night',p=>p.action==='diary'],
 ['帮我设计一个未来办公室，可以让我的 AI 伙伴坐在一起讨论。','any',p=>p.action==='meet'],
 ['我想在海边有自己的工作室，叫“创研所”，让 Claude 来接待。','coast',p=>p.kind==='studio'&&p.name==='创研所'&&p.host==='claude'],
 ['想开间咖啡馆。','any',p=>p.kind==='cafe'],
 ['我想找个安静的角落，写点东西，看着海发呆。','coast',p=>p.action==='diary'],
 ['在这个世界里给我造一座岛，留一块地方跟大家开读书会。','any',p=>p.action==='meet']
]
process.umask(0o077)
const channel=localProbe()
assert.ok(channel.ready,'请先准备本机千问')
const store=openStore(':memory:'),library=createLibrary([])
const engine=createEngine({store,library,providers:[channel],model:()=>assert.fail('不使用外部客户端')})
const mind=makeIsland({engine,library,infer:generate,available:()=>channel.ready})
try{
 for(const [message,scene,hasUse] of examples){
  const {offer,action,usage}=await mind.speak({message})
  assert.equal(action,'造岛',message)
  if(scene==='example'){
   assert.equal(offer?.kind,'example')
   console.log('问能否造岛时给例子，未建岛')
  }else{
   assert.equal(offer?.kind,'build',message)
   assert.equal(offer.mode,'new')
   assert.ok(usage.length>=2)
   console.log(message+'\n'+describe(offer.island))
   assert.ok(scene==='any'||offer.island.biome===scene,'风景应能回应愿望')
   assert.ok(offer.island.plots.some(hasUse),'至少有一处能满足指定的用途或分工')
  }
  validate(store.state)
  assert.equal(engine.getState().atlas.islands.length,0)
 }
 assert.equal(store.state.jobs.length+store.state.memories.length+store.state.usage.length,0)
 assert.equal(store.state.islandUsage.length,examples.length)
 console.log('通过 '+examples.length+' 句，未落成、未派工')
}finally{mind.clear();engine.shutdown();store.close();stopQwen()}
