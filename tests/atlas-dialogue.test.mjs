import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {randomUUID} from 'node:crypto'
import {constructionIntent,planConstruction} from '../src/island/build.js'
import {parseSketch,sketchRequest} from '../src/island/architect.js'
import {buildExample} from '../src/shared/place-names.js'
import {checkAtlas} from '../src/runtime/atlas.js'
import {must} from '../src/runtime/store.js'

const home={id:randomUUID(),name:'松果岛',biome:'coast',seed:123,plots:[
 {venueId:randomUUID(),slot:'center',name:'萤火书屋',action:'meet',kind:'library',host:'fande',color:'blue'}
]}
const atlas={version:3,islands:[home],undo:null}
const sample='灵感岛|樱花\n右边|咖啡馆|花间茶室|玫瑰粉|写日记|小邱'
async function turn(message,base=home,output=sample){
 const prior=base?{site:{island:base,slot:base.plots[0]?.slot||'',version:3}}:null
 const task=constructionIntent({message,prior},atlas)
 assert.ok(task,message)
 const prompts=[]
 const result=await planConstruction(task,async(text,options)=>{
  prompts.push([text,options])
  return output
 })
 return {...result,prompts}
}
async function build(...args){
 const result=await turn(...args)
 assert.equal(result.offer?.kind,'build',args[0]+' · '+result.output)
 const {offer,invite}=result
 assert.deepEqual(invite.fields,{version:3,island:offer.island,remove:offer.remove})
 checkAtlas({islands:[offer.island],version:0,undo:null},must)
 return {...result,next:offer.island}
}

