// BROWSER=webkit node tests/qworld-ui.mjs   (also chromium)
// QWORLD_UI_PREVIEW=1 keeps synthetic captures in a new temporary directory.
// Only touches isolated ledgers. No outside client, actual model, or owner data.
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {registerHooks} from 'node:module'
import {existsSync,globSync} from 'node:fs'
import {mkdtemp,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {createLibrary} from '../src/library/index.js'

process.umask(0o077)
process.env.YIVERSE_QWEN_DISABLED='1'
process.env.YIVERSE_VOICE_DISABLED='1'
const root=fileURLToPath(new URL('../',import.meta.url))
const client=process.env.BROWSER||'webkit'
assert.ok(['webkit','chromium'].includes(client))
if(!process.env.PLAYWRIGHT_BROWSERS_PATH&&existsSync(join(root,'local/webkit')))
 process.env.PLAYWRIGHT_BROWSERS_PATH=join(root,'local/webkit')
const {webkit,chromium}=await import('playwright-core')
const bin=process.env.PLAYWRIGHT_BROWSERS_PATH
const shell=bin&&bin!=='0'&&globSync('chromium_headless_shell-*/**/chrome-headless-shell',{cwd:bin}).sort((a,b)=>b.localeCompare(a,'en',{numeric:true}))[0]
const chrome=process.env.CHROMIUM_PATH||(shell?resolve(bin,shell):undefined)
const links=new URL('../src/library/links.mjs',import.meta.url).href
const hook=registerHooks({load(url,context,next){
 if(url===links)return {format:'module',shortCircuit:true,source:'export const readWorkLinks=()=>()=>null'}
 return next(url,context)
}})
const {serve}=await import('../server.mjs').finally(()=>hook.deregister())
const preview=process.env.QWORLD_UI_PREVIEW?await mkdtemp(join(tmpdir(),'qworld-shots-')):null
if(preview)console.log('Qworld 界面截图',preview)
const browser=await (client==='webkit'?webkit.launch({executablePath:process.env.WEBKIT_PATH}):
 chromium.launch({executablePath:chrome,args:['--disable-background-networking','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']}))
const failures=[]
const areas={main:'主岸',north:'北岸',east:'东湾'}
const local={left:'左边',center:'中间',right:'右边'}
const hosts={fande:'范德',claude:'Claude','kimi-code':'Kimi',hermes:'小邱'}
const slot=(region,lot)=>region==='main'?lot:region+'-'+lot
const address=(region,lot)=>(region==='main'?'':areas[region])+local[lot]
const island=(name,plots)=>({id:randomUUID(),name,seed:161827,biome:'coast',plots})
const place=(slot,name,host,levels,kind='library',color='blue')=>({slot,name,kind,color,host,venueId:randomUUID(),action:'meet',...(levels>1?{levels}:{})})
function sample(){
 const full=island('青岚海上联合研习岛',[
  place('left','沿海风景写生画室','claude',3,'studio','mint'),
  place('center','潮声书屋','fande',3),
  place('right','云朵小屋','hermes',3,'cottage','honey'),
  place('north-left','心愿海湾画室','hermes',3,'studio','violet'),
  place('north-center','听雨书屋','claude',2),
  place('north-right','草木咖啡馆','fande',2,'cafe','rose'),
  place('east-left','海边写作小屋','fande',2,'cottage','honey'),
  place('east-center','望月书屋','kimi-code',1),
  place('east-right','落日与小船的纪念咖啡馆','claude',3,'cafe','coral')
 ])
 const pair=island('白鹭岛',[place('center','一叶书屋','hermes',2),place('east-center','二月书屋','fande',3)])
 return {full,pair}
}

function isolate(flat){
 Object.defineProperty(navigator,'mediaDevices',{value:undefined})
 if(flat){
  const get=HTMLCanvasElement.prototype.getContext
  HTMLCanvasElement.prototype.getContext=function(type,...args){
   return /webgl/i.test(type)?null:get.call(this,type,...args)
  }
 }else{
  const gl=WebGL2RenderingContext.prototype,{clear}=gl
  window.qFrames=0
  gl.clear=function(mask){
   if((mask&this.COLOR_BUFFER_BIT)&&this.canvas.id==='scene')window.qFrames++
   return clear.apply(this,arguments)
  }
 }
}

// Include non-interactive overlays. A toast can cover an entire control
// while elementFromPoint still reports a successful click underneath it.
function geometry(){
 const visible=n=>n.getClientRects().length&&getComputedStyle(n).visibility==='visible'
 const issues=[],w=innerWidth,h=innerHeight
 const check=(selector,fn)=>{for(const n of document.querySelectorAll(selector))if(visible(n))fn(n)}
 const name=n=>n.id||n.getAttribute('aria-label')||n.textContent
 if(document.documentElement.scrollWidth>w+1)issues.push('页面横向滚动')
 check('#sheet,#panel,#shoreTray,#shorePassage,.shoreRoute,#talkAnswer',n=>{
  if(n.scrollWidth>n.clientWidth+2)issues.push((n.id||n.className)+' 横向溢出')
 })
 if(!document.querySelector('#panel').hidden)return issues
 const boxes=[]
 check('#identity,#hud,#leave,#shoreTray,#shorePassage,#dock,#labels [data-slot],#toast',n=>{
  const a=n.getBoundingClientRect()
  if(a.left< -1||a.right>w+1||a.top< -1||a.bottom>h+1)issues.push(name(n)+' 越界')
  for(const [label,b] of boxes){
   const x=Math.min(a.right,b.right)-Math.max(a.left,b.left)
   const y=Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)
   if(x>3&&y>3)issues.push(label+' 与 '+name(n)+' 重叠 '+Math.round(x)+'×'+Math.round(y))
  }
  boxes.push([name(n),a])
 })
 check('#shorePassage button,#labels [data-slot],#shoreTray button,#leave',n=>{
  const box=n.getBoundingClientRect(),hit=document.elementFromPoint(box.left+box.width/2,box.top+box.height/2)
  if(!n.contains(hit))issues.push(name(n)+' 点中 '+(hit&&name(hit.closest('button')||hit)))
 })
 return issues
}

