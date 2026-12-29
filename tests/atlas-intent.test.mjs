import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {constructionIntent} from '../src/island/build.js'
import {makeIsland} from '../src/island/mind.js'
import {createEngine} from '../src/runtime/engine.js'
import {openStore} from '../src/runtime/store.js'
import {createLibrary} from '../src/library/index.js'

// The first island has an empty right lot. The second has only a right lot.
// A position in the user's sentence must take precedence over both an earlier
// selection and the temptation to fall back to the only existing building.
function fixtures(){
 return [
  {id:randomUUID(),name:'松风岛',biome:'forest',seed:333,plots:[
   {venueId:randomUUID(),slot:'left',name:'潮声书屋',kind:'library',action:'library',host:'fande',color:'mint'},
   {venueId:randomUUID(),slot:'center',name:'指路灯塔',kind:'lighthouse',action:'timeline',host:'codex-m5',color:'honey'}
  ]},
  {id:randomUUID(),name:'晴湾岛',biome:'coast',seed:777,plots:[
   {venueId:randomUUID(),slot:'right',name:'椰林咖啡',kind:'cafe',action:'meet',host:'hermes',color:'rose'}
  ]}
 ]
}

// Deliberately generic, valid sketches. Honour the requested row count so
// an incorrect zero/one-venue grammar cannot be hidden by a generous mock.
const rows=['左边|小屋|海风屋|薄荷绿|写日记|小邱','中间|小屋|向阳屋|海蓝|写日记|Claude','右边|小屋|小满屋|蜂蜜黄|写日记|M5']
async function infer(prompt,signal,{grammar=''}){
 assert.ok(!signal.aborted)
 let text='我会先确认你想改哪一处。'
 if(grammar.includes('action "|" person'))text='M|小邱|想法'
 if(grammar.includes('venue ::=')){
  const count=grammar.split('\n')[0].match(/\{(\d+)\}$/)?.[1]
  text=['建议岛|枫林',...rows.slice(0,Number(count??1))].join('\n')
 }
 return {text,usage:{input:50,output:20,usd:0}}
}
function setup(t,count=2){
 const store=openStore(':memory:'),library=createLibrary([])
 const engine=createEngine({store,library,providers:[{name:'qwen',ready:true}],model:async()=>assert.fail('不应派发正式任务')})
 const atlas=()=>engine.getState().atlas
 const islands=fixtures().slice(0,count)
 for(const island of islands)engine.applyBuild({version:atlas().version,island,remove:false})
 const mind=makeIsland({engine,library,available:()=>true,infer})
 t.after(()=>{
  try{assert.equal(store.state.jobs.length+store.state.usage.length,0)}
  finally{mind.clear();engine.shutdown();store.close()}
 })
 async function talk(message,prior){
  const before=atlas()
  const reply=await mind.speak({message,previous:prior?.id||''})
  assert.deepEqual(atlas(),before,'对话与预览不能擅自改动群岛')
  return reply
 }
 const approve=reply=>mind.approve({id:reply.id})
 function inactive(reply){
  const before=atlas()
  assert.throws(()=>approve(reply),{status:409},'此轮不能继续确认建造')
  assert.deepEqual(atlas(),before)
 }
 async function noBuild(message,prior){
  const reply=await talk(message,prior)
  assert.notEqual(reply.offer?.kind,'build',message+' → '+reply.output)
  inactive(reply)
  return reply
 }
 async function propose(mode,message,prior){
  const reply=await talk(message,prior)
  const offer=reply.offer
  assert.deepEqual([offer?.kind,offer?.mode],['build',mode],message+' → '+reply.output)
  assert.equal(offer.remove,mode==='remove')
  assert.equal(offer.version,atlas().version)
  return reply
 }
 const undo=()=>engine.action('undo-build',{version:atlas().version})
 const place=(island,slot)=>mind.place({id:island.id,slot})
 return {atlas,islands,approve,undo,propose,noBuild,place,inactive,talk}
}

