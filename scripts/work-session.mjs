// Exercises the actual local model and public 3D UI with synthetic work.
// Isolated journal, ephemeral port, no access to another island's data.
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {existsSync,mkdtempSync,rmSync,writeFileSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {setTimeout as wait} from 'node:timers/promises'
import {serve} from '../server.mjs'
import {setupPlaza,checkPlaza} from './plaza-work.mjs'
import {createLibrary} from '../src/library/index.js'
import {generate,localProbe,stopQwen} from '../src/bridge/qwen.js'
import {continuityRequest} from '../src/shared/continuity.js'

process.umask(0o077)
process.chdir(fileURLToPath(new URL('../',import.meta.url)))
const film=process.argv.includes('--film'),plaza=process.argv.includes('--plaza')
assert.equal(process.argv.length,2+Number(film)+Number(plaza),'npm run verify:work [-- --film] [--plaza]')
if(existsSync('local/webkit'))process.env.PLAYWRIGHT_BROWSERS_PATH??=resolve('local/webkit')
const {webkit}=await import('playwright-core')
assert.ok(localProbe().ready&&existsSync('dist/app.js'),'需要已有的本机千问组件和前端构建。')
const folder=mkdtempSync(resolve('local/work-visit-tmp-')),out=mkdtempSync(resolve('local/work-visit-'))
const start=Date.now(),events=[],errors=[],calls=[],requests=[]
const step=text=>{
 const t=Math.round((Date.now()-start)/100)/10
 console.log(t+'s · '+text)
 events.push({t,text})
}
const viewport={width:1280,height:800}
const make=(name,sign,kind,seed)=>({id:randomUUID(),name,seed,biome:'coast',plots:[
 {slot:'center',venueId:randomUUID(),name:sign,kind,host:'fande',color:'mint',action:'library'}]})
const book=make('拾光岛','潮汐书屋','library',493),studio=make('南风岛','海风画室','studio',921)
const course='和海浪一起上课',question='下回试试让孩子们从脚印说起？'
let browser,context,app,page,video,passed=false
const watch=ms=>wait(film?ms:Math.min(ms,260))
const shot=name=>page.screenshot({path:join(out,name+'.png')})
const service=(prompt,signal,opts)=>{
 assert.ok(!prompt.includes(question),'不得把私人书签带给模型')
 calls.push(prompt)
 return generate(prompt,signal,opts)
}
try{
 browser=await webkit.launch()
 app=await serve({port:0,folder,library:createLibrary([]),history:{items:[],at:''},providers:[localProbe()],
  islandModel:service,model:async(name,prompt,signal)=>{
   assert.equal(name,'qwen')
   return service(prompt,signal,{max:420,temp:.15})
  }})
 const state=()=>app.engine.getState(),post=(key,args)=>app.engine.action(key,args)
 post('settings',{values:{time:'day',motion:true,season:'spring',weather:'clear'}})
 let sample,projectId,summary
 if(plaza)sample=await setupPlaza({state,post,step})
 else{
  for(const [version,island] of [book,studio].entries())app.engine.applyBuild({version,island,remove:false})
  projectId=post('project',{action:'create',name:course,goal:'用水线的变化引出学生自己的问题',team:['fande'],lead:'fande',due:''}).id
  for(const spot of [book,studio])post('continuity',continuityRequest(state(),'link',{projectId,venueId:spot.plots[0].venueId}))
 }
 context=await browser.newContext({viewport,permissions:[],serviceWorkers:'block',deviceScaleFactor:1,
  ...(film?{recordVideo:{dir:folder,size:viewport}}:{})})
 await context.route('**/*',route=>{
  const req=route.request(),url=new URL(req.url())
  if(url.origin!==app.origin){errors.push('越出本机');return route.abort()}
  if(req.method()==='POST')requests.push(url.pathname)
  return route.continue()
 })
 page=await context.newPage()
 if(film)video=page.video()
 page.on('pageerror',err=>errors.push(err.message))
 page.on('response',r=>{if(r.status()>=400)errors.push(new URL(r.url()).pathname+' '+r.status())})
 page.setDefaultTimeout(30000)
 const q=s=>page.locator(s)
 const id=s=>q('#'+s)
 const btn=(parent,name)=>id(parent).getByRole('button',{name,exact:typeof name==='string'})
 const click=async node=>{
  const item=typeof node==='string'?id(node):node
  await item.scrollIntoViewIfNeeded()
  if(film){await item.hover();await wait(310)}
  await item.click()
 }
 const sheet=name=>click(btn('sheet',name))
 const pause=async(key,ms=1400)=>{await watch(750);await shot(key);await watch(ms)}
 const panel=name=>q('#panel[data-page="'+name+'"]').waitFor()
 const say=async text=>{
  const field=id('talkInput')
  if(film)await field.pressSequentially(text,{delay:85})
  else await field.fill(text)
  await watch(530);await click('sendTalk')
 }
 const r=await fetch(app.origin+'/api/launch',{method:'POST',redirect:'error',headers:{origin:app.origin,'content-type':'application/json','x-isle-key':app.key},body:'{}'})
 assert.equal(r.status,200)
 await page.goto(app.origin+'/#join='+(await r.json()).ticket)
 const fande=q('#labels .person').filter({hasText:'范德'})
 await fande.waitFor()
 if(plaza)summary=await checkPlaza({sample,state,post,step,calls,requests,q,id,btn,click,sheet,say,panel,pause,watch,shot})
 else{
  step('入岛 · 一份海边自然课的测试委托')
  await watch(1450)
  const order={type:'task',skill:'write',title:'海浪究竟到了哪里？',owner:'fande',team:['fande'],provider:'qwen',
   goal:'给一段可以直接念给小学生的开场白，请同学从岸上观察水线的变化，提出一个自己的问题，只写两句话，60字以内。',
   context:'自然课，学生在安全的远处观察海浪，不能靠近水边。',projectId,projectUpdated:state().projects[0].updated}
  const {id:jobId}=post('submit',{...order,confirmation:post('preview',order).key})
  const job=()=>state().jobs.find(t=>t.id===jobId)
  const article=()=>job().versions[0].output
  await fande.filter({hasText:/忙碌|待验收|等你验收|交付|待收/}).waitFor({timeout:15000})
  await pause('01-风铃岛',1250)
  step('从广场走到范德身边，当面核对进展')
  await click(fande)
  await id('talkInput').waitFor()
  await watch(1000)
  await say('你在忙什么？')
  await q('.talk-work').waitFor()
  await pause('02-当面问')
  assert.equal(calls.length,1,'询问进展不得调用模型')
  for(let i=0;i<650&&['queued','running'].includes(job().status);i++)await wait(180)
  assert.equal(job().status,'ready')
  assert.ok(article()?.trim())
  await q('.talk-work').filter({hasText:'待你验收'}).waitFor()
  assert.match(await q('.talk-reply').innerText(),/我把.*交回来了/)
  await pause('02b-交回来了',1150)
  step('范德通过本机千问交稿，手帐只记一次执行')
  await click('endTalk')
  await watch(850)
  await click('talk')
  await say('谁在等我？')
  await q('.talk-work').waitFor()
  assert.equal(calls.length,1)
  await pause('03-等我验收')
  await click(q('.talk-work'));await panel('detail')
  assert.ok((await id('sheet').innerText()).includes(article().trim().slice(0,14)))
  await pause('04-看稿')
  await sheet(/留在桌上/);await panel('deskPick');await sheet(/和海浪一起上课/);await panel('deskSave')
  await q('#sheet textarea').fill(question)
  await watch(1050)
  assert.equal(state().continuity.bookmarks.length,0)
  await sheet('确认留书签');await panel('desk')
  await pause('05-书签',1650)
  await click('close')
  step('同一份原稿，换一座岛打开')
  await click('seaMap');await panel('seaChart')
  await pause('06-航海图',1500)
  await sheet('去自建岛「拾光岛」')
  await q('#view[data-coast=live]').waitFor()
  const sign=btn('labels',/潮汐书屋/)
  await sign.waitFor()
  await pause('07-到书屋',1700)
  await click(sign);await panel('seaside')
  await watch(900)
  await click(q('.deskEntry'));await panel('desk')
  assert.ok((await id('sheet').innerText()).includes(question))
  assert.equal(state().continuity.bookmarks[0].jobId,jobId)
  await pause('08-同一页')
  step('当面续写，私人问题留在书签')
  await sheet('一起聊这一稿')
  await id('talkInput').waitFor()
  await watch(1350)
  await say('把上一稿改成一句能直接念给同学们的开场白，保留观察水线的动作。')
  const keep=btn('conversation','留在项目里')
  await keep.waitFor({timeout:135000})
  assert.ok(calls.slice(1).some(prompt=>prompt.includes(article().trim().slice(0,14))))
  assert.equal(state().jobs.length,1)
  await pause('09-当面续写',2200)
  await click(keep);await panel('deskPick');await sheet(/和海浪一起上课/);await panel('deskSave')
  await watch(1050);await sheet('确认收稿并留书签');await panel('desk')
  assert.equal(state().jobs.length,2)
  assert.equal(state().projects[0].tasks.length,2)
  assert.equal(state().continuity.links.length,2)
  assert.equal(state().memories.length,0)
  assert.equal(requests.filter(path=>path==='/api/island-keep').length,1)
  assert.equal(requests.filter(path=>path==='/api/island-talk').length,1)
  assert.equal(state().usage.length,1)
  assert.equal(state().islandUsage.length,1)
  await pause('10-回到项目',1900)
  step('通过 · 两份稿件都留待本人验收，没有新增长期记忆')
  summary={assignments:1,dialogues:1,drafts:2}
 }
 assert.deepEqual(errors,[])
 writeFileSync(join(out,'session.json'),JSON.stringify({version:1,events,calls:calls.length,...summary,verified:true},null,2)+'\n')
 passed=true
}finally{
 if(!passed){
  console.error('中断位置',events.at(-1)?.text||'入岛',errors,await page?.locator('body').innerText().then(x=>x.slice(-420)).catch(()=>''))
  await shot('未通过').catch(()=>{})
 }
 try{
  await context?.close()
  if(passed&&film)await video.saveAs(join(out,'Qworld.webm'))
  console.log(out)
 }finally{
  stopQwen()
  app?.close()
  try{await browser?.close()}finally{rmSync(folder,{recursive:true,force:true})}
 }
}