async function run(width,height,flat=false){
 const touch=width<800,label=client+' '+(flat?'平面':'3D')+' '+width+'×'+height
 const folder=await mkdtemp(join(tmpdir(),'yi-qworld-check-'))
 let page,app,ctx,step='启动',pending,undo=false
 const errors=[],requests=[],issues=new Set()
 const {full,pair}=sample()
 const el=id=>page.locator('#'+id)
 const at=()=>app.engine.getState().atlas
 const posts=path=>requests.filter(r=>r.path===path).map(r=>r.body)
 const panel=key=>page.locator('#panel[data-page="'+key+'"]').waitFor()
 const press=target=>{
  const node=typeof target==='string'?el(target):target
  return touch?node.tap():node.click()
 }
 const tap=(where,name)=>press(el(where).getByRole('button',{name,exact:typeof name==='string'}))
 const sheet=name=>tap('sheet',name)
 const toolbar=name=>tap(flat?'sheet':'shoreTray',name)
 const buttons=()=>page.locator(flat?'#sheet .shoreLeg':'#shorePassage .shoreLeg')
 const labels=()=>page.locator('#labels [data-slot]')
 let serial=0
 const capture=async key=>{
  if(!page||!preview)return
  const {width:w,height:h}=page.viewportSize()
  await page.screenshot({path:join(preview,(flat?'flat-':'real-')+width+'-'+(++serial)+'-'+w+'x'+h+'-'+key+'.png')})
 }
 async function inspect(key){
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
  const {width:w,height:h}=page.viewportSize()
  const problems=await page.evaluate(geometry)
  const fresh=problems.filter(s=>!issues.has(w+'x'+h+' '+s))
  if(fresh.length){
   for(const s of fresh)issues.add(w+'x'+h+' '+s)
   console.error(label,step,w+'×'+h,fresh.join('，'))
  }
  if(key||fresh.length)await capture(key||'overlap')
 }
 async function infer(prompt,signal,options){
  assert.ok(pending&&!signal.aborted&&prompt.includes(pending.message),'仅允许本次受控推理')
  const drawing=options.grammar?.includes('venue ::=')
  assert.equal(drawing,++pending.calls===2)
  assert.ok(pending.calls<=2)
  const text=drawing?'青岚岛|海岸\n中间|书屋|潮声书屋|海蓝|开圆桌|范德':'C|Claude|设计'
  return {text,usage:{input:12,output:12,usd:0}}
 }
 async function ready(){
  // Measure the first rendered frame separately from normal interactions.
  // A cold software WebGL context uses the same budget as marks-browser.
  const started=Date.now()
  const timeout=client==='chromium'?60000:22000
  await el('start').waitFor({state:'hidden',timeout})
  await el('talk').waitFor()
  assert.equal(await el('flat').isVisible(),flat,label+' 显示模式')
  assert.equal(page.url(),app.origin+'/')
  // The loading cover disappears on the first draw submission. On software
  // GL the shader compiler may still be busy. Require further actual draws
  // before the first tap, without relaxing the ordinary 12s click deadline.
  if(!flat)await page.waitForFunction(()=>window.qFrames>=4,null,{timeout})
  console.log(label,'页面加载完毕至可操作',Date.now()-started,'ms')
 }
 const expected=(record,area)=>Object.keys(local).map(k=>record.plots.find(p=>p.slot===slot(area,k))).filter(Boolean)
 async function view(record,area,trial=false,key=''){
  const options=Object.keys(areas).filter(x=>x==='main'||expected(record,x).length)
  const group=flat?'#sheet':'#shorePassage'
  const active=expected(record,area)
  await el('conversation').waitFor({state:'hidden'})
  if(flat){
   await panel('chartPage')
   await page.locator('.tidePicture .tideChart[data-region="'+area+'"]').waitFor()
   // Saving can leave both the page type and the displayed region unchanged.
   await page.waitForFunction(name=>document.getElementById('title').innerText===name,(trial?'预览 · ':'')+record.name)
   for(const plot of active)await el('sheet').getByRole('button',{name:new RegExp(plot.name)}).waitFor()
  }else{
   await page.locator('#view[data-coast="'+(trial?'try':'live')+'"][data-region="'+area+'"]').waitFor()
   await el('panel').waitFor({state:'hidden'})
   await page.waitForFunction(n=>window.qFrames>n,await page.evaluate(()=>window.qFrames))
   for(const plot of active)await el('labels').getByRole('button',{name:plot.name,exact:true}).waitFor()
   assert.equal(await labels().count(),active.length)
   for(const plot of active){
    const sign=el('labels').getByRole('button',{name:plot.name,exact:true})
    assert.equal(await sign.getAttribute('data-slot'),plot.slot.split('-').at(-1))
    assert.ok((await sign.getAttribute('title')).includes(hosts[plot.host]))
   }
  }
  const route=await buttons().evaluateAll(nodes=>nodes.map(n=>[n.dataset.region,n.getAttribute('aria-pressed'),n.getAttribute('aria-label')]))
  assert.deepEqual(route,options.length>1?options.map(r=>[r,String(area===r),areas[r]]):[])
  const maps=await page.locator(flat?'.tidePicture .tideChart':group+' .tideChart').evaluateAll(nodes=>nodes.map(n=>[n.dataset.region,
   [...n.querySelectorAll('[data-map-slot]')].map(p=>[p.dataset.mapSlot,Number(p.dataset.levels)]).sort()]))
  const shown=flat?[area]:options.length>1?options:[]
  assert.deepEqual(maps,shown.map(r=>[r,expected(record,r).map(p=>[p.slot,p.levels||1]).sort()]))
  if(flat&&options.length>1){
   await el('sheet').locator('.shoreRoute').scrollIntoViewIfNeeded()
   assert.ok(await buttons().evaluateAll(nodes=>nodes.every(n=>{
    const a=n.getBoundingClientRect()
    return a.width>=36&&a.height>=36&&n.contains(document.elementFromPoint(a.left+a.width/2,a.top+a.height/2))
   })),'地图上的切换按钮应可见、可点')
  }
  await inspect(key)
 }
 async function jump(area){
  await press(buttons().and(page.locator('[data-region="'+area+'"]')))
 }
 async function onBoard(record){
  await panel('atlas')
  await sheet('去'+record.name)
  await view(record,'main')
 }
 async function open(record,area,lot='center'){
  const plot=record.plots.find(p=>p.slot===slot(area,lot))
  if(flat)await sheet(new RegExp(plot.name))
  else await tap('labels',plot.name)
  await panel('seaside')
  assert.equal(await el('title').innerText(),plot.name)
  const heading=await page.locator('#sheet .hostGreeting').innerText()
  assert.ok(heading.includes(address(area,lot))&&heading.includes(hosts[plot.host]),heading)
  if(plot.levels)assert.ok(heading.includes(plot.levels+' 层'),heading)
  else assert.doesNotMatch(heading,/\d 层/)
  await inspect()
 }
 async function submit(message){
  const before=structuredClone(at()),count=posts('island-talk').length
  pending={message,calls:0}
  await el('talkInput').fill(message)
  await press('sendTalk')
  await page.waitForFunction(text=>{
   const dialog=document.getElementById('conversation')
   return dialog.hidden||dialog.querySelector('.talk-warning')||
    (dialog.dataset.stage==='reply'&&dialog.querySelector('.talk-quote')?.title===text)
  },message)
  assert.ok(await el('conversation').isHidden(),'没有进入草图 '+(await el('conversation').textContent()).slice(-220))
  assert.equal(pending.calls,message.startsWith('拆掉')?1:2)
  pending=null
  assert.deepEqual(at(),before,'确认前群岛不得改变')
  assert.equal(posts('island-talk').length,count+1)
  return posts('island-talk').at(-1)
 }
 async function approve(record,region){
  const n=posts('island-approve').length
  await toolbar('确认改建')
  await view(record,region,false,'approved')
  assert.equal(posts('island-approve').length,n+1)
  assert.deepEqual(Object.keys(posts('island-approve').at(-1)),['id'])
  assert.deepEqual(at().islands.find(i=>i.id===record.id),record)
 }
 try{
  app=await serve({port:0,folder,dir:join(root,'dist'),history:{at:'',items:[]},library:createLibrary([]),
   providers:[{name:'qwen',ready:true,maxChars:4800}],islandModel:infer,
   model:async()=>{errors.push('普通委托不得启动');throw Error('禁止普通委托')}})
  app.engine.action('settings',{values:{time:'day',motion:false}})
  for(const island of [full,pair])app.engine.applyBuild({island,remove:false,version:at().version})
  ctx=await browser.newContext({viewport:{width,height},isMobile:touch,hasTouch:touch,deviceScaleFactor:1,
   serviceWorkers:'block',permissions:[],acceptDownloads:false,reducedMotion:'reduce'})
  const reads=new Set(['state','revision','shelf-size'])
  const writes=new Set(['pair','island-talk','island-place','island-approve','island-forget','undo-build'])
  await ctx.route('**/*',r=>{
   const req=r.request(),u=new URL(req.url()),api=u.pathname.startsWith('/api/'),path=u.pathname.slice(5)
   const allowed=req.method()==='GET'?(!api||reads.has(path)):req.method()==='POST'&&api&&writes.has(path)
   if(u.origin!==app.origin||!allowed){errors.push('不可访问 '+u.pathname);return r.abort()}
   if(req.method()==='POST'&&path!=='pair')requests.push({path,body:req.postDataJSON()})
   return r.continue()
  })
  page=await ctx.newPage()
  page.setDefaultTimeout(12000)
  page.on('pageerror',e=>errors.push(e.message.slice(0,180)))
  page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+new URL(r.url()).pathname)})
  page.on('dialog',d=>{
   if(undo&&d.type()==='confirm'&&d.message().includes('撤销')){undo=false;return d.accept()}
   errors.push('意外弹窗 '+d.message());return d.dismiss()
  })
  await page.addInitScript(isolate,flat)
  const response=await fetch(app.origin+'/api/launch',{method:'POST',headers:{origin:app.origin,
   'content-type':'application/json','x-isle-key':app.key},body:'{}',redirect:'error'})
  assert.equal(response.status,200)
  await page.goto(app.origin+'/#join='+(await response.json()).ticket)
  await ready()
  step='满载三区'
  const baseline=structuredClone(at())
  await press('more');await sheet(/我的群岛/);await onBoard(full)
  for(const area of Object.keys(areas)){
   step='检查'+areas[area]+'的招牌'
   if(area!=='main')await jump(area)
   await view(full,area,false,'live-'+area)
   for(const lot of Object.keys(local)){
    await open(full,area,lot)
    await press(flat?'back':'close')
    await view(full,area)
   }
  }
  if(touch){
   step='转屏检查三个片区'
   for(const [w,h] of [[568,320],[640,280],[320,568]]){
    await page.setViewportSize({width:w,height:h})
    await view(full,'east',false,'turn')
    await jump('main');await view(full,'main')
    await jump('north');await view(full,'north')
    await jump('east');await view(full,'east')
   }
  }else{
   step='调整窗口，检查片区导航的两种宽度'
   for(const [w,h] of [[768,1024],[971,576],[width,height]]){
    await page.setViewportSize({width:w,height:h})
    await view(full,'east',false,'window')
   }
  }
  assert.deepEqual(at(),baseline)
  assert.equal(posts('island-talk').length,0)
  if(!flat&&!touch){
   step='从东湾的整岛图换到北岸，再到达实景'
   await open(full,'east');await sheet('看整座岛')
   await panel('chartPage')
   await sheet('北岸')
   await sheet('前往北岸')
  }else await jump('north')
  step='选中北岸中间的一间书屋'
  await view(full,'north')
  await open(full,'north');await sheet('改建这里')
  await el('talkInput').waitFor()
  assert.deepEqual(posts('island-place'),[{id:full.id,version:baseline.version,region:'north',slot:'north-center'}])
  const north=structuredClone(full)
  north.plots.find(p=>p.slot==='north-center').levels=3
  const first=await submit('把这间书屋改成三层。')
  assert.ok(first.previous&&!first.shore&&!first.region)
  await view(north,'north',true,'north')
  step='北岸草图换到东湾再改一句'
  await jump('east')
  await view(north,'east',true,'east')
  if(touch){
   await page.setViewportSize({width:568,height:320})
   await view(north,'east',true,'wide')
  }
  if(!flat&&!touch){
   await open(north,'east')
   await sheet('再改一句')
  }else await toolbar('再改一句')
  const changed=structuredClone(north)
  changed.plots.find(p=>p.slot==='east-center').levels=2
  const next=await submit('把中间的书屋改成两层。')
  assert.ok(next.previous&&next.previous!==first.previous&&!next.shore)
  assert.equal(next.region,'east')
  await view(changed,'east',true,'updated')
  if(touch)await page.setViewportSize({width,height})
  step='回到北岸确认两次改建'
  if(!flat&&!touch){
   await toolbar(/看完整草图/)
   await panel('chartPage')
   await sheet('北岸');await sheet('前往北岸')
  }else await jump('north')
  await view(changed,'north',true)
  assert.deepEqual(at(),baseline)
  await approve(changed,'north')
  assert.deepEqual(at().undo.before,full)
  step='重新打开后从东湾重访'
  await page.reload()
  await ready()
  await press('more');await sheet(/我的群岛/);await onBoard(changed)
  await jump('east');await view(changed,'east')
  await open(changed,'east')
  await press(flat?'back':'close')
  if(!flat){
   step='北岸选中房子后先退出，再去东湾说话，用现在的位置'
   await jump('north')
   await open(changed,'north')
   await sheet('改建这里')
   await el('talkInput').waitFor()
   await press('endTalk')
   await jump('east')
   await view(changed,'east')
   await press('talk')
   const here=await submit('把中间的书屋改成三层。')
   assert.equal(here.region,'east');assert.equal(here.shore,changed.id)
   const trial=structuredClone(changed)
   trial.plots.find(p=>p.slot==='east-center').levels=3
   await view(trial,'east',true)
   await press('leave')
   await view(changed,'east')
   assert.deepEqual(at().islands[0],changed)
  }
  step='收起东湾最后一处场所'
  await toolbar('我的群岛');await onBoard(pair);await jump('east')
  await view(pair,'east')
  await toolbar('改建这里')
  await el('talkInput').waitFor()
  assert.deepEqual(posts('island-place').at(-1),{id:pair.id,region:'east',version:at().version})
  const remaining=structuredClone(pair)
  remaining.plots.pop()
  await submit('拆掉中间的书屋。')
  await view(remaining,'main',true,'last')
  await approve(remaining,'main')
  step='撤销拆除后重新到达东湾'
  await toolbar('我的群岛');await panel('atlas')
  undo=true;await press('undoBuild')
  await view(pair,'east',false,'undo')
  assert.equal(undo,false)
  assert.deepEqual(at().islands,[changed,pair])
  assert.equal(at().undo,null)
  assert.equal(at().version,baseline.version+3)
  assert.equal(app.engine.getState().islandCalls,flat?3:4)
  assert.equal(app.engine.getState().calls,0)
  assert.equal(app.store.state.jobs.length,0)
  assert.deepEqual(errors,[])
  assert.deepEqual([...issues],[])
  console.log(label+' 通过，九处招牌、分区切换、跨区改稿、确认重访和撤销')
 }catch(error){
  await capture('failure').catch(()=>{})
  const body=await page?.evaluate(()=>document.body.innerText.slice(-360)).catch(()=>'')
  const reason=label+' '+step+' '+error.message.slice(0,560)+' '+(body||'')+' '+errors.join(' ')
  failures.push(reason);console.error(reason)
 }finally{
  await ctx?.close();await app?.close();await rm(folder,{recursive:true,force:true})
 }
}
try{
 await run(320,568)
 await run(1180,760)
 await run(320,568,true)
}finally{await browser.close()}
if(failures.length)process.exitCode=1
