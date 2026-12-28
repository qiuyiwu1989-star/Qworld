// Opt in with npm run verify:world. Real offline model, private browser context,
// synthetic questions and an empty throwaway ledger. No external clients.
import {serve} from '../server.mjs'
import {buildExample} from '../src/shared/place-names.js'
import {createLibrary} from '../src/library/index.js'
import {generate,localProbe,stopQwen} from '../src/bridge/qwen.js'
import fs from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'
import {setTimeout as wait} from 'node:timers/promises'

process.umask(0o077)
process.chdir(fileURLToPath(new URL('../',import.meta.url)))
const film=process.argv[2]==='--film'
assert.ok(process.argv.length===(film?3:2),'用法为 npm run verify:world，录制请加 -- --film')
assert.ok(localProbe().ready&&fs.existsSync('dist/index.html'),'请先准备本机千问和构建结果')
if(fs.existsSync('local/webkit'))process.env.PLAYWRIGHT_BROWSERS_PATH??=path.resolve('local/webkit')
const {webkit}=await import('playwright-core')
const output=fs.mkdtempSync(path.join('local','archipelago-'))
const journey=fs.mkdtempSync(path.resolve('local','rehearsal-'))
let app,browser,ctx,pg,video,passed=false
const events=[],errors=[]
const viewport={width:1384,height:888}
const zero=Date.now()
function mark(label){
 const seconds=Math.round((Date.now()-zero)/10)/100
 console.log(label,seconds)
 events.push([seconds,label])
}
try{
 browser=await webkit.launch()
 app=await serve({port:0,folder:journey,library:createLibrary([]),history:{at:'',items:[]},providers:[localProbe()],islandModel:generate,model:()=>{throw Error('不允许其他模型通道')}})
 app.engine.action('settings',{values:{time:'day',season:'spring',weather:'clear',motion:true}})
 ctx=await browser.newContext({viewport,serviceWorkers:'block',permissions:[],acceptDownloads:false,deviceScaleFactor:1,
  ...(film?{recordVideo:{dir:journey,size:viewport}}:{})})
 await ctx.route('**/*',route=>{
  if(new URL(route.request().url()).origin!==app.origin){errors.push('越出小岛');return route.abort()}
  return route.continue()
 })
 pg=await ctx.newPage()
 if(film)video=pg.video()
 pg.on('pageerror',e=>errors.push(e.message))
 pg.setDefaultTimeout(22500)
 const id=s=>pg.locator('#'+s)
 const shot=label=>pg.screenshot({path:path.join(output,label+'.png')})
 const click=async loc=>{
  const el=typeof loc==='string'?id(loc):loc
  await el.waitFor()
  if(film){await el.hover();await wait(210)}
  await el.click()
 }
 const ask=async text=>{
  const field=id('talkInput')
  await field.click()
  if(film){
   let prefix=await field.inputValue()
   if(!text.startsWith(prefix)){await field.fill('');prefix=''}
   await field.evaluate(n=>n.setSelectionRange(n.value.length,n.value.length))
   for(const s of text.slice(prefix.length).match(/.{1,4}/gu)||[]){
    await pg.keyboard.insertText(s)
    await wait(102)
   }
  }else await field.fill(text)
  assert.equal(await field.inputValue(),text)
 }
 const step=ms=>wait(film?ms:Math.min(ms,920))
 mark('进入隔离手帐')
 const opening=await fetch(app.origin+'/api/launch',{method:'POST',redirect:'error',
  headers:{origin:app.origin,'content-type':'application/json','x-isle-key':app.key},body:'{}'})
 assert.equal(opening.status,200)
 const {ticket}=await opening.json()
 try{await pg.goto(app.origin+'/#join='+ticket)}catch{throw Error('隔离页面没有打开')}
 await id('start').waitFor({state:'hidden'})
 assert.ok(await id('flat').isHidden()&&pg.url()===app.origin+'/','本次需要 3D 岛屿')
 assert.equal(app.engine.getState().jobs.length,0)
 await pg.locator('[data-resident="claude"]').waitFor()
 if(film)await pg.evaluate(()=>{
  const cursor=document.createElement('span')
  cursor.style.cssText='position:fixed;top:0;left:0;pointer-events:none;width:20px;height:20px;border:3px solid white;opacity:0;z-index:9999;box-shadow:0 2px 6px #573f25a8;background:#ffb33b;border-radius:50%;transition:opacity .18s,transform .15s'
  document.body.append(cursor)
  let h
  function position(e){
   cursor.style.transform='translate('+(e.clientX-10)+'px,'+(e.clientY-10)+'px)'
   cursor.style.opacity='.93';clearTimeout(h);h=setTimeout(()=>cursor.style.opacity='0',1150)
  }
  window.addEventListener('pointermove',position,true)
  window.addEventListener('pointerdown',e=>{
   position(e)
   cursor.animate([{scale:1},{scale:1.55},{scale:1}],{duration:290})
  },true)
 })
 const stage=()=>pg.locator('#view[data-coast="try"]')
 const live=()=>pg.locator('#view[data-coast="live"]')
 const sheet=()=>pg.locator('#sheet')
 const action=name=>sheet().getByRole('button',{name,exact:true})
 const markAt=slot=>pg.locator('.coast-mark[data-slot="'+slot+'"]')
 const state=()=>app.engine.getState()
 const turn=async(text,label)=>{
  mark(label)
  await ask(text)
  if(film){await step(830);await shot(label+'对话')}
  await click('sendTalk')
  await id('conversation').waitFor({state:'hidden'})
  await stage().waitFor()
  await id('land-3d').waitFor()
  await step(1750)
  await shot(label)
 }
 await wait(1280)
 await step(1350)
 await click('talk')
 await turn(buildExample,'01-海边书屋')
 assert.equal(state().atlas.islands.length,0)
 assert.equal(await markAt('center').innerText(),'潮声书屋')
 await click('revise-3d')
 await turn('把书屋往左挪一点，换成朱红色屋顶。','02-改位置和颜色')
 assert.equal(await markAt('left').innerText(),'潮声书屋')
 await click('revise-3d')
 await turn('中间加一座蓝色灯塔，右边再来间粉色咖啡馆。','03-再添两处')
 assert.equal(await pg.locator('.coast-mark').count(),3)
 await click('revise-3d')
 await turn('把这里变成樱花盛开的样子，岛名改成栖霞岛。','04-换季命名')
 await click('revise-3d')
 await turn('在码头挂三角彩旗和串灯，沿岸多种些野花。','04b-布置码头')
 assert.equal(state().atlas.islands.length,0)
 assert.equal(state().islandUsage.length,5)
 assert.ok(state().islandUsage.every(u=>!u.stopped&&u.usage.length>=2))
 mark('落成前走到广场')
 await pg.keyboard.down('ArrowUp');await wait(1120);await pg.keyboard.up('ArrowUp')
 await step(550)
 await shot('造岛预览')
 await click('land-3d')
 await live().waitFor()
 await step(2000)
 const island=state().atlas.islands[0]
 assert.equal(island.name,'栖霞岛')
 assert.equal(island.biome,'blossom')
 assert.deepEqual(island.details,['flowers','lights','bunting'])
 assert.deepEqual(island.plots.map(p=>[p.slot,p.kind,p.color]),[['left','library','coral'],['center','lighthouse','blue'],['right','cafe','rose']])
 assert.equal(island.plots[0].host,'fande')
 assert.equal(island.plots[0].action,'meet')
 mark('进书屋看范德的分工')
 await click(markAt('left'))
 await action('开圆桌').waitFor()
 await step(1200)
 await shot('05-范德接待')
 await click(action('聊一场读书会'))
 await id('talkInput').waitFor()
 const topic=await id('talkInput').inputValue()
 assert.match(topic,/范德/)
 assert.match(topic,/Claude/)
 await ask(topic+'怎样让害羞的孩子也愿意提问？每人说一句。')
 mark('岛上共读')
 await step(780)
 await click('sendTalk')
 await pg.locator('#talkAnswer .talk-statement').first().waitFor({timeout:60000})
 const statements=pg.locator('#talkAnswer .talk-statement')
 assert.equal(await statements.count(),2)
 for(const reply of await statements.allTextContents()){
  assert.equal((reply.match(/[。？！!?]/gu)||[]).length,1,'每位伙伴都应只说一句')
  assert.doesNotMatch(reply,/[“”「」『』‘’"《》（）【】()]/u,'短句里不能有说到一半的引语')
 }
 await step(3500)
 await shot('06-书屋里读书')
 await click('endTalk')
 await id('toast').waitFor({state:'hidden'})
 await shot('07-樱花岛')
 mark('重新开一个页面，从航线回去')
 await pg.reload()
 await id('start').waitFor({state:'hidden'})
 await step(710)
 await click('more')
 await click(sheet().getByRole('button',{name:/我的群岛/}))
 await step(1100)
 await shot('08-航线')
 await click(action('去栖霞岛'))
 await live().waitFor()
 await markAt('center').waitFor()
 await step(2000)
 await shot('09-乘船回到樱花岛')
 assert.deepEqual(state().atlas.islands,[island])
 assert.equal(state().jobs.length,0)
 assert.equal(state().memories.length,0)
 assert.equal(state().islandUsage.length,6)
 assert.equal(errors.length,0)
 if(!film){
  for(const [width,height] of [[390,844],[320,568],[740,365],[1024,690]]){
   await pg.setViewportSize({width,height});await wait(460)
   await shot('live-'+width)
  }
 }
 mark('通过 · 五轮实景生成及改建，书屋内双岗共读，刷新乘船重访')
 console.log('验收画面保存在 '+output)
 passed=true
}finally{
 try{
  if(!passed){
   console.error('中断位置',events.at(-1)?.[1]||'准备环境',output,errors)
   await pg?.screenshot({path:path.join(output,'未通过.png')}).catch(()=>{})
  }
  await ctx?.close()
  if(passed&&film){
   await video.saveAs(path.join(output,'跟伙伴造一座岛.webm'))
   fs.writeFileSync(path.join(output,'步骤.json'),JSON.stringify(events,null,2)+'\n')
   console.log('隔离实录保存在 '+output)
  }
 }finally{
  stopQwen()
  app?.close()
  try{await browser?.close()}finally{fs.rmSync(journey,{recursive:true,force:true})}
 }
}