for(const message of [
 '移除松风岛上那棵树。','把松风岛上的围栏拆掉。','把松风岛的路灯撤掉。',
 '千万别把松风岛收起来。','我没有要移除晴湾岛。','不可以移除晴湾岛。',
 '如果我拆掉松风岛会怎样？','想知道移除松风岛后还能恢复吗？',
 '我说的是拆掉晴湾岛，不是松风岛。','松风岛和晴湾岛我想都收起来。',
 '帮我把晴湾岛和松风岛都改成樱花。','把晴湾岛左边那个拆掉。',
 '把松风岛的灯塔挪到左边，原来的书屋不要动。',
 '删掉晴湾岛，再帮我把备份发给客户。'
]){
 test('不提议修改或移除 · '+message,async t=>{
  await setup(t).noBuild(message)
 })
}
test('明确指向空位时，不能悄悄拆掉之前点选的另一栋建筑',async t=>{
 const x=setup(t)
 await x.noBuild('把右边的拆了。',x.place(x.islands[0],'left'))
})
for(const message of ['拆掉松风岛上的灯塔。','拆掉松风岛上的灯塔，只拆灯塔，岛留着。']){
 test('只移除指定建筑，确认后可以原位恢复 · '+message,async t=>{
  const x=setup(t),[pine,bay]=x.islands
  const frame=await x.propose('edit',message)
  const expected={...pine,plots:[pine.plots[0]]}
  assert.deepEqual(frame.offer.island,expected)
  assert.equal(x.approve(frame).removed,false)
  assert.deepEqual(x.atlas().islands,[expected,bay])
  x.undo()
  assert.deepEqual(x.atlas().islands,x.islands)
 })
}
for(const message of ['请移除「晴湾岛」。','把晴湾岛删掉。','拆掉晴湾岛。']){
 test('明确移除整岛，确认一次后才落盘 · '+message,async t=>{
  const x=setup(t),[pine,bay]=x.islands
  const frame=await x.propose('remove',message)
  assert.deepEqual(frame.offer.island,bay)
  assert.equal(x.approve(frame).removed,true)
  assert.deepEqual(x.atlas().islands,[pine])
  x.inactive(frame)
  x.undo()
  assert.deepEqual(x.atlas().islands,x.islands)
 })
}
test('明确反悔后，先前的移除提案不再有确认权',async t=>{
 const x=setup(t),first=await x.propose('remove','移除晴湾岛。')
 await x.noBuild('先别移除。',first)
 x.inactive(first)
})
test('反悔后一句「就这样」不能恢复删除提案',async t=>{
 const x=setup(t),first=await x.propose('remove','移除晴湾岛。')
 const cancel=await x.noBuild('先别移除。',first)
 await x.noBuild('就这样。',cancel)
})
test('对整岛提案说「不要了」不能转为拆掉唯一的咖啡馆',async t=>{
 const x=setup(t),first=await x.propose('remove','移除晴湾岛。')
 await x.noBuild('不要了。',first)
})
for(const message of ['撤销上一次建设。','恢复刚才删掉的岛。']){
 test('最后一座岛已移除时指向手动撤销 · '+message,async t=>{
  const x=setup(t,1),last=await x.propose('remove','移除松风岛。')
  x.approve(last)
  assert.equal(x.atlas().islands.length,0)
  const reply=await x.noBuild(message,last)
  assert.deepEqual([reply.offer?.kind,reply.offer?.key],['page','atlas'])
  assert.match(reply.output,/撤销|恢复|找回/)
  x.undo()
  assert.deepEqual(x.atlas().islands,x.islands)
 })
}