test('七十六句原有岛上口语不进入造岛分支，包括问路、办公和举例',()=>{
 let count=0
 for(const name of ['phrases','field','office']){
  const set=JSON.parse(readFileSync(new URL('./fixtures/island-'+name+'.json',import.meta.url)))
  for(const {message,prior} of set){
   assert.equal(constructionIntent({message,prior:prior?{message:prior}:null},atlas),null,message)
   count++
  }
 }
 assert.equal(count,76)
})
test('接待岗位、颜色、名字、活动和景色按原话，没点名的岛名由模型设计',async()=>{
 const {next,prompts}=await build(buildExample,null)
 const venueId=next.plots[0].venueId
 assert.match(venueId,/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
 assert.deepEqual(next.plots,[{venueId,slot:'center',name:'潮声书屋',kind:'library',color:'blue',action:'meet',host:'fande'}])
 assert.equal(next.name,'灵感岛')
 assert.equal(next.biome,'coast')
 assert.equal(prompts.length,1)
 assert.doesNotMatch(prompts[0][0],/松果岛|萤火书屋/)
 assert.match(prompts[0][1].grammar,/venue ::=/)
})
test('没点名建筑时让模型决定地点、位置和用途，同一句愿望可有不同布局',async()=>{
 const request='我想有个地方读书，和两三个朋友在海边交流。'
 const a=await build(request,null)
 const b=await build(request,null,'夜航岛|松林\n左边|天文台|月亮屋|海蓝|开圆桌|Claude\n右边|书屋|月下阅读|蜂蜜黄|找资料|范德')
 assert.equal(a.next.plots[0].kind,'cafe')
 assert.deepEqual(b.next.plots.map(p=>[p.slot,p.kind,p.action]),[['left','observatory','meet'],['right','library','library']])
 assert.equal(b.next.biome,'coast')
 assert.notEqual(a.next.id,b.next.id)
})
test('普通生活愿望能触发造景，已有地点问路和稿件保持原流程',()=>{
 for(const message of ['想在海边有间小房子，可以跟你聊聊天。','帮我造个家。','以后每当我想沉下心来写作，都能去一个望得见星空的地方。能帮我实现吗？','我想造一座能跟大家一起做项目的岛，取名「风起岛」。']){
  const task=constructionIntent({message},atlas)
  assert.ok(task&&!task.reply,message)
 }
 const r=constructionIntent({message:'我这个世界要拓展的话，接下来可以通过跟我的 AI 对话来生成吗？'},atlas)
 assert.equal(r.reply.offer.kind,'example')
 assert.equal(constructionIntent({message:'去松果岛看看'},atlas).reply.offer.kind,'sail')
 for(const message of ['把这篇介绍改写成探岛故事。','我想参加岛上的读书会，往哪边走？','请立个项目，建一个书屋。','帮我写一段建造小岛的开场白。']){
  assert.equal(constructionIntent({message},atlas),null,message)
 }
})
test('移动和增加可在一个提案中完成，保留原物件且仅两次设计推理',async()=>{
 for(const message of ['把书屋移到左边，再放一个咖啡馆。','把书屋放左边，右边建一座灯塔。']){
  const {next,prompts}=await build(message)
  assert.equal(prompts.length,2)
  assert.equal(next.plots.length,2)
  assert.deepEqual(next.plots[0],{...home.plots[0],slot:'left'})
  assert.equal(next.plots[1].kind,message.includes('灯塔')?'lighthouse':'cafe')
  assert.equal(home.plots[0].slot,'center')
 }
 const same=await turn('把书屋移到左边，再在左边建一座灯塔。')
 assert.ok(!same.invite)
 assert.deepEqual(same.site.island,home)
})
test('“在书屋旁边”只做相对定位，不会重复盖书屋',async()=>{
 for(const request of ['在书屋旁边再加个花园。','请在萤火书屋的旁边再加个花园。']){
  const {next}=await build(request)
  assert.deepEqual(next.plots.map(p=>p.kind).sort(),['garden','library'])
  assert.deepEqual(next.plots.find(p=>p.kind==='library'),home.plots[0])
 }
})
test('改岛、改招牌和改用途是三个不同的操作',async()=>{
 const a=await build('把它往左移，然后把岛名换成听海湾。')
 assert.equal(a.next.name,'听海湾')
 assert.equal(a.next.plots[0].slot,'left')
 const b=await build('让范德在那接待，把名字改成听涛书屋。')
 assert.equal(b.next.plots[0].name,'听涛书屋')
 assert.equal(b.next.name,home.name)
 const c=await build('改成专门写日记的地方。')
 assert.equal(c.next.plots[0].action,'diary')
 assert.equal(c.next.plots[0].name,home.plots[0].name)
 const d=await build('让整座岛都变成秋天，其他东西别动。')
 assert.deepEqual(d.next,{...home,biome:'autumn'})
})
test('新增和取下点缀会保留原有建筑、其它点缀和种子，失效字段拒绝导入',async()=>{
 const add=await build('再种一些野花，挂上串灯和三角彩旗，我想看萤火虫。')
 assert.deepEqual(add.next,{...home,details:['flowers','fireflies','lights','bunting']})
 const fewer=await build('去掉串灯，别的都不要动。',add.next)
 assert.deepEqual(fewer.next,{...home,details:['flowers','fireflies','bunting']})
 for(const details of [['lights','lights'],['userCode'],['flowers',2],null,{},'lights']){
  assert.throws(()=>checkAtlas({...atlas,islands:[{...home,details}]},must))
 }
 const prompt=sketchRequest({message:'帮我装饰一下',decorate:true,base:home,mode:'edit'})
 assert.match(prompt.options.grammar,/detail ::=/)
 assert.equal(parseSketch('海风岛|海岸|萤火虫').ornament,'fireflies')
 assert.equal(parseSketch('海风岛|海岸|文件'),null)
})
test('不支持的房屋与颜色、明确的主岛变动都不静默代替',async()=>{
 for(const message of ['给我建个游戏厅。','把屋顶换成米白色。','请在风铃岛广场上造一座房子。']){
  const r=await turn(message)
  assert.equal(r.invite,undefined,message)
  assert.equal(r.prompts.length,0,message)
 }
})

test('先后点名两座新建筑时不能把第一座吞掉当参照物',async()=>{
 const model='梦海岛|秋天\n中间|灯塔|云灯塔|海蓝|开圆桌|范德\n右边|咖啡馆|花间茶室|玫瑰粉|写日记|小邱'
 const base={...home,plots:[{...home.plots[0],slot:'left'}]}
 const {next}=await build('中间加一座蓝色灯塔，右边再来间粉色咖啡馆。',base,model.replace('秋天','枫林'))
 assert.deepEqual(next.plots.map(p=>[p.slot,p.kind]),[['left','library'],['center','lighthouse'],['right','cafe']])
})
