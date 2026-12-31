// BROWSER=webkit node tests/plan-entry.mjs
// BROWSER=chromium [CHROMIUM_PATH=/path/to/chrome-headless-shell] node tests/plan-entry.mjs
// Exercise the existing dist, never the installed app or a running instance.
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {setImmediate as next} from 'node:timers/promises'
import {existsSync,globSync} from 'node:fs'
import {mkdir,mkdtemp,readFile,rm} from 'node:fs/promises'
import {join,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {createLibrary} from '../src/library/index.js'

process.umask(0o077)
const root=fileURLToPath(new URL('../',import.meta.url))
const client=process.env.BROWSER||(process.env.CHROMIUM_PATH?'chromium':'webkit')
assert.ok(['webkit','chromium'].includes(client),'BROWSER 应为 webkit 或 chromium')
if(!process.env.PLAYWRIGHT_BROWSERS_PATH&&existsSync(join(root,'local/webkit')))
 process.env.PLAYWRIGHT_BROWSERS_PATH=join(root,'local/webkit')
const {webkit,chromium}=await import('playwright-core')
const bin=process.env.PLAYWRIGHT_BROWSERS_PATH
const shell=bin&&bin!=='0'&&globSync('chromium_headless_shell-*/**/chrome-headless-shell',{cwd:bin}).sort((a,b)=>b.localeCompare(a,'en',{numeric:true}))[0]
const chromiumPath=process.env.CHROMIUM_PATH||(shell?resolve(bin,shell):undefined)

// serve() unconditionally loads the optional local product supplement. Keep
// that one lookup empty as well as supplying synthetic history and books.
const links=new URL('../src/library/links.mjs',import.meta.url).href
const hook=registerHooks({load(url,context,next){
 if(url===links)return {format:'module',shortCircuit:true,source:'export const readWorkLinks=()=>()=>null'}
 return next(url,context)
}})
const {serve}=await import('../server.mjs').finally(()=>hook.deregister())
const dir=join(root,'dist'),plan=JSON.parse(await readFile(join(dir,'plan-data.json'),'utf8'))
const ids=Array.from({length:64},(_,i)=>String(i+1).padStart(2,'0'))
assert.deepEqual(plan.items.map(i=>i.id),ids,'构建产物必须逐项提供 01 至 64')
const qids=['Q01','Q02','Q03','Q04','Q05','Q06','Q07']
assert.deepEqual(plan.qworld.items.map(i=>i.id),qids,'并行计划必须逐项提供 Q01 至 Q07')
const library=createLibrary(['书章','演讲','幻灯','方法论','产品'].map((kind,i)=>({
 id:'entry-'+i,kind,title:'合成练习'+kind,source:'练习书架',
 summary:'用自主提问检查标题、证据和讨论路径。',text:'本次自主提问只使用合成资料。',
 url:'https://qiuyiwu.com/fixture-not-fetched/'+i,tags:['自主提问']
})))

// Expectations are intentionally independent of buildboard.js. Check the
// landing action as well as the route, especially when several tasks share it.
const contract={
 help:['登岛指南','平面模式'],channels:['通道与身份','重新核对本机客户端'],
 people:['风铃岛居民','M5'],tasks:['委托簿','发起委托'],
 compose:['发起委托','交付与验收'],map:['风铃岛地图','南岸码头'],
 decor:['布置我的家','心愿'],library:['红枫书屋','知识路径'],
 climate:['时间与天气','季节'],backup:['备份与恢复','备份'],
 relay:['设备接力','登记设备'],guests:['登记与试岗','登记为候选'],
 soundPanel:['声音和朗读','全部静音'],news:['岛上收件箱','待办'],
 settings:['设置与存档','连接与权限'],network:['我的组织网络','跨单交接'],
 comparisons:['同题对照','预览第一次发送'],meet:['广场圆桌','我的初判'],
 exhibits:['成果展','你已亲自采纳'],trails:['知识路径','换起点'],
 history:['海风邮局 · 交接档案','0 条关联记录'],skills:['技能工坊','找资料'],
 projects:['我的项目夹','新建项目'],memory:['记忆花园','记一条'],
 timeline:['时间轴与回顾','近 7 天'],progress:['成长手帐','我的判断'],
 shelfTool:['让其他工具查书','在本机自检'],chat:['范德 · 对话','本轮消息'],evaluations:['验收题库','复测我的固定题'],
 voyage:['风铃岛码头','拾光岛'],firstWeek:['第一周可以做什么','看我的里程碑']
}
const expected={
 '01':'help','02':'channels','03':'people','04':'tasks','05':'people','06':'compose',
 '07':'map','08':'map','09':'decor','10':'library','11':'climate','12':'backup',
 '13':'channels','14':'people','15':'relay','16':'guests','17':'soundPanel','18':'people',
 '19':'news','20':'chat','21':'settings','22':'compose','23':'compose','24':'tasks',
 '25':'compose','26':'comparisons','27':'meet','28':'tasks','29':'tasks','30':'exhibits',
 '31':'library','32':'library','33':'library','34':'trails','35':'library','36':'history',
 '37':'skills','38':'projects','39':'map','40':'map','41':'climate','42':'soundPanel',
 '43':'decor','44':'help','45':'memory','46':'memory','47':'memory','48':'timeline',
 '49':'progress','50':'progress','51':'climate','52':'compose','53':'people','54':'network',
 '55':'news','56':'evaluations','57':'settings','58':'tasks','59':'comparisons','60':'shelfTool',
 '61':'tasks','62':'relay','63':'voyage','64':'firstWeek'
}
assert.deepEqual(Object.keys(expected).sort(),ids)
const kinds={'31':'书章','32':'演讲','33':'幻灯','35':'产品'}
const area=join(root,'local','entrytest')
await mkdir(area,{recursive:true})
const folder=await mkdtemp(join(area,'case-'))
const errors=[],seen=new Set()
let app,browser,page,sheet,step='启动'
const issue=msg=>errors.push(step+' · '+msg)
const button=name=>sheet.getByRole('button',{name,exact:true})
const words=text=>sheet.getByText(text,{exact:true})
const screen=name=>page.locator('#panel[data-page="'+name+'"]').waitFor()
const back=async name=>{await page.locator('#back').click();await screen(name)}
const log=msg=>console.log(client+' · '+msg)
// Seed a read-only walkthrough with enough distinct states to prove filters,
// handoff mode and exhibit navigation. The fixture uses local pure tools only.
async function examples(){
 const act=app.engine.action
 const submit=async (title,options={},expected='ready')=>{
  const {id}=act('submit',{title,owner:'claude',team:['claude','kimi-code'],provider:'local',
   type:'task',skill:'brief',goal:'核对步骤',context:'课堂提问后先记录回答。',...options})
  const job=()=>app.store.state.jobs.find(j=>j.id===id)
  for(let i=0;i<100&&['running','queued'].includes(job().status);i++)await next()
  assert.equal(job().status,expected,title)
  return job()
 }
 const approved=await submit('合成练习甲')
 act('decision',{id:approved.id,status:'ready',n:1,action:'accepted'})
 await submit('合成练习乙',{owner:'kimi-code',team:['kimi-code'],skill:'test',
  parent:{id:approved.id,n:1,actors:['claude']},context:approved.versions[0].output})
 await submit('zxcv987654321',{owner:'fande',team:['fande'],skill:'research'},'blocked')
 act('memory',{scope:'personal',text:'合成练习记忆',source:'一次性测试'})
 assert.equal(app.store.state.jobs.length,3)
}
async function launch(){
 app=await serve({port:0,folder,dir,library,providers:[],history:{at:'',items:[]},
  model:async()=>{issue('调用模型');throw Error('隔离测试禁止模型调用')}})
 await examples()
 const small=client==='webkit'
 browser=small?await webkit.launch({executablePath:process.env.WEBKIT_PATH}):
  await chromium.launch({executablePath:chromiumPath,args:['--disable-gpu','--disable-background-networking']})
 const ctx=await browser.newContext({viewport:small?{width:375,height:812}:{width:1280,height:810},
  hasTouch:small,serviceWorkers:'block',acceptDownloads:false,reducedMotion:'reduce'})
 const safe=new Set(['state','revision','plan','history','relay','shelves','find','card'])
 await ctx.route('**/*',route=>{
  const req=route.request(),url=new URL(req.url()),path=url.pathname
  const allowed=req.method()==='GET'?(!path.startsWith('/api/')||safe.has(path.slice(5))):
   req.method()==='POST'&&path==='/api/pair'
  if(url.origin===app.origin&&allowed)return route.continue()
  issue(url.origin===app.origin?'拦截非只读请求 '+req.method()+' '+path:'已拦截站外请求')
  return route.abort()
 })
 page=await ctx.newPage()
 page.setDefaultTimeout(5000)
 page.on('pageerror',e=>issue(e.message.slice(0,180)))
 page.on('response',r=>{if(r.status()>=400)issue(r.status()+' '+new URL(r.url()).pathname)})
 page.on('dialog',d=>{issue('不该弹出确认框');return d.dismiss()})
 await page.addInitScript(()=>{
  const original=HTMLCanvasElement.prototype.getContext
  HTMLCanvasElement.prototype.getContext=function(type,...args){
   return /webgl/i.test(type)?null:original.call(this,type,...args)
  }
 })
 const launch=await fetch(app.origin+'/api/launch',{method:'POST',redirect:'error',
  headers:{origin:app.origin,'content-type':'application/json','x-isle-key':app.key},body:'{}'})
 assert.equal(launch.status,200)
 const {ticket}=await launch.json()
 await page.goto(app.origin+'/#join='+ticket)
 await page.locator('#start').waitFor({state:'hidden',timeout:18000})
 await page.locator('#flat').waitFor()
 assert.equal(page.url(),app.origin+'/')
 sheet=page.locator('#sheet')
}
async function board(){
 if(await page.locator('#panel').isVisible())await page.locator('#close').click()
 await page.locator('#more').click()
 await words('建设手帐').click()
 await screen('buildboard')
 await sheet.getByPlaceholder('找任务、岗位、关键词或自己的意见').waitFor()
}
async function check(id){
 const route=expected[id]
 const [title,action]=contract[route]
 const actual=await page.locator('#panel').getAttribute('data-page')
 const heading=await page.locator('#title').innerText()
 assert.equal(actual,route,'实际到达「'+heading+'」('+actual+')，预期「'+title+'」('+route+')')
 assert.equal(heading,title)
 await sheet.getByText(route==='compose'?/交付与验收|自己安排分工与细节/:action,{exact:false}).first().waitFor({timeout:2000})
 const body=await sheet.innerText()
 if(kinds[id]){
  assert.equal(await button(kinds[id]).getAttribute('aria-pressed'),'true','未选中 '+kinds[id])
  await words('合成练习'+kinds[id]).waitFor()
  assert.equal(await sheet.locator('.results .line').count(),1)
 }
 if(['06','23','25','52'].includes(id)){
  const text=await sheet.locator('textarea').first().inputValue()
  assert.match(text,id==='23'?/设计一节课/:/自主提问/)
  if(id==='23')await button('按题目推荐').waitFor()
  else{
   await button('核对本机委托').waitFor()
   assert.match(body,/范德/)
   assert.equal(await sheet.getByLabel('实际执行').inputValue(),'local')
  }
 }
 // Follow the safe, read-only part of each route past shared list screens.
 const drill={
  '04':['合成练习甲','实际交接'],'24':['合成练习乙','实际交接'],
  '28':['合成练习乙','退回修改'],'29':['合成练习甲','导出所有版本'],
  '30':['合成练习甲','保存复盘'],'58':['zxcv987654321','调整后重新交付'],
  '61':['合成练习甲','请外援评审']
 }[id]
 if(drill){
  await words(drill[0]).click();await screen('detail')
  await words(drill[1]).waitFor()
  await back(route)
 }
 if(id==='12')await button('下载本机存档').waitFor()
 if(id==='15'||id==='62')assert.match(body,/已登记 0/)
 if(id==='15'){
  await button('登记设备').click();await screen('register')
  await button('下载设备工具').waitFor();await back('relay')
 }
 if(id==='17'){
  await button('试听系统声音').click();await screen('speak')
  await button('开始朗读').waitFor();await button('停止朗读').waitFor()
  await back('soundPanel')
 }
 if(id==='20'){
  assert.equal(await button('预览并发送').isDisabled(),true)
  assert.match(body,/本次引用的记忆 · 0/)
 }
 if(id==='23'){
  await button('按题目推荐').click()
  await button('采用分工').waitFor()
 }
 if(id==='21')await button('暂停接单').waitFor()
 const filter={'28':'等我验收','49':'回顾','50':'岗位','54':'跨单交接','58':'需处理'}[id]
 if(filter)assert.equal(await button(filter).getAttribute('aria-pressed'),'true','未定位到 '+filter)
 if(id==='28'||id==='58'){
  await words(id==='28'?'合成练习乙':'zxcv987654321').waitFor()
  assert(!body.includes('合成练习甲'),'当前筛选不应包括已采纳')
 }
 if(id==='45'||id==='46'||id==='47'){
  if(id==='47')await words('合成练习记忆').click()
  else await button('记一条').click()
  await screen('memoryForm')
  await sheet.getByLabel(/引用范围/).waitFor()
  if(id==='47')for(const caption of ['保存记忆','停用','删除'])await button(caption).waitFor()
  await back('memory')
 }
 if(id==='54'){
  await words('Claude → Kimi · 1 单').click()
  await words('原稿 · 第 1 稿').waitFor()
  await words('接续单 · 第 1 稿').waitFor()
 }
 if(id==='57')await words('查看今日用量').waitFor()
 if(id==='60')await button('在本机自检').waitFor()
 if(id==='26'||id==='59'){
  assert.match(body,/已就绪 0 \/ 3/)
  for(const channel of ['本机千问','Codex CLI','Claude CLI'])assert.ok(body.includes(channel),channel)
  assert.equal(await button('预览第一次发送').isDisabled(),true)
 }
 if(id==='42')await button('播放岛上声音').waitFor()
 if(id==='56'){
  assert.equal(await button('复测我的固定题').isDisabled(),true)
  await sheet.locator('details summary').first().click()
  await button('纳入固定验收题').first().waitFor()
 }
 if(id==='63')await words('打开参观窗口').waitFor()
 if(id==='64')assert.equal(await sheet.locator('.break').count(),7)
 const overflow=await sheet.evaluate(n=>Math.max(n.scrollWidth-n.clientWidth,document.documentElement.scrollWidth-innerWidth))
 assert(overflow<=2,'超宽 '+overflow+'px')
 return heading
}
try{
 await launch()
 const before=structuredClone(app.store.state)
 await board()
 for(const item of plan.items){
  step=item.id+' '+item.name
  try{
   const heading=item.id+' · '+item.name
   await sheet.getByPlaceholder('找任务、岗位、关键词或自己的意见').fill(item.name)
   await words(heading).click()
   await screen('planStep')
   assert.equal(await page.locator('#title').innerText(),heading)
   await words(item.entry).first().waitFor()
   await button('去试用').click()
   await page.waitForFunction(()=>{
    const key=document.querySelector('#panel').dataset.page,t=document.querySelector('#title').textContent
    return key!=='planStep'&&!!t&&t!=='懿世界'
   })
   const actual=await check(item.id)
   await back('planStep')
   await button('去试用').waitFor()
   assert.equal(await page.locator('#title').innerText(),heading,'未返回同一项')
   await back('buildboard')
   seen.add(item.id)
   log(step+' → '+actual+' → 原项')
  }catch(err){
   const message=err.message.split('\n').filter(Boolean).slice(0,3).join(' ')
   issue(message);log('失败 '+step+' · '+message)
   await board()
  }
 }
 if(client==='webkit')await page.setViewportSize({width:320,height:744})
 await button('造岛 · 7 项').click()
 await words('世界生成引擎').waitFor()
 for(const item of plan.qworld.items){
  step=item.id+' '+item.name
  const heading=item.id+' · '+item.name
  await sheet.getByPlaceholder('找任务、岗位、关键词或自己的意见').fill(item.id.toLowerCase())
  await words(heading).click()
  await screen('planStep')
  assert.equal(await page.locator('#title').innerText(),heading)
  await words(item.entry).waitFor()
  if(item.id==='Q04'){
   await words('前置与后续工作').click()
   const base=plan.items.find(t=>t.id==='10')
   await words(base.id+' · '+base.name).click()
   await words(base.entry).waitFor()
   await back('planStep')
   await words(item.entry).waitFor()
  }
  assert.ok(await sheet.evaluate(n=>n.scrollWidth<=n.clientWidth+2),'任务说明超宽 '+item.id)
  await button('去试用').click()
  await screen('atlas')
  assert.equal(await page.locator('#title').innerText(),'我的群岛')
  assert.ok(await sheet.evaluate(n=>n.scrollWidth<=n.clientWidth+2),'群岛入口超宽 '+item.id)
  await back('planStep')
  await button('去试用').waitFor()
  assert.equal(await page.locator('#title').innerText(),heading)
  await back('buildboard')
  await words('世界生成引擎').waitFor()
  assert.equal(await button('造岛 · 7 项').getAttribute('aria-pressed'),'true')
  assert.equal(await sheet.getByPlaceholder('找任务、岗位、关键词或自己的意见').inputValue(),item.id.toLowerCase())
  assert.ok(await sheet.evaluate(n=>n.scrollWidth<=n.clientWidth+2),'路线筛选超宽 '+item.id)
  log(step+' → 我的群岛 → 原项')
 }
 assert.deepEqual(app.store.state,before,'打开入口不应写入存档')
 assert.equal(app.engine.getState().calls,0)
 log('通过 '+seen.size+'/64 和 Qworld '+qids.length+'/7，异常 '+errors.length)
 assert.deepEqual(errors,[])
 assert.equal(seen.size,64)
}finally{
 try{await browser?.close()}finally{app?.close();await rm(folder,{recursive:true,force:true})}
}