for(const [name,message] of [
 ['新松风岛','再建一座叫「新松风岛」的小岛。'],
 ['松涛岛','参考松风岛的样子，帮我建一座新的岛叫「松涛岛」。']
]){
 test('新名字或参照物提到已有岛，不得改掉原岛 · '+name,async t=>{
  const x=setup(t),frame=await x.propose('new',message)
  const fresh=frame.offer.island
  assert.equal(fresh.name,name)
  assert.ok(x.islands.every(a=>a.id!==fresh.id))
  x.approve(frame)
  assert.deepEqual(x.atlas().islands,[...x.islands,fresh])
 })
}
test('提到自建岛的写作与立项请求仍归原工具处理',()=>{
 const atlas={version:2,islands:fixtures(),undo:null}
 for(const message of [
  '帮我写一段介绍，讲一群朋友怎么在荒岛上建了个图书馆。',
  '先建个项目，名字叫「星空岛」，月底前画好分镜。',
  '在松风岛上开个项目，叫「周末档案」，目标是把两次活动整理成相册。',
  '把「海岛书屋」单独开个项目，三月前完成三轮访谈。'
 ])assert.equal(constructionIntent({message},atlas),null,message)
})
test('新增观景台时招牌只属于建筑，不能把整座晴湾岛改名',async t=>{
 const x=setup(t),[,bay]=x.islands
 const frame=await x.propose('edit','在晴湾岛中间加一个观景台，叫夕阳台。')
 const next=frame.offer.island
 assert.equal(next.name,bay.name)
 const added=next.plots.find(p=>p.slot==='center')
 assert.deepEqual([added?.kind,added?.name],['observatory','夕阳台'])
 assert.deepEqual({...next,plots:next.plots.filter(p=>p.slot!=='center')},bay)
})
test('增加陌生设施时即便有替代建议，也不得把设施名字交给原岛',async t=>{
 const x=setup(t),[pine]=x.islands
 const frame=await x.talk('在松风岛加个邮局，叫「候鸟」。')
 if(frame.offer?.kind!=='build')return x.inactive(frame)
 const next=frame.offer.island
 assert.equal(frame.offer.mode,'edit')
 assert.equal(next.plots.find(p=>p.slot==='right')?.name,'候鸟')
 assert.deepEqual({...next,plots:next.plots.filter(p=>p.slot!=='right')},pine)
})
test('只改岛名时保留地形和原有建筑',async t=>{
 const x=setup(t),[pine]=x.islands
 const frame=await x.propose('edit','松风岛改名为「雁归」吧。')
 assert.deepEqual(frame.offer.island,{...pine,name:'雁归'})
})
test('星空岛有夜色和指定的建筑，不能因名字包含空岛而抹掉天文台',async t=>{
 const x=setup(t),frame=await x.propose('new','新建一座星空岛，右边有座观星台。')
 const a=frame.offer.island
 assert.equal(a.biome,'night')
 assert.deepEqual(a.plots.map(p=>[p.slot,p.kind]),[['right','observatory']])
})
test('明确要求一片空地时不自动配房子',async t=>{
 const x=setup(t),frame=await x.propose('new','弄一座像夏天海边的小岛，叫「蓝湾」，不用放房子。')
 const a=frame.offer.island
 assert.deepEqual([a.name,a.biome,a.plots],['蓝湾','coast',[]])
})
for(const [message,expected] of [
 ['我想建一座岛，盖三间小木屋。',['cottage','cottage','cottage']],
 ['我想建一座岛，盖两间小木屋和一座灯塔。',['cottage','cottage','lighthouse']]
]){
 test('场所数量来自原话，同类建筑有独立位置和招牌 · '+message,async t=>{
  const x=setup(t),frame=await x.propose('new',message)
  const {plots}=frame.offer.island
  assert.deepEqual(plots.map(p=>p.kind).sort(),expected)
  assert.equal(new Set(plots.map(p=>p.slot)).size,expected.length)
  assert.equal(new Set(plots.map(p=>p.name)).size,expected.length)
 })
}
test('数量合计超出三处时不能悄悄删减',async t=>{
 await setup(t).noBuild('帮我新建一个岛，三间小木屋和一座灯塔。')
})
test('「其他都别动」约束修改范围，未涉及的场所须原样保留',async t=>{
 const x=setup(t),[pine]=x.islands
 const frame=await x.propose('edit','把松风岛左边的书屋换成花园，其他的都别动。')
 const next=frame.offer.island
 assert.equal(next.plots.find(p=>p.slot==='left')?.kind,'garden')
 assert.deepEqual({...next,plots:next.plots.filter(p=>p.slot!=='left')},{...pine,plots:[pine.plots[1]]})
})
test('连续改草图时沿用同一座新岛，移动后只落实最终确认的版本',async t=>{
 const x=setup(t)
 const initial=await x.propose('new','在海边给我建个咖啡馆，取名「海风」。')
 const added=await x.propose('new','再加一间书房。',initial)
 const moved=await x.propose('new','把刚加的挪到最右边。',added)
 const final=moved.offer.island
 assert.equal(final.id,initial.offer.island.id)
 assert.equal(final.seed,initial.offer.island.seed)
 assert.deepEqual(final.plots.map(p=>[p.kind,p.slot]),[['cafe','center'],['library','right']])
 x.approve(moved)
 x.inactive(initial)
 x.inactive(added)
 assert.deepEqual(x.atlas().islands,[...x.islands,final])
})

