// BROWSER=webkit node tests/conversation-ui.mjs
// BROWSER=chromium [CHROMIUM_PATH=/path/to/chrome-headless-shell] node tests/conversation-ui.mjs
// Existing dist only. No GPU, microphone, installed client or private journal.
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {existsSync,globSync} from 'node:fs'
import {mkdtemp,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {setTimeout as delay} from 'node:timers/promises'
import {createLibrary} from '../src/library/index.js'

process.umask(0o077)
process.env.YIVERSE_QWEN_DISABLED='1'
process.env.YIVERSE_VOICE_DISABLED='1'
const root=fileURLToPath(new URL('../',import.meta.url)),dir=join(root,'dist')
const client=process.env.BROWSER||(process.env.CHROMIUM_PATH?'chromium':'webkit')
assert.ok(['webkit','chromium'].includes(client),'BROWSER 应为 webkit 或 chromium')
if(!process.env.PLAYWRIGHT_BROWSERS_PATH&&existsSync(join(root,'local/webkit')))
 process.env.PLAYWRIGHT_BROWSERS_PATH=join(root,'local/webkit')
const {webkit,chromium}=await import('playwright-core')
const bin=process.env.PLAYWRIGHT_BROWSERS_PATH
const shell=bin&&bin!=='0'&&globSync('chromium_headless_shell-*/**/chrome-headless-shell',{cwd:bin}).sort((a,b)=>b.localeCompare(a,'en',{numeric:true}))[0]
const chromiumPath=process.env.CHROMIUM_PATH||(shell?resolve(bin,shell):undefined)
const links=new URL('../src/library/links.mjs',import.meta.url).href
const hook=registerHooks({load(url,context,next){
 if(url===links)return {format:'module',shortCircuit:true,source:'export const readWorkLinks=()=>()=>null'}
 return next(url,context)
}})
const {serve}=await import('../server.mjs').finally(()=>hook.deregister())
const example={id:'ui-tide',kind:'书章',title:'潮汐观察',source:'合成练习资料',summary:'比较两次潮汐记录。',text:'先标记海浪到过的最高位置，等待下一轮潮汐，再观察水线是否变化。',url:'https://qiuyiwu.com/fixture-not-fetched/tides'}
const sizes=[[320,568],[390,844],[568,320],[1280,800]]
const errors=[]
const log=(label,msg)=>console.log(client+' · '+label+' · '+msg)
const browser=await (client==='webkit'?webkit.launch({executablePath:process.env.WEBKIT_PATH}):
 chromium.launch({executablePath:chromiumPath,args:['--disable-gpu','--disable-background-networking']}))

async function check(width,height){
 const touch=width<800,label=width+'×'+height
 let stage='启动临时岛屿',app,ctx,page,plan
 const folder=await mkdtemp(join(tmpdir(),'yi-conversation-ui-'))
 const library=createLibrary([{...example}])
 const inbound=[],calls=[],unexpected=[],forgotten=new Set()
 const state=()=>app.engine.getState()
 const report=msg=>errors.push(label+' · '+stage+' · '+msg)
 const verify=(ok,msg)=>{if(!ok)report(msg)}
 const locator=id=>page.locator('#'+id)
 const talk=()=>locator('conversation')
 const choice=pattern=>talk().locator('.talk-choices').getByRole('button',{name:pattern})
 const panel=key=>page.locator('#panel[data-page="'+key+'"]').waitFor()
 const field=()=>locator('talkInput')
 const press=async target=>{
  const el=typeof target==='string'?locator(target):target
  return touch?el.tap():el.click()
 }
 const action=name=>press(choice(name))
 const sheetButton=name=>press(locator('sheet').getByRole('button',{name}))
 const say=msg=>{stage=msg}
 async function until(fn,reason,limit=3500){
  const end=Date.now()+limit
  while(!fn()){
   if(Date.now()>end)throw Error(reason)
   await delay(24)
  }
 }
 function expect(selection,text){
  plan={selection,text,offset:calls.length}
  return plan
 }
 async function islandModel(prompt,signal,options){
  // Proposal generation has a grammar of its own after the initial router.
  const first=plan?.offset===calls.length
  calls.push({prompt,first})
  if(!plan||(first&&!options?.grammar)||calls.length-plan.offset>2){
   unexpected.push('未经预期的推理')
   throw Error('不允许额外调用')
  }
  if(!first&&plan.text===null)return new Promise((resolve,reject)=>{
   const task=plan
   task.waiting=true
   task.finish=text=>resolve({text,usage:{input:35,output:8,usd:0}})
   const cancel=()=>{task.cancelled=true;reject(Error('合成中止'))}
   if(signal.aborted)cancel()
   else signal.addEventListener('abort',cancel,{once:true})
  })
  return {text:first?plan.selection:plan.text,usage:{input:41,output:9,usd:0}}
 }
 async function measure(){
  const findings=await page.evaluate(async()=>{
   await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))
   const seen=[],W=innerWidth,H=innerHeight
   const on=node=>node?.getClientRects().length&&getComputedStyle(node).visibility!=='hidden'
   const visible=selector=>[...document.querySelectorAll(selector)].filter(on)
   const area=(selector,key)=>{
    for(const node of visible(selector)){
     const box=node.getBoundingClientRect(),name=node.id||node.className||key
     if(box.left< -1||box.right>W+1||box.top< -1||box.bottom>H+1)
      seen.push(name+' 越界 '+[box.left,box.top,box.right,box.bottom].map(Math.round).join(','))
     if(node.scrollWidth>node.clientWidth+2)seen.push(name+' 横向溢出 '+node.scrollWidth+' > '+node.clientWidth)
    }
   }
   if(document.documentElement.scrollWidth>W+1)seen.push('页面横向滚动')
   area('#dock,#talk,#panel,#sheet,#conversation,.talk-letter,.talk-tray,.talk-heading,.talk-body,.talk-choices,.talk-form,#sendTalk,#talkInput,#stopTalk','对话')
   for(const node of visible('#talk,#endTalk,#newTopic,#talkHistory,#talkProvider,#sendTalk,#talkInput,#stopTalk,#resumeTalk')){
    const b=node.getBoundingClientRect()
    const hit=document.elementFromPoint(b.left+b.width/2,b.top+b.height/2)
    if(!node.contains(hit))seen.push(node.id+' 点击位置被 '+(hit?.id||hit?.className||'其他元素')+' 遮挡')
   }
   const letter=visible('.talk-letter')[0],tray=visible('.talk-tray')[0],body=visible('.talk-body')[0]
   if(letter&&tray&&letter.getBoundingClientRect().top<tray.getBoundingClientRect().bottom-1)seen.push('顶部操作和答复区域重叠')
   if(body&&body.clientHeight<24)seen.push('答复高度不足一行 '+body.clientHeight)
   return seen
  })
  for(const issue of findings)report(issue)
 }
 async function open(){
  await press('talk');await field().waitFor()
  assert.equal(await locator('view').evaluate(v=>v.inert),true)
 }
 async function close(){
  await press('endTalk')
  await talk().waitFor({state:'hidden'})
  assert.equal(await locator('view').evaluate(v=>v.inert),false)
 }
 async function send(selection,output,click,expected){
  const task=expect(selection,output),at=inbound.length,used=state().islandCalls
  await click()
  await until(()=>inbound.length>at,'没有提交问题')
  const message=inbound[at].message
  await page.waitForFunction(text=>{
   const node=document.getElementById('conversation')
   return !!node.querySelector('.talk-warning')||node.dataset.stage==='reply'&&node.querySelector('.talk-quote')?.title===text&&!!node.querySelector('#talkInput')
  },message)
  assert.equal(await talk().locator('.talk-warning').count(),0,'正常发问却出现警告')
  assert.equal(inbound.length,at+1,'问题被重复发送')
  assert.equal(state().islandCalls,used+1)
  assert.equal(state().calls,0,'普通委托通道不应扣次')
  assert.deepEqual(calls.slice(task.offset).map(c=>c.first),output===undefined?[true]:[true,false])
  assert.ok((await locator('talkAnswer').innerText()).includes(expected||output),'页面没有显示本轮回答')
  plan=null
  await measure()
  return inbound[at]
 }
 async function type(text,selection,output,expected){
  await field().fill(text)
  return send(selection,output,()=>press('sendTalk'),expected)
 }
 try{
  app=await serve({port:0,folder,dir,history:{at:'',items:[]},library,
   providers:[{name:'qwen',ready:true,maxChars:4800},{name:'codex',ready:true}],islandModel,
   model:async()=>{unexpected.push('调用普通模型');throw Error('禁止调用普通模型')}})
  assert.equal(state().jobs.length+state().memories.length+state().islandCalls,0)
  ctx=await browser.newContext({viewport:{width,height},hasTouch:touch,isMobile:touch,
   serviceWorkers:'block',acceptDownloads:false,reducedMotion:'reduce',permissions:[]})
  const reads=new Set(['state','revision','shelves','find','card','history','plan'])
  const writes=new Set(['pair','island-talk','island-keep','island-forget','island-approve','island-bring','preview','memory','settings'])
  await ctx.route('**/*',async r=>{
   const req=r.request(),url=new URL(req.url()),path=url.pathname
   const target=path.slice(5),api=path.startsWith('/api/')
   if(url.origin!==app.origin||!(req.method()==='GET'?(!api||reads.has(target)):req.method()==='POST'&&api&&writes.has(target))){
    unexpected.push(url.origin===app.origin?req.method()+' '+path:'站外请求')
    return r.abort()
   }
   if(target==='island-talk')inbound.push(req.postDataJSON())
   if(target==='island-forget')for(const id of req.postDataJSON().ids)forgotten.add(id)
   return r.continue()
  })
  page=await ctx.newPage()
  page.setDefaultTimeout(4500)
  page.on('pageerror',e=>unexpected.push(e.message.slice(0,180)))
  page.on('dialog',d=>{unexpected.push('意外确认 '+d.message());return d.dismiss()})
  page.on('response',r=>{if(r.status()>=400)unexpected.push(r.status()+' '+new URL(r.url()).pathname)})
  await page.addInitScript(()=>{
   const original=HTMLCanvasElement.prototype.getContext
   HTMLCanvasElement.prototype.getContext=function(type,...args){
    return /webgl/i.test(type)?null:original.call(this,type,...args)
   }
   Object.defineProperty(navigator,'mediaDevices',{value:undefined})
  })
  const launch=await fetch(app.origin+'/api/launch',{method:'POST',redirect:'error',
   headers:{origin:app.origin,'content-type':'application/json','x-isle-key':app.key},body:'{}'})
  assert.equal(launch.status,200)
  const {ticket}=await launch.json()
  await page.goto(app.origin+'/#join='+ticket)
  await locator('start').waitFor({state:'hidden',timeout:16000})
  await locator('flat').waitFor()
  assert.equal(page.url(),app.origin+'/')
  assert.deepEqual(await page.evaluate(()=>[innerWidth,innerHeight]),[width,height],'浏览器不是指定的 CSS 视口')
  assert.match(await locator('talk').innerText(),/说句话/)
  await measure()
  say('直接输入并查证据')
  await open()
  assert.ok(await locator('sendTalk').isDisabled())
  await measure()
  if(!touch){
   await field().fill('还在选择输入法候选字')
   await field().dispatchEvent('keydown',{key:'Enter',keyCode:229,isComposing:true,bubbles:true,cancelable:true})
   await field().press('Shift+Enter')
   assert.equal(inbound.length,0,'输入法选字或换行不应直接提问')
   assert.ok((await field().inputValue()).includes('\n'))
  }
  const question='潮汐观察',original='先在岸边标出水线，比较下一次的位置[1]。'
  const first=await type(question,'A|范德|潮汐观察',original)
  assert.ok(!first.previous)
  assert.equal(first.message,question)
  await press('talkCitations')
  await locator('resumeTalk').waitFor()
  const quote=talk().locator('.talk-piece')
  assert.ok((await quote.innerText()).includes(example.text))
  await measure()
  await press('resumeTalk')
  say('邀请 Kimi 挑错')
  const contrary='风向也可能影响水位。请同时记录风速。'
  const second=await send('D|Kimi|反例',contrary,()=>action(/Kimi.*挑|挑错.*Kimi/))
  assert.ok(second.previous&&calls.at(-1).prompt.includes(original))
  assert.ok((await talk().locator('.talk-speaker').innerText()).includes('Kimi'))
  assert.equal(state().jobs.length,0)
  assert.ok(!JSON.stringify(app.store.state).includes(original),'未收下的答复不应写入存档')
  assert.ok(!await page.evaluate(text=>Object.values(localStorage).some(x=>x.includes(text)),original),'不应把回答持久保存在浏览器')
  say('从历史回选原稿')
  await press('talkHistory')
  await locator('resumeTalk').waitFor()
  assert.equal(await talk().locator('.talk-piece').count(),2)
  await measure()
  const selected=talk().locator('.talk-piece').filter({hasText:original}).filter({hasNotText:contrary})
  await press(selected.getByRole('button',{name:/接着聊|从这里/}))
  assert.ok((await locator('talkAnswer').innerText()).includes(original))
  await press('keepTalk')
  const view=choice(/打开.*稿|查看.*稿/)
  await view.waitFor()
  assert.equal(state().jobs.length,1)
  const saved=state().jobs[0]
  assert.deepEqual([saved.status,saved.versions[0].output,saved.owner,saved.versions[0].sources[0].id],['ready',original,'fande',example.id])
  say('逐字检查第二模型的预览，返回对话时不调用客户端')
  await press('talkProvider');await locator('resumeTalk').waitFor()
  await press(talk().getByRole('button',{name:/预览交给 Codex CLI/}))
  await panel('preview')
  const userPreview=await locator('sheet').innerText()
  for(const piece of [original,example.text,example.url,'接续第 1 稿'])assert.ok(userPreview.includes(piece),piece)
  assert.ok(!userPreview.includes(contrary),'复核附件含有未选的对话')
  await sheetButton(/回到对话/)
  await field().waitFor()
  assert.equal(state().calls,0)
  assert.equal(state().jobs.length,1)
  assert.ok((await locator('talkAnswer').innerText()).includes(original))
  await press(view)
  await panel('detail')
  assert.ok((await locator('sheet').innerText()).includes(original))
  await press('close')
  assert.match(await locator('talk').innerText(),/继续聊/)
  say('从本人选定的一轮接着聊')
  await open()
  const reply=await type('把我刚才选的内容缩短','E|Claude|缩短','观察并比较水线[1]。')
  assert.equal(reply.previous,second.previous)
  assert.ok(calls.at(-1).prompt.includes(original)&&!calls.at(-1).prompt.includes(contrary))
  await press('newTopic')
  await field().waitFor()
  assert.ok(await locator('talkHistory').isHidden())
  await until(()=>forgotten.has(second.previous),'切换话题时未通知服务器忘记原对话')
  assert.equal(state().jobs[0].status,'ready')
  say('例句只填入，不自动发送')
  const start=inbound.length
  await action(/备课|例句|示例/)
  const prefill=await field().inputValue()
  assert.ok(prefill.trim())
  assert.equal(inbound.length,start)
  const lesson=await send('B|Claude|授课','开场先展示两张海岸照片。',()=>touch?press('sendTalk'):field().press('Enter'))
  assert.equal(lesson.message,prefill)
  assert.ok(!lesson.previous)
  say('切换说明与岗位面板保留草稿')
  const draft='这份草稿不发送，先看看伙伴分工。'+'海岸'.repeat(124)
  await field().fill(draft)
  await measure()
  await press('talkProvider');await locator('resumeTalk').waitFor()
  await measure()
  await press('resumeTalk')
  assert.equal(await field().inputValue(),draft)
  await press(talk().locator('.talk-speaker'))
  await panel('resident')
  await press('close');await open()
  assert.equal(await field().inputValue(),draft)
  await field().fill('')
  await press('newTopic')
  log(label,'查证、挑错、收稿、续谈和草稿已完成')
  say('003 直接问谁在等我只读手帐，不消耗推理额度')
  const beforeRead=[inbound.length,calls.length,state().islandCalls]
  await action(/等我|进度/)
  await talk().getByText(/1 份待验收/).first().waitFor()
  assert.deepEqual([inbound.length,calls.length,state().islandCalls],beforeRead)
  assert.equal(await talk().locator('.talk-work').count(),1)
  await measure()
  await press('resumeTalk')
  say('复合进度问题保留原来的单次本机选择')
  await type('手帐里有哪些事情没完成，应该优先验收哪份？','H|小邱|任务',undefined,'1 份待验收')
  assert.ok(await locator('keepTalk').isHidden())
  assert.equal(state().jobs.length,1)
  await press('newTopic')
  say('平面模式尊重只到门口的要求')
  await type('带我走到红枫书屋门口，先不进去。','I|范德|书屋',undefined,'门口')
  await action(/只看地图/)
  await panel('map')
  assert.match(await locator('sheet').innerText(),/红枫书屋/)
  await press('close');await open();await press('newTopic')
  say('问从哪里上船，确认后打开码头与邻岛')
  await type('坐船去别的岛，从哪里出发？','I|小邱|船',undefined,'南岸')
  await action(/码头与邻岛/)
  await panel('voyage')
  for(const island of ['问津岛','工匠岛','拾光岛'])assert.ok((await locator('sheet').innerText()).includes(island))
  await press('close');await open();await press('newTopic')
  say('选定常住岗位与切换话题')
  await action(/找伙伴|选伙伴/)
  await locator('resumeTalk').waitFor()
  await measure()
  const faces=talk().locator('.talk-face')
  assert.equal(await faces.count(),6)
  await press(faces.filter({hasText:'Kimi'}))
  const directed=await type('帮我写一句海风文案','C|Claude|文案','今天的海风是浅蓝色。')
  assert.equal(directed.target,'kimi-code')
  assert.ok(!directed.previous)
  assert.ok((await talk().locator('.talk-speaker').innerText()).includes('Kimi'))
  await press('newTopic')
  say('个人记忆需要本人确认')
  const firstNote='我喜欢上午写作。',note='我喜欢下午写作。'
  await type('请记住'+firstNote,'J|小邱|记住',undefined,firstNote)
  assert.equal(state().memories.length,0)
  assert.ok(await locator('keepTalk').isHidden())
  await type('请记住'+note,'J|小邱|记住',undefined,note)
  assert.equal(state().memories.length,0)
  await action(/确认.*记|记入.*记忆/)
  await until(()=>state().memories.length===1,'没有收到本人确认的记忆')
  assert.equal(state().memories[0].scope,'personal')
  assert.equal(state().memories[0].text,note)
  await close()
  await press('more');await panel('more')
  await sheetButton(/记忆花园/);await panel('memory')
  await press(locator('sheet').getByText(note,{exact:true}))
  await panel('memoryForm')
  const corrected='我喜欢下午在书屋写作。'
  await locator('sheet').locator('textarea').first().fill(corrected)
  assert.equal(state().memories[0].text,note)
  await sheetButton(/保存记忆/)
  await panel('memory')
  assert.equal(state().memories[0].text,corrected)
  assert.equal(state().memories.length,1)
  await press('close')
  await open()
  await press('newTopic')
  async function interrupt(way){
   const text='这句话还没答完，先把它保留在输入框。'+way
   const block=expect('C|Claude|文案',null)
   await field().fill(text);await press('sendTalk')
   await locator('stopTalk').waitFor()
   await until(()=>block.waiting,'合成推理没有进入等待阶段')
   await measure()
   if(way==='stop')await press('stopTalk')
   else await close()
   await until(()=>block.cancelled&&state().islandUsage.at(-1).stopped,'停止后仍在推理')
   plan=null
   if(way==='leave')await open()
   await field().waitFor()
   verify(await field().inputValue()===text,'取消回答后遗失了已送出的问题')
   assert.equal(state().jobs.length,1)
   await field().fill('')
  }
  say('停下推理并保留输入')
  await interrupt('stop')
  say('推理过程中回到岛上再返回')
  await interrupt('leave')
  say('在岛上走动仍能等回信，中途查看再离开不重复发送')
  const pending=expect('C|Claude|短句',null),before=inbound.length
  await field().fill('帮我写两句观察潮汐的提示。')
  await press('sendTalk')
  await until(()=>pending.waiting,'合成模型没有在执行')
  await press('roamTalk');await talk().waitFor({state:'hidden'})
  assert.equal(await locator('view').evaluate(v=>v.inert),false)
  assert.ok(await locator('talk').getAttribute('data-turn')==='waiting')
  await press('talk');await locator('stopTalk').waitFor()
  await press('roamTalk');await talk().waitFor({state:'hidden'})
  assert.equal(pending.cancelled,undefined)
  const back='先找参照物，再沿岸边记录水线。'
  pending.finish(back)
  await page.waitForSelector('#talk[data-turn="reply"]')
  assert.equal(inbound.length,before+1)
  assert.equal(state().jobs.length,1)
  assert.ok(!JSON.stringify(app.store.state).includes(back))
  await open()
  assert.ok((await locator('talkAnswer').innerText()).includes(back))
  assert.equal(await locator('talk').getAttribute('data-turn'),'idle')
  await press('newTopic')
  plan=null
  say('暂停接单和恢复后不发送失效的上文')
  await type('另写一句海岸推荐语','C|Claude|文案','潮汐来了，带上观察手册。')
  const unsent='暂停前编辑的草稿，只保留在这里。'
  await field().fill(unsent)
  await close()
  await press('settings');await panel('settings')
  await sheetButton(/暂停接单/)
  await locator('sheet').getByRole('button',{name:'恢复接单'}).waitFor()
  assert.ok(state().settings.paused)
  await press('close');await press('talk')
  assert.ok(await field().isHidden())
  assert.match(await talk().innerText(),/暂停/)
  await measure()
  await action(/设置/)
  await panel('settings');await sheetButton(/恢复接单/)
  await locator('sheet').getByRole('button',{name:'暂停接单'}).waitFor()
  assert.equal(state().settings.paused,false)
  await press('close');await open()
  assert.equal(await field().inputValue(),unsent,'暂停再恢复后应保留未发送的文字')
  const resumed=await type('重新开始，写一句新的。','C|Claude|写作','重新出发，看见一片新海。')
  assert.ok(!resumed.previous)
  assert.ok(!calls.at(-1).prompt.includes(corrected),'未授权的记忆进入了对话')
  assert.equal(state().jobs.length,1)
  assert.equal(state().jobs[0].status,'ready')
  assert.equal(state().calls,0)
  log(label,'记忆确认和更正、取消、暂停、恢复均已完成')
  say('改名后再立项，确认前不建项目，确认后不自动派单')
  await press('newTopic')
  await type('请建一个叫「海岸观察」的项目，由 Claude 牵头，范德协作，目标是交一份潮汐观测表','O|M5|项目',
   '海岸观察|交一份潮汐观测表|Claude|范德','海岸观察')
  await locator('confirmTalk').waitFor()
  assert.equal(state().projects.length,0)
  await type('名字改为「海岸手册」','E|Claude|改写','海岸手册|交一份潮汐观测表|Claude|范德','海岸手册')
  assert.equal(state().projects.length,0)
  await press('confirmTalk')
  await choice(/打开项目/).waitFor()
  assert.equal(state().projects.length,1)
  const [project]=state().projects
  assert.deepEqual([project.name,project.goal,project.lead,project.team,project.tasks],['海岸手册','交一份潮汐观测表','claude',['claude','fande'],[]])
  await press('confirmTalk');await panel('project')
  assert.ok((await locator('sheet').innerText()).includes(project.name)||(await locator('title').innerText()).includes(project.name))
  await press('close');await open()
  say('本人同意后登记试岗，不自动转正或调用模型')
  await press('newTopic')
  await type('招一位试岗伙伴，叫「小潮」，负责校对海岸记录。','N|小邱|校对',
   '小潮|记录校对|找出观测表中两条重复记录','记录校对')
  await locator('confirmTalk').waitFor()
  assert.equal(state().guests.length,0)
  await press('confirmTalk')
  await choice(/查看试岗/).waitFor()
  assert.equal(state().guests.length,1)
  assert.deepEqual([state().guests[0].name,state().guests[0].status],['小潮','trial'])
  await press('confirmTalk');await panel('guests')
  assert.ok((await locator('sheet').innerText()).includes('小潮'))
  assert.equal(state().jobs.length,1)
  assert.equal(state().calls,0)
  log(label,'项目确认、修改和候选登记已完成')
  say('把指定版本带回岛上，改稿后收下两份关联原稿')
  await press('close')
  await press('tasks');await panel('tasks')
  const source=locator('sheet').getByRole('button',{name:/潮汐观察/}).first()
  await press(source)
  await panel('detail')
  const count=state().islandCalls
  await sheetButton(/带回岛上聊/)
  await field().waitFor()
  assert.equal(state().islandCalls,count)
  assert.ok((await locator('talkAnswer').innerText()).includes(original))
  assert.ok(!(await locator('talkAnswer').innerText()).includes(contrary))
  await measure()
  const edit=await type('第二段像表单，请把这一稿改得口语一点。','C|Claude|写作','看，浪花来了！我们把水线画下来。')
  assert.ok(edit.previous&&calls.at(-1).prompt.includes(original))
  assert.ok(!calls.at(-1).prompt.includes(contrary))
  assert.ok(!calls.at(-1).prompt.includes(corrected))
  await press('keepTalk')
  await choice(/打开这一稿/).waitFor()
  assert.equal(state().jobs.length,2)
  assert.equal(state().jobs[1].versions[0].output,original)
  assert.equal(state().jobs[0].status,'ready')
  assert.deepEqual(state().jobs[0].parent,{id:saved.id,n:1,actors:['fande']})
  assert.equal(state().calls,0)
  log(label,'指定原稿交接成功，未重复调用或自动采纳')
 }catch(e){
  const visible=await talk().innerText({timeout:1000}).catch(()=>'')
  report(e.message.slice(0,480)+' '+visible.slice(0,250))
 }finally{
  await ctx?.close()
  app?.close()
  await rm(folder,{recursive:true,force:true})
  for(const issue of unexpected)report(issue)
 }
}
try{
 for(const size of sizes)await check(...size)
}finally{await browser.close()}
if(errors.length){
 for(const issue of [...new Set(errors)])console.error(issue)
 process.exitCode=1
}else console.log(client+' · 4 个尺寸全部通过，没有站外请求、普通模型调用或麦克风访问。')
