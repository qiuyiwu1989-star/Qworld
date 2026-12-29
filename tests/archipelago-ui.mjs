// Existing dist only. Run BROWSER=webkit, then BROWSER=chromium, with
// node tests/archipelago-ui.mjs. ARCHIPELAGO_PREVIEW=1 keeps synthetic shots.
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {existsSync,globSync} from 'node:fs'
import {mkdtemp,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {Matrix4,Vector3} from 'three'
import {createLibrary} from '../src/library/index.js'

process.umask(0o077)
process.env.YIVERSE_QWEN_DISABLED='1'
process.env.YIVERSE_VOICE_DISABLED='1'
const root=fileURLToPath(new URL('../',import.meta.url)),dir=join(root,'dist')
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
const previews=process.env.ARCHIPELAGO_PREVIEW?await mkdtemp(join(tmpdir(),'yi-archipelago-shots-')):null
if(previews)console.log('预览文件夹',previews)
const browser=await (client==='webkit'?webkit.launch({executablePath:process.env.WEBKIT_PATH}):
 chromium.launch({executablePath:chrome,args:['--disable-background-networking','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']}))

const wish='在海边建一间蓝屋顶的书屋，叫潮声书屋，可以和范德开读书会。'
const move='把潮声书屋移到左边。',paint='把潮声书屋移到中间，屋顶换成珊瑚红。'
const chart=(place,color='海蓝')=>'潮声岛|海岸\n'+place+'|书屋|潮声书屋|'+color+'|开圆桌|范德'
const center=chart('中间'),left=chart('左边'),red=chart('中间','珊瑚红')
const failures=[]

function isolate(flat){
 Object.defineProperty(navigator,'mediaDevices',{value:undefined})
 if(flat){
  const original=HTMLCanvasElement.prototype.getContext
  HTMLCanvasElement.prototype.getContext=function(type,...args){
   return /webgl/i.test(type)?null:original.call(this,type,...args)
  }
  return
 }
 // The real canvas must render after entering a new scene, even if the DOM
 // happens to show an interactive label already.
 window.shoreFrames=0
 const gl=WebGL2RenderingContext.prototype
 const {clear,useProgram,getUniformLocation,uniformMatrix4fv,drawArrays}=gl
 const programs=new WeakMap(),keys=new WeakMap()
 let current
 gl.clear=function(mask){
  if((mask&this.COLOR_BUFFER_BIT)&&this.canvas.id==='scene')window.shoreFrames++
  return clear.apply(this,arguments)
 }
 // Only the greeter has a skeleton in this single-building scene. Observe
 // its real draw once on request. Three caches unchanged matrices, so retain
 // the last values per shader. No model edits, fixed seed or pixel search.
 gl.getUniformLocation=function(program,name){
  const key=getUniformLocation.apply(this,arguments)
  if(!programs.has(program))programs.set(program,{})
  if(key&&name==='boneTexture')programs.get(program).suit=true
  if(key&&(name==='modelViewMatrix'||name==='projectionMatrix'))keys.set(key,name)
  return key
 }
 gl.useProgram=function(program){
  current=programs.get(program)
  return useProgram.apply(this,arguments)
 }
 gl.uniformMatrix4fv=function(key,transpose,value){
  const name=keys.get(key)
  if(name&&current?.suit)(current[name]??=new Float32Array(16)).set(value)
  return uniformMatrix4fv.apply(this,arguments)
 }
 gl.drawArrays=function(){
  if(window.observeGreeter&&current?.suit&&current.modelViewMatrix&&current.projectionMatrix&&this.canvas.id==='scene'){
   window.observeGreeter=false
   window.greeterMatrices=[Array.from(current.modelViewMatrix),Array.from(current.projectionMatrix)]
  }
  return drawArrays.apply(this,arguments)
 }
}

async function run(width,height,flat=false){
 const touch=width<800,label=client+' '+width+'×'+height+(flat?' 平面':' 3D')
 const folder=await mkdtemp(join(tmpdir(),'yi-archipelago-'))
 let app,ctx,page,plan,confirmChoice,step='启动'
 const requests=[],inference=[],errors=[],questions=[]
 const state=()=>app.engine.getState()
 const atlas=()=>state().atlas
 const posts=path=>requests.filter(entry=>entry.path===path).map(entry=>entry.body)
 const el=id=>page.locator('#'+id)
 const button=(where,name)=>el(where).getByRole('button',{name,exact:typeof name==='string'})
 const panel=name=>page.locator('#panel[data-page="'+name+'"]').waitFor()
 const press=target=>{
  const node=typeof target==='string'?el(target):target
  return touch?node.tap():node.click()
 }
 const sheet=name=>press(button('sheet',name))
 const snap=name=>previews&&page?page.screenshot({path:join(previews,(flat?'flat-':'')+width+'-'+name+'.png')}):Promise.resolve()
 const entry=()=>button('labels','潮声书屋')
 const where=flat?'sheet':'shoreTray'
 const unexpected=message=>{errors.push(message);throw Error(message)}
 async function islandModel(prompt,signal,options){
  if(!plan||signal.aborted||plan.count>=2)unexpected('额外的模拟推理')
  const drawing=++plan.count===2
  if(!options?.grammar||options.grammar.includes('venue ::=')!==drawing)unexpected('意图和草图的调用顺序错误')
  if(!prompt.includes(plan.message))unexpected('模型没有收到本轮原话')
  if(drawing&&plan.base&&!prompt.includes(plan.base))unexpected('草图缺少选定的上次布局')
  inference.push(drawing?'草图':'意图')
  return {text:drawing?plan.answer:'C|Claude|设计',usage:{input:66,output:15,usd:0}}
 }
 async function arrival(){
  await el('start').waitFor({state:'hidden'})
  await el('talk').waitFor()
  assert.equal(await el('flat').isVisible(),flat,'意外切换显示模式')
  assert.deepEqual(await page.evaluate(()=>[innerWidth,innerHeight]),[width,height])
  assert.equal(page.url(),app.origin+'/')
 }
 async function inspect(){
  const issues=await page.evaluate(async()=>{
   await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))
   const issues=[],w=innerWidth,h=innerHeight
   const on=n=>n.getClientRects().length&&getComputedStyle(n).visibility==='visible'
   if(document.documentElement.scrollWidth>w+1)issues.push('页面横向滚动')
   for(const n of document.querySelectorAll('#sheet,#panel,#shoreTray,#talkAnswer')){
    if(on(n)&&n.scrollWidth>n.clientWidth+2)issues.push(n.id+' 横向溢出')
   }
   if(!document.querySelector('#panel').hidden)return issues
   // A transient confirmation can visually hide a sign even though its
   // pointer-events setting permits a click through the message.
   const toast=document.getElementById('toast')
   if(on(toast)&&document.querySelector('#view[data-coast=live]')){
    const a=toast.getBoundingClientRect()
    for(const n of document.querySelectorAll('#identity,#hud,#leave,#labels [data-slot],#shoreTray button,#dock button')){
     if(!on(n))continue
     const b=n.getBoundingClientRect()
     if(Math.min(a.right,b.right)-Math.max(a.left,b.left)>2&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>2)
      issues.push('提示遮住 '+(n.id||n.textContent))
    }
   }
   for(const n of document.querySelectorAll('#labels [data-slot],#shoreTray button,#leave')){
    if(!on(n))continue
    const b=n.getBoundingClientRect(),label=n.getAttribute('aria-label')||n.textContent
    const hit=document.elementFromPoint(b.left+b.width/2,b.top+b.height/2)
    if(!n.contains(hit))issues.push(label+' 点击被 '+(hit?.closest('button')?.textContent||hit?.id||'其他元素')+' 遮挡')
    if(b.left< -1||b.top< -1||b.right>w+1||b.bottom>h+1)issues.push(label+' 越界')
   }
   return issues
  })
  assert.deepEqual(issues,[],label+' '+step)
 }
 async function view(preview,slot){
  const position=slot==='center'?'中间':'左边'
  await el('conversation').waitFor({state:'hidden'})
  if(flat){
   await panel('chartPage')
   await button('sheet',preview?'再改一句':'改建这里').waitFor()
   await button('sheet',new RegExp(position+'.*潮声书屋')).waitFor()
   assert.equal((await el('title').innerText()).includes('预览'),preview)
   assert.ok((await el('title').innerText()).includes('潮声岛'))
  }else{
   await page.locator('#view[data-coast="'+(preview?'try':'live')+'"]').waitFor()
   await el('panel').waitFor({state:'hidden'})
   await page.waitForFunction(frame=>window.shoreFrames>frame,await page.evaluate(()=>window.shoreFrames))
   await entry().waitFor()
   assert.equal(await entry().getAttribute('data-slot'),slot)
   assert.equal(await el('leave').innerText(),preview?'退出预览':'返航')
   const box=await entry().boundingBox()
   const offset=(box.x+box.width/2)/page.viewportSize().width-.5
   assert.ok(slot==='center'?Math.abs(offset)<.052:offset<-.073,'实际名签位置与地块不符')
  }
  await button(where,preview?'再改一句':'改建这里').waitFor()
  await inspect()
 }
 async function send(message,answer,base=''){
  const before=structuredClone(atlas()),n=posts('island-talk').length
  plan={message,answer,base,count:0}
  await el('talkInput').fill(message)
  await press('sendTalk')
  await page.waitForFunction(text=>{
   const dialog=document.getElementById('conversation')
   return dialog.hidden||dialog.querySelector('.talk-warning')||
    (dialog.dataset.stage==='reply'&&dialog.querySelector('.talk-quote')?.title===text)
  },message)
  assert.ok(await el('conversation').isHidden(),'没有自动预览 '+(await el('conversation').textContent()).slice(-200))
  assert.equal(plan.count,message==='还是上一版好。'?1:2)
  plan=null
  const sent=posts('island-talk')
  assert.equal(sent.length,n+1)
  assert.equal(sent[n].message,message)
  assert.equal(!!sent[n].previous,!!base)
  assert.deepEqual(atlas(),before,'尚未确认就改写了群岛')
  assert.equal(state().islandCalls,n+1)
  await view(true,answer===left?'left':'center')
 }
 async function openPlace(slot){
  if(!flat)await press(entry())
  else await sheet(new RegExp((slot==='center'?'中间':'左边')+'.*潮声书屋'))
  await panel('seaside')
  assert.equal(await el('title').innerText(),'潮声书屋')
  assert.match(await el('sheet').innerText(),/范德/)
  await inspect()
 }
 async function meetHost(){
  const before=state().islandCalls
  await page.evaluate(()=>{window.greeterMatrices=null;window.observeGreeter=true})
  const result=await page.waitForFunction(()=>window.greeterMatrices)
  const [model,lens]=await result.jsonValue()
  const face=new Vector3(0,.9,.23).applyMatrix4(new Matrix4().fromArray(model)).applyMatrix4(new Matrix4().fromArray(lens))
  const box=await el('scene').boundingBox()
  const x=box.x+(1+face.x)*box.width/2,y=box.y+(1-face.y)*box.height/2
  assert.equal(await page.evaluate(([x,y])=>document.elementFromPoint(x,y)?.id,[x,y]),'scene','接待人被面板遮挡')
  if(touch)await page.touchscreen.tap(x,y)
  else await page.mouse.click(x,y)
  await el('talkInput').waitFor()
  await button('conversation',/范德的分工/).waitFor()
  assert.equal(await el('conversation').getAttribute('data-stage'),'listen')
  assert.equal(state().islandCalls,before,'只点接待人不能发出问题')
  await snap('greeter')
  await press('endTalk')
  await view(false,'left')
 }
 async function confirm(first){
  const n=posts('island-approve').length
  const slot=first?'left':'center'
  await press(button(where,first?'就这样建':'确认改建'))
  await view(false,slot)
  const approvals=posts('island-approve')
  assert.equal(approvals.length,n+1)
  assert.deepEqual(Object.keys(approvals.at(-1)),['id'],'确认只应提交现有草图编号')
  assert.equal(atlas().islands.length,1)
  const saved=atlas().islands[0]
  assert.equal(saved.name,'潮声岛')
  assert.equal(saved.biome,'coast')
  const venueId=saved.plots[0].venueId
  assert.match(venueId,/^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/)
  assert.deepEqual(saved.plots,[{slot,kind:'library',name:'潮声书屋',color:first?'blue':'coral',action:'meet',host:'fande',venueId}])
  return structuredClone(saved)
 }
 try{
  app=await serve({port:0,folder,dir,history:{at:'',items:[]},library:createLibrary([]),
   providers:[{name:'qwen',ready:true,maxChars:4800}],islandModel,model:async()=>unexpected('禁止调用普通模型')})
  assert.deepEqual(atlas(),{version:0,islands:[],undo:null})
  app.engine.action('settings',{values:{time:'day'}})
  ctx=await browser.newContext({viewport:{width,height},isMobile:touch,hasTouch:touch,deviceScaleFactor:1,
   serviceWorkers:'block',permissions:[],acceptDownloads:false,reducedMotion:touch?'reduce':'no-preference'})
  const reads=new Set(['state','revision','shelves','shelf-size'])
  const writes=new Set(['pair','island-talk','island-approve','island-place','island-forget','undo-build'])
  await ctx.route('**/*',r=>{
   const req=r.request(),u=new URL(req.url()),api=u.pathname.startsWith('/api/'),path=u.pathname.slice(5)
   const allowed=req.method()==='GET'?(!api||reads.has(path)):req.method()==='POST'&&api&&writes.has(path)
   if(u.origin!==app.origin||!allowed){errors.push('不允许的请求 '+u.pathname);return r.abort()}
   if(req.method()==='POST'&&path!=='pair')requests.push({path,body:req.postDataJSON()})
   return r.continue()
  })
  page=await ctx.newPage()
  page.setDefaultTimeout(15000)
  page.on('pageerror',e=>errors.push(e.message.slice(0,200)))
  page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+new URL(r.url()).pathname)})
  page.on('dialog',d=>{
   questions.push(d.message())
   if(confirmChoice===undefined||d.type()!=='confirm'||!d.message().includes('撤销')){
    errors.push('意外弹窗 '+d.message());return d.dismiss()
   }
   const ok=confirmChoice;confirmChoice=undefined
   return ok?d.accept():d.dismiss()
  })
  await page.addInitScript(isolate,flat)
  const launch=await fetch(app.origin+'/api/launch',{method:'POST',redirect:'error',
   headers:{origin:app.origin,'content-type':'application/json','x-isle-key':app.key},body:'{}'})
  assert.equal(launch.status,200)
  await page.goto(app.origin+'/#join='+(await launch.json()).ticket)
  await arrival()
  step='从说句话开始造岛'
  assert.match(await el('talk').innerText(),/说句话/)
  await press('talk')
  await send(wish,center)
  await snap('center')
  assert.equal(posts('island-approve').length,0)
  assert.ok(!JSON.stringify(app.store.state).includes('潮声书屋'),'草图不得写进存档')
  step='在预览里再改一句'
  await press(button(where,'再改一句'))
  await send(move,left,center)
  await snap('left')
  step='只用对话回到上一张草图，再从那里继续改'
  await press(button(where,'再改一句'))
  await send('还是上一版好。',center,left)
  await press(button(where,'再改一句'))
  await send(move,left,center)
  assert.equal(posts('island-approve').length,0)
  if(touch&&!flat){
   step='旋转手机继续预览'
   await page.setViewportSize({width:height,height:width})
   await view(true,'left')
   await snap('wide')
   await page.setViewportSize({width,height})
   await view(true,'left')
  }
  step='确认落成'
  const first=await confirm(true)
  await snap('live')
  step='从书屋的招牌开圆桌'
  await openPlace('left')
  await snap('reading')
  await sheet('开圆桌')
  await panel('meet')
  assert.equal(await button('sheet',/范德.*主责/).getAttribute('aria-pressed'),'true')
  assert.equal(await button('sheet','Claude').getAttribute('aria-pressed'),'true')
  assert.equal(state().jobs.length,0)
  await inspect()
  step='刷新后从我的群岛重新上船'
  await page.reload()
  await arrival()
  await press('more');await sheet(/我的群岛/);await panel('atlas')
  await snap('atlas')
  assert.deepEqual(atlas().islands,[first])
  await sheet('去潮声岛')
  if(!touch&&!flat)await page.locator('#view[data-coast=live] #labels [data-slot][hidden]').waitFor({state:'attached'})
  await view(false,'left')
  if(!flat){
   step='点门口的接待人当面说话'
   await meetHost()
  }
  step='从已落成的小岛继续改建'
  const single=touch&&!flat
  if(single)await openPlace('left')
  await press(button(single?'sheet':where,'改建这里'))
  await el('talkInput').waitFor()
  assert.match(await el('talkAnswer').innerText(),/潮声书屋/)
  assert.deepEqual(posts('island-place'),[{id:first.id,region:'main',version:atlas().version,...(single?{slot:'left'}:{})}])
  await send(paint,red,left)
  await snap('paint')
  if(touch&&!flat){
   await page.setViewportSize({width:height,height:width})
   await view(true,'center')
  }
  const changed=await confirm(false)
  await snap('renovated')
  if(touch&&!flat){
   await page.setViewportSize({width,height})
   await view(false,'center')
  }
  assert.equal(changed.id,first.id)
  assert.equal(changed.plots[0].venueId,first.plots[0].venueId)
  assert.equal(changed.seed,first.seed)
  assert.deepEqual(atlas().undo.before,first)
  step='撤销前先取消确认，再执行撤销'
  await press(button(where,'我的群岛'))
  await panel('atlas')
  const version=atlas().version
  confirmChoice=false;await press('undoBuild')
  assert.equal(posts('undo-build').length,0)
  assert.deepEqual(atlas().islands,[changed])
  confirmChoice=true;await press('undoBuild')
  await view(false,'left')
  assert.equal(questions.length,2)
  assert.deepEqual(posts('undo-build'),[{version}])
  assert.deepEqual(atlas(),{version:version+1,islands:[first],undo:null})
  await openPlace('left')
  assert.match(await el('sheet').innerText(),/海蓝书屋/)
  assert.equal(state().calls,0)
  assert.equal(state().jobs.length,0)
  assert.deepEqual(inference,['意图','草图','意图','草图','意图','意图','草图','意图','草图'])
  assert.deepEqual(errors,[])
  console.log(label+' 通过，建岛预览、移动、说话退回、落成、开圆桌、重载、继续改建和撤销')
 }catch(e){
  await snap('failure').catch(()=>{})
  const note=await page?.evaluate(()=>document.body.innerText.slice(-340)).catch(()=>'')
  const reason=label+' · '+step+' · '+e.message.slice(0,440)+' '+(note||'')+' '+errors.join(' ')
  console.error(reason);failures.push(reason)
 }finally{
  await ctx?.close()
  await app?.close()
  await rm(folder,{recursive:true,force:true})
 }
}
try{
 await run(1100,720)
 await run(320,568)
 await run(320,568,true)
}finally{await browser.close()}
if(failures.length)process.exitCode=1