test('说“上一版”只沿本次预览的来源退回，保留种子和招牌，不重新设计或落盘',async t=>{
 const x=setup(t,0)
 const first=await x.propose('new','我想在海边有自己的工作室，叫“创研所”，让 Claude 来接待。')
 assert.deepEqual([first.offer.island.plots[0].name,first.offer.island.plots[0].host],['创研所','claude'])
 const second=await x.propose('new','隔壁再开家咖啡店吧。',first)
 const third=await x.propose('new','换成星夜，挂串灯。',second)
 await x.propose('new','想开间咖啡馆。')
 const a=await x.propose('new','还是上一版好。',third)
 assert.deepEqual(a.offer.island,second.offer.island)
 assert.equal(a.usage.length,1)
 x.inactive(third)
 const b=await x.propose('new','回到上一张草图。',a)
 assert.deepEqual(b.offer.island,first.offer.island)
 x.inactive(a)
 const r=await x.noBuild('我还是喜欢之前那个。',b)
 assert.match(r.output,/第一版|更早/)
 x.approve(b)
 assert.deepEqual(x.atlas().islands,[first.offer.island])
})
test('草图退回不跨岛，不绕过撤回、存档版本或收起确认',async t=>{
 const x=setup(t),a=await x.propose('edit','把松风岛的书屋换成红色屋顶。')
 const b=await x.propose('edit','换成星夜。',a)
 const c=await x.propose('new','另外造一座雪地小岛，里面有花园。',b)
 await x.noBuild('回上一版。',c)
 const d=await x.propose('remove','收起晴湾岛。')
 await x.noBuild('回上一版。',d)
 x.inactive(d)
 x.approve(a)
 await x.noBuild('回到上一版。',b)
 assert.deepEqual(x.atlas().islands[0],a.offer.island)
})
test('口语撤回会让草图确认同时失效',async t=>{
 const x=setup(t)
 for(const text of ['算了，我还是不想建。','我想先不造了，刚刚的方案都不要了。','算了，别建了。']){
  const a=await x.propose('new','建个蓝顶的书屋。')
  const no=await x.noBuild(text,a)
  assert.equal(no.discard,a.offer.island.id)
  x.inactive(a)
 }
})

test('听写把上一版误成上衣版时，仅在当前岛的草图里退回，保留听写原话',async t=>{
 const x=setup(t,0)
 const spoken='还是上衣版好。'
 assert.equal(constructionIntent({message:spoken},x.atlas()),null)
 const first=await x.propose('new','请在海边建一座蓝色屋顶的图书馆，我想在这里开读书会。')
 const more=await x.propose('new','把图书馆移到左边，再加一座红色的灯塔。',first)
 const back=await x.propose('new',spoken,more)
 assert.deepEqual(back.offer.island,first.offer.island)
 assert.equal(back.message,spoken)
 assert.equal(back.usage.length,1)
 x.inactive(more)
 assert.equal(x.atlas().islands.length,0)
})
