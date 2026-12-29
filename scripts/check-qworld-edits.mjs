// Additional local model exercise. No real account, ledger, site or launch.
import {strict as assert} from 'node:assert'
import {writeFileSync,mkdirSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {localProbe,generate,stopQwen} from '../src/bridge/qwen.js'
import {makeIsland} from '../src/island/mind.js'
import {createEngine} from '../src/runtime/engine.js'
import {openStore,validate} from '../src/runtime/store.js'
import {createLibrary} from '../src/library/index.js'
import {draftIsland} from '../Qworld/index.js'
process.umask(0o077)
process.chdir(fileURLToPath(new URL('..',import.meta.url)))
const channel=localProbe()
assert.ok(channel.ready,'请先准备本机千问')
const store=openStore(':memory:')
const library=createLibrary([])
const engine=createEngine({store,library,providers:[channel],model:()=>assert.fail('不能向外部委托')})
const mind=makeIsland({engine,library,infer:generate,available:()=>channel.ready})
const base={kind:'library',host:'fande',action:'meet',color:'blue'}
const island=draftIsland({
 name:'小舟岛',seed:143,biome:'coast',venues:[
   {...base,name:'书屋'},{...base,name:'听风书屋',region:'north',levels:2},
   {...base,name:'南风灯塔',region:'east',kind:'lighthouse',color:'honey',host:'hermes',action:'timeline'}
 ]
},['fande','hermes'])
engine.applyBuild({island,remove:false,version:0})
const prior=structuredClone(engine.getState().atlas)
const [main,north,tower]=island.plots
const cases=[
 ['同名招牌','north','把这里的书屋改成三层。',places=>assert.deepEqual(places,[main,{...north,levels:3},tower])],
 ['保留邻居','north','把北岸的书屋搬到主岸中间，其他不要改。',/挪动|已经有|另选|留在原地|挪走|换一个/],
 ['原址新建','main','把书屋移到北岸左边，在原地加一间画室。',places=>{
   assert.equal(places.length,4)
   assert.equal(places[0].kind,'studio')
   assert.equal(places[0].slot,'center')
   assert.notEqual(places[0].venueId,main.venueId)
   assert.deepEqual(places[1],{...main,slot:'north-left'})
   assert.deepEqual(places.slice(2),[north,tower])
 }],
 ['含糊的两次移动','main','把主岸书屋移到左边，北岸书屋移到右边。',/分两步/],
 ['明确的两次移动','main','把主岸书屋移到左边，再把北岸书屋移到右边。',places=>assert.deepEqual(places,[{...main,slot:'left'},{...north,slot:'north-right'},tower])],
 ['区内删除预览','north','拆掉书屋。',places=>assert.deepEqual(places,[main,tower])],
 ['不支持的楼层','east','把这座灯塔改成三层。',/层|原造型/],
 ['保护邻居时移到空位','north','把北岸的书屋搬到主岸右边，别挪主岸的书屋。',places=>assert.deepEqual(places,[main,{...north,slot:'right'},tower])]
]
const checks=[]
try{
 for(const [name,region,message,check] of cases){
  const result=await mind.speak({message,region,shore:island.id})
  console.log(name,result.output.slice(0,120))
  if(check instanceof RegExp){
    assert.notEqual(result.offer?.kind,'build')
    assert.match(result.output,check)
  }else{
    assert.equal(result.offer?.kind,'build',message)
    assert.equal(result.offer.island.id,island.id)
    check(result.offer.island.plots)
  }
  validate(store.state)
  assert.deepEqual(engine.getState().atlas,prior)
  assert.ok(result.usage.length>0)
  checks.push({name,rounds:result.usage.length,proposal:result.offer?.kind==='build'})
 }
 assert.equal(store.state.jobs.length+store.state.memories.length+store.state.usage.length,0)
 console.log('通过',checks.length,'句换区改建，未确认建设、未派工')
 mkdirSync('local',{recursive:true})
 writeFileSync('local/qworld-edits.json',JSON.stringify(checks,null,2)+'\n')
}finally{
  mind.clear();engine.shutdown();store.close();stopQwen()
}
