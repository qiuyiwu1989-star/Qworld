// 本机千问 + 真人可点的 3D 界面。只使用一次性手帐和隔离书目。
import {serve} from '../server.mjs'
import {createLibrary} from '../src/library/index.js'
import {generate,localProbe,stopQwen} from '../src/bridge/qwen.js'
import {buildExample} from '../src/shared/place-names.js'
import {existsSync,mkdtempSync,rmSync,writeFileSync} from 'node:fs'
import {resolve,join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {setTimeout as delay} from 'node:timers/promises'
import assert from 'node:assert/strict'

process.umask(0o077)
process.chdir(fileURLToPath(new URL('../',import.meta.url)))
const film=process.argv[2]==='--film'
assert.equal(process.argv.length,film?3:2,'npm run verify:qworld [-- --film]')
if(existsSync('local/webkit'))process.env.PLAYWRIGHT_BROWSERS_PATH??=resolve('local/webkit')
const {webkit}=await import('playwright-core')
assert.ok(localProbe().ready&&existsSync('dist/app.js'),'先准备本机千问，构建客户端。')
const folder=mkdtempSync(resolve('local/qworld-tmp-')),out=mkdtempSync(resolve('local/qworld-run-'))
const testShelf=Array.from({length:279},(_,i)=>({id:'fixture-'+i,kind:'测试',title:'只作陈列对照'+i,summary:'只作陈列对照，不可用作推理提示。',url:'https://example.invalid/'+i}))
const events=[],errors=[],start=Date.now()
let browser,context,page,app,video,success=false,calls=0
const viewport={width:1384,height:888}
const step=text=>{
 const seconds=Math.round((Date.now()-start)/100)/10
 events.push({seconds,text})
 console.log(seconds+'s',text)
}
const shot=name=>page.screenshot({path:join(out,name+'.png')})
const watch=ms=>delay(film?ms:Math.min(ms,450))
try{
 browser=await webkit.launch()
 app=await serve({
  port:0,folder,library:createLibrary(testShelf),providers:[localProbe()],history:{items:[],at:''},
  islandModel:(q,s,opts)=>{
   assert.doesNotMatch(q,/只作陈列对照|fixture-|example\.invalid/,'藏书原文不能用于设计房子')
   calls++
   return generate(q,s,opts)
  },
  model:()=>assert.fail('不可调用外部执行端')
 })
 app.engine.action('settings',{values:{motion:true,time:'day',season:'spring',weather:'clear'}})
 const state=()=>app.engine.getState(),atlas=()=>state().atlas,first=()=>atlas().islands[0]
 context=await browser.newContext({viewport,permissions:[],serviceWorkers:'block',deviceScaleFactor:1,
   ...(film?{recordVideo:{dir:folder,size:viewport}}:{})})
 await context.route('**/*',r=>{
  const u=new URL(r.request().url())
  if(u.origin!==app.origin){errors.push('越出本机');return r.abort()}
  if(u.pathname==='/api/shelves'||u.pathname==='/api/find')errors.push('不需要原始条目')
  return r.continue()
 })
 page=await context.newPage()
 page.on('pageerror',e=>errors.push(e.message))
 page.on('response',r=>{if(r.status()>=400)errors.push(new URL(r.url()).pathname+' '+r.status())})
 page.setDefaultTimeout(32000)
 if(film)video=page.video()
 const ticket=await fetch(app.origin+'/api/launch',{method:'POST',headers:{origin:app.origin,'content-type':'application/json','x-isle-key':app.key},body:'{}'})
 assert.equal(ticket.status,200)
 await page.goto(app.origin+'/#join='+(await ticket.json()).ticket)
 const id=n=>page.locator('#'+n)
 const button=(parent,name)=>id(parent).getByRole('button',{name,exact:typeof name==='string'})
 const click=async el=>{
  const node=typeof el==='string'?id(el):el
  await node.waitFor()
  if(film){await node.hover();await delay(350)}
  await node.click()
 }
 const shore=async (kind,region)=>page.locator('#view[data-coast="'+kind+'"][data-region="'+region+'"]').waitFor()
 const view=async (kind,region,sign)=>{
  await shore(kind,region)
  await button('labels',sign).waitFor()
  await watch(1200)
 }
 const turn=async(text,label,area,sign)=>{
  step(label)
  if(text)await id('talkInput').fill(text)
  await watch(1650)
  await click('sendTalk')
  await id('conversation').waitFor({state:'hidden'})
  await view('try',area,sign)
  await shot(label)
 }
 const land=async(region,sign)=>{
  await click('land-3d')
  await view('live',region,sign)
  await id('toast').waitFor({state:'hidden'})
 }
 const visit=async(region,sign)=>{
  await click(button('shorePassage',{main:'主岸',north:'北岸',east:'东湾'}[region]))
  await view('live',region,sign)
 }
 await id('start').waitFor({state:'hidden'})
 assert.equal(page.url(),app.origin+'/')
 assert.ok(await id('flat').isHidden())
 await watch(1600)
 await click('talk')
 await turn(buildExample,'01-造一间书屋','main','潮声书屋')
 assert.equal(atlas().islands.length,0)
 await land('main','潮声书屋')
 const original=structuredClone(first())
 const originalVenue=original.plots[0].venueId
 assert.ok(originalVenue)
 await click(button('labels','潮声书屋'))
 await button('sheet','和伙伴商量加层').waitFor()
 assert.match(await id('sheet').innerText(),/279 条资料/)
 await watch(1500)
 await shot('02-书架长大了')
 const usage=state().islandUsage.length
 await click(button('sheet','和伙伴商量加层'))
 assert.equal(await id('talkInput').inputValue(),'把这间书屋改成二层，保留原来的屋顶颜色。')
 assert.equal(state().islandUsage.length,usage,'查看建议不能调用模型')
 await turn(null,'03-二层书屋','main','潮声书屋')
 assert.deepEqual(first(),original)
 await click('revise-3d')
 await turn('在北岸加一间三层画室，叫听风画室。','04-北岸三层画室','north','听风画室')
 assert.deepEqual(first(),original)
 await click('revise-3d')
 await turn('在东湾中间加一座珊瑚红的灯塔，叫潮汐灯塔。','05-东湾灯塔','east','潮汐灯塔')
 assert.deepEqual(first(),original)
 await land('east','潮汐灯塔')
 const built=structuredClone(first())
 assert.equal(built.id,original.id)
 assert.equal(built.plots.length,3)
 const get=(a,name)=>a.plots.find(p=>p.name===name)
 assert.deepEqual(get(built,'潮声书屋'),{...original.plots[0],levels:2})
 assert.equal(get(built,'听风画室').levels,3)
 assert.match(get(built,'听风画室').slot,/^north-/)
 assert.equal(get(built,'潮汐灯塔').slot,'east-center')
 step('重访主岸和北岸，核对片区名签')
 await visit('main','潮声书屋')
 await shot('06-重访主岸')
 await visit('north','听风画室')
 assert.equal(await page.locator('#labels .coast-mark').count(),1)
 await click(button('labels','听风画室'))
 assert.match(await id('sheet').innerText(),/北岸.*画室.*3 层/)
 await click(button('sheet','改建这里'))
 await turn('把这间画室搬到东湾右边。','07-跨区搬迁','east','听风画室')
 assert.deepEqual(first(),built)
 await land('east','听风画室')
 assert.deepEqual(get(first(),'听风画室'),{...get(built,'听风画室'),slot:'east-right'})
 assert.equal(await button('shorePassage','北岸').count(),0)
 await shot('08-搬迁后')
 step('刷新回岛，再撤销这次搬迁')
 await page.reload()
 await id('start').waitFor({state:'hidden'})
 await click('more')
 await click(button('sheet',/我的群岛/))
 await click(button('sheet','去'+built.name))
 await view('live','main','潮声书屋')
 await visit('east','听风画室')
 await click(button('shoreTray','我的群岛'))
 page.once('dialog',d=>d.type()==='confirm'&&d.message().includes('撤销')?d.accept():d.dismiss())
 await click('undoBuild')
 await view('live','north','听风画室')
 await id('toast').waitFor({state:'hidden'})
 await shot('09-撤销后')
 assert.deepEqual(first(),built)
 assert.equal(atlas().undo,null)
 assert.equal(state().jobs.length,0)
 assert.equal(state().memories.length,0)
 assert.equal(state().islandUsage.length,5)
 assert.ok(state().islandUsage.every(x=>x.usage.length>0&&!x.stopped))
 assert.deepEqual(errors,[])
 step('通过 · 5 轮造岛与改建，未发送正式委托或自动转存记忆')
 writeFileSync(join(out,'session.json'),JSON.stringify({version:1,fixtureItems:testShelf.length,events,calls,rounds:state().islandUsage.length,verified:true},null,2)+'\n')
 success=true
}finally{
 if(!success){
  console.error('中断位置',events.at(-1)?.text||'开始',errors,await page?.locator('body').innerText().then(x=>x.slice(-460)).catch(()=>''))
  await shot('未通过').catch(()=>{})
 }
 try{
  await context?.close()
  if(success&&film)await video.saveAs(join(out,'Qworld.webm'))
  console.log(out)
 }finally{
  stopQwen()
  app?.close()
  try{await browser?.close()}finally{rmSync(folder,{recursive:true,force:true})}
 }
}
