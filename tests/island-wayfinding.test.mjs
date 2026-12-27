// Run with node --test tests/island-wayfinding.test.mjs. No model, files or server.
import test from 'node:test'
import assert from 'node:assert/strict'
import {islandTool} from '../src/island/tools.js'
import {makeIsland} from '../src/island/mind.js'
import {roster,rooms} from '../src/shared/catalog.js'

function route(message,kind,key,target=''){
 const answer=islandTool('带路',null,message,target)
 assert.equal(answer.offer.kind,kind,message)
 assert.equal(answer.offer.key,key,message)
 assert.ok(answer.offer.label,message)
 return answer
}
const newcomer='我想坐船去别的岛逛逛，码头怎么走呀？'

test('新手问路只借助一次模拟意图选择，按原句给出南岸航线和可点的码头入口',async t=>{
 const calls=[],usage={input:16,output:5},completed=[]
 const engine={
  beginIsland:()=>1,
  getState:()=>({settings:{limit:1,islandLimit:1}}),
  finishIsland:(id,result)=>completed.push({id,...result})
 }
 const island=makeIsland({engine,library:{},available:()=>true,infer:async prompt=>{
  calls.push(prompt)
  return {text:'I|小邱|逛逛',usage}
 }})
 t.after(island.clear)
 const reply=await island.speak({message:newcomer,target:'claude'})
 assert.equal(calls.length,1)
 assert.ok(calls[0].includes(newcomer))
 assert.deepEqual(completed,[{id:1,stopped:false,usage:[usage]}])
 assert.equal(reply.action,'带路')
 assert.equal(reply.basis,'本机工具')
 assert.equal(reply.canKeep,false)
 assert.deepEqual(reply.offer,{kind:'page',key:'voyage',label:'打开码头与邻岛'})
 for(const word of ['南岸','栈桥','出海','手帐','码头与邻岛','沿小路走到海边','问津岛','工匠岛','拾光岛'])
  assert.ok(reply.output.includes(word),word)
 assert.doesNotMatch(reply.output,/散步|已经到|已经出发/)
})

test('乘船、码头、问路与比较多个目的地都可先选岛，不误选散步或最近的人',()=>{
 for(const q of [
  '去哪里坐船？','带我去最近的码头逛逛','想出海走走','我想去别的小岛转转','怎样去隔壁那座岛？',
  '从橘子画室走到码头。','离我最近的渡口在哪？','木栈桥怎么走呀？','我想去邻岛看看。','怎么去其他岛？',
  '能去哪些岛？','带我去另外一座岛吧。','想去南岸的木栈桥逛逛。','不想散步，带我去码头吧。',
  '问津岛和拾光岛都想去，在哪里选？','小邱，想乘船去问津岛，码头在哪里？'
 ])route(q,'page','voyage')
})

const neighbours=[
 ['reading','问津岛',[
  ['我想去那个能看书的灯塔逛逛。','图书灯塔','中间','查馆藏'],
  ['想参加岛上的读书会，往哪边走？','读书会','左边','开圆桌'],
  ['带我去写日记的小屋吧。','写日记','右边','写日记']
 ]],
 ['makers','工匠岛',[
  ['坐船去风车工坊转一圈吧。','风车工坊','中间','找工具'],
  ['邻岛开委托的地方在哪？','开委托','左边','发起委托'],
  ['我想去展馆看看大家的作品。','成果展','右边','看成果']
 ]],
 ['memories','拾光岛',[
  ['去翻翻上次旅行的相册吧。','旅行相册','左边','时间轴'],
  ['带我去那棵琥珀树下走走。','琥珀记忆树','右边','看记忆'],
  ['天文台怎么去？','星空天文台','中间','里程碑']
 ]]
]
for(const [key,name,places] of neighbours)test(name+'支持直达和口语问路，落地后给出实际名签和平面入口',()=>{
 const direct=route('从南岸码头坐船去'+name+'逛逛','room',key)
 assert.equal(direct.offer.label,'去'+name)
 assert.match(direct.output,/码头与邻岛/)
 assert.match(direct.output,/返航/)
 for(const [question,label,side,flat] of places){
  assert.ok(direct.output.includes(label))
  for(const q of [question,'去'+name+'的'+label+'看看。',label+'在哪儿？']){
   const {output}=route(q,'room',key)
   for(const word of [name,label,side,'平面模式',flat])assert.ok(output.includes(word),q+'缺少'+word)
  }
 }
})

test('六间小屋和六位常住伙伴能分别拜访，七个门口不进屋',()=>{
 for(const [i,{name,home,id}] of roster.entries()){
  assert.ok(route(home,'room',rooms[i],id).output.includes(name))
  route('我想到'+home+'的门前走走。','door',rooms[i])
  route('领我去'+name+'家门口，先不进去。','door',rooms[i])
  assert.equal(route('带我去找'+name,'visit',id).speaker,id)
 }
 route('回家写日记吧','room','home')
 route('先带我回我的家门口，不要进去。','door','home')
 route('我想在我家门外看看。','door','home')
 route('书屋在哪边呀？带我走到门口，我自己进去挑书。','door','library')
 route('先带我去岛上开会的地方转一圈。','room','council')
 route('只到议事厅门口，不进去','page','map')
})

test('同类名称分清主岛和邻岛，出发地不抢走目的地',()=>{
 route('从风车工坊去星光工场','room','workshop')
 route('从薄荷花园去看看那棵记忆树','room','memories')
 route('想去薄荷花园散步','room','garden')
 route('带我去记忆花园','room','memories')
 route('去落日观测站看看','room','lookout')
 route('我想从工匠岛到拾光岛去翻相册','room','memories')
 route('不要去拾光岛，我想看看问津岛的灯塔','room','reading')
 const back=route('从拾光岛怎么回到风铃岛？','page','map')
 assert.match(back.output,/返航.*回到岛上/)
 route('想亲自看看伙伴们平时在哪儿接活，带我走到他们办公的地方吧。','page','map')
 route('我想去岛上找伙伴当面聊聊，带我走到离我最近的那位身边。','near',undefined)
 route('想找个地方转一圈','page','map')
})

test('有意结伴才建议同行，保留点名和当前对话伙伴',()=>{
 const {speaker,output}=route('想和 Kimi 结伴去南岸栈桥看海。','stroll','kimi-code','claude')
 assert.equal(speaker,'kimi-code')
 assert.match(output,/结伴后.*出海.*栈桥/)
 route('陪我走走吧。','stroll','claude','claude')
 route('不要坐船，陪我散散步吧。','stroll','claude','claude')
 route('一起逛逛吧。','stroll','hermes')
})
