// Exercise the existing bundle, including its real WebGL camera, in an empty island.
// BROWSER=webkit node tests/talk-world.mjs, then BROWSER=chromium node tests/talk-world.mjs.
// Set TALK_PREVIEW=1 to retain screenshots in a new temporary folder.
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {existsSync,globSync} from 'node:fs'
import {mkdtemp,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {setTimeout as delay} from 'node:timers/promises'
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
const previews=process.env.TALK_PREVIEW?await mkdtemp(join(tmpdir(),'talk-world-shots-')):null
if(previews)console.log('预览文件夹',previews)

// Observe the character contact shadows in the shipped renderer. They are
// 22-segment circles, drawn once per visible resident and traveller. Preserve
// all calls and their arguments. No application globals or scene edits.
function watchScene(){
 Object.defineProperty(navigator,'mediaDevices',{value:undefined})
 const gl=WebGL2RenderingContext.prototype,uniform=new WeakMap(),matrices=new WeakMap()
 const {getUniformLocation,uniformMatrix4fv,drawElements,clear,useProgram}=gl
 // Three shares one scratch buffer and skips unchanged uniforms. Retain
 // each program's last pair, particularly for a still, solitary shadow.
 const view=new Float32Array(16)
 let frame=0,samples=[],current
 gl.useProgram=function(program){
  if(program&&!matrices.has(program))matrices.set(program,{})
  current=matrices.get(program)
  return useProgram.apply(this,arguments)
 }
 gl.getUniformLocation=function(program,name){
  const key=getUniformLocation.call(this,program,name)
  if(key&&['modelViewMatrix','projectionMatrix','viewMatrix'].includes(name))uniform.set(key,name)
  return key
 }
 gl.uniformMatrix4fv=function(key,transpose,value){
  switch(uniform.get(key)){
   case 'modelViewMatrix':(current.modelView??=new Float32Array(16)).set(value);break
   case 'projectionMatrix':(current.projection??=new Float32Array(16)).set(value);break
   case 'viewMatrix':view.set(value);break
  }
  return uniformMatrix4fv.apply(this,arguments)
 }
 gl.clear=function(mask){
  if(this.canvas.id==='scene'&&mask&this.COLOR_BUFFER_BIT){samples=[];frame++}
  return clear.apply(this,arguments)
 }
 gl.drawElements=function(mode,count){
  if(this.canvas.id==='scene'&&count===66&&mode===this.TRIANGLES&&current?.modelView&&current.projection)
   samples.push([Array.from(current.modelView),Array.from(view),Array.from(current.projection)])
  return drawElements.apply(this,arguments)
 }
 window.readStage=()=>{
  const active=el=>el&&el.getClientRects().length&&getComputedStyle(el).visibility!=='hidden'
  const all=selector=>[...document.querySelectorAll(selector)].filter(active)
  const rect=el=>{const {x,y,width:w,height:h}=el.getBoundingClientRect();return {x,y,w,h}}
  const scene=document.getElementById('scene'),letter=all('.talk-letter')[0],problems=[]
  const buttons=all('.talk-tray button,.talk-letter button,#talkInput')
  for(const el of all('#dock,#talk,#conversation,.talk-letter,.talk-tray,.talk-heading,.talk-body,.talk-choices,.talk-form,#talkInput,#stopTalk,#sendTalk')){
   const {x,y,w,h}=rect(el)
   if(x< -1||x+w>innerWidth+1||y< -1||y+h>innerHeight+1)problems.push((el.id||el.className)+' 越界')
   if(el.scrollWidth>el.clientWidth+2)problems.push((el.id||el.className)+' 横向溢出')
  }
  for(const el of all('#endTalk,#sendTalk,#talkInput,#stopTalk,#roamTalk,#talk,#newTopic,#talkHistory,#talkProvider')){
   const {x,y,w,h}=rect(el)
   if(!el.contains(document.elementFromPoint(x+w/2,y+h/2)))problems.push(el.id+' 点击受阻')
  }
  const marks=all('[data-resident]').map(n=>n.dataset.resident)
  const pins=all('#labels circle[data-for]').map(n=>[n.dataset.for,+n.getAttribute('cx'),+n.getAttribute('cy')])
  return {frame,samples,marks,pins,problems,canvas:rect(scene),inert:document.getElementById('view').inert,
   tray:buttons.filter(n=>n.closest('.talk-tray')).map(rect),letter:letter&&rect(letter),
   toast:all('#toast')[0]?.textContent,stage:letter&&document.getElementById('conversation').dataset.stage,
   actor:document.querySelector('.talk-speaker b')?.textContent}
 }
}
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const matrix=v=>new Matrix4().fromArray(v)
function project(s){
 const {x,y,w,h}=s.canvas
 s.people=[]
 for(const [object,view,projection] of s.samples){
  const transform=matrix(view).invert().multiply(matrix(object)),m=transform.elements
  const pos=new Vector3().setFromMatrixPosition(transform)
  const scale=Math.hypot(m[0],m[1],m[2])
  if(Math.abs(m[9]-scale)>.005||Math.abs(pos.y)>.6)continue
  const lens=matrix(projection).multiply(matrix(view))
  const point=(height,forward=0)=>{
   const p=pos.clone().add(new Vector3(-m[4]*forward/scale,height,-m[6]*forward/scale)).applyMatrix4(lens)
   return {x:x+(1+p.x)*w/2,y:y+(1-p.y)*h/2}
  }
  const actor={x:pos.x,z:pos.z,face:point(.81,.36),foot:point(.012),crown:point(1.32),
   bearing:-(m[4]*view[2]+m[6]*view[10])/scale/Math.hypot(view[2],view[10])}
  if(Math.abs(scale-.85)<.005)s.people.push(actor)
  else if(Math.abs(scale-1)<.005)s.hero=actor
  s.lens=lens.elements
 }
 return s
}
function person(s,id){
 const pin=s.pins.find(p=>p[0]===id)
 assert.ok(pin,'缺少名签引线 '+id)
 const delta=a=>Math.hypot(a.face.x-pin[1],a.face.y-pin[2])
 const selected=[...s.people].sort((a,b)=>delta(a)-delta(b))[0]
 assert.ok(selected&&delta(selected)<40,'未找到该名签下的实际人物 '+id)
 return selected
}
function sameView(a,b){
 // Compare actual positions on the floor in CSS pixels, including the far
 // corners. The map is still easing into its initial position on page load.
 for(const x of [-8,0,8])for(const z of [-7,1,9]){
  const sample=s=>new Vector3(x,0,z).applyMatrix4(matrix(s.lens))
  const p=sample(a),q=sample(b)
  const delta=Math.hypot((p.x-q.x)*a.canvas.w/2,(p.y-q.y)*a.canvas.h/2)
  assert.ok(delta<.5,'回程视角偏差 '+delta.toFixed(3)+'px')
 }
}
const contextCard={id:'demo-tides',kind:'书章',title:'潮汐观察',source:'合成练习资料',summary:'比较两次海潮记录。',text:'用粉笔在岸边画出水线，等下一轮潮汐再观察。',url:'https://qiuyiwu.com/fixture-not-fetched/tides'}
const browser=await (client==='webkit'?webkit.launch({executablePath:process.env.WEBKIT_PATH}):
 chromium.launch({executablePath:chrome,args:['--disable-background-networking','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']}))
const failures=[]
async function run(width,height){
 const folder=await mkdtemp(join(tmpdir(),'talk-world-')),touch=width<800
 const inbound=[],calls=[],errors=[],label=client+' '+width+'×'+height
 let step='进岛',app,ctx,page,plan
 const el=id=>page.locator('#'+id)
 const tap=loc=>touch?loc.tap():loc.click()
 const press=id=>tap(el(id))
 const pic=async name=>previews?page.screenshot({path:join(previews,width+'-'+name+'.png')}):null
 const read=async()=>project(await page.evaluate(()=>window.readStage()))
 const check=(s)=>{
  assert.deepEqual(s.problems,[])
  assert.equal(s.inert,!!s.letter)
  if(s.letter){
   assert.doesNotMatch(s.toast||'',/印记|正在去找|点「有回信」/,'岛上提示挡住对话')
   assert.equal(s.marks.length,0)
   assert.equal(s.pins.length,0)
   const a=s.people[0]
   assert.ok(a.bearing>.94,'伙伴没有面向镜头')
   for(const p of [a.face,a.foot,a.crown]){
    assert.ok(p.x>0&&p.x<s.canvas.w&&p.y>0&&p.y<s.letter.y,'伙伴被气泡遮住 '+JSON.stringify(p))
    assert.ok(!s.tray.some(b=>p.x>b.x&&p.x<b.x+b.w&&p.y>b.y&&p.y<b.y+b.h),'顶部按钮遮挡伙伴')
   }
   assert.ok(a.foot.y-a.crown.y>Math.min(s.canvas.w,s.letter.y)*.28,'对话人物过小')
  }
 }
 async function settle(stage,actor){
  const end=Date.now()+30000
  let prior,s
  while(Date.now()<end){
   s=await read()
   const correct=stage?s.stage===stage&&s.actor===actor&&s.people.length===1:
    !s.letter&&s.marks.length===6&&s.people.length===6&&s.hero
   if(correct&&prior?.lens&&s.frame>prior.frame&&s.lens.every((v,i)=>Math.abs(v-prior.lens[i])<.000002)){
    check(s)
    return s
   }
   if(!prior||prior.frame!==s.frame)prior=correct?s:null
   await delay(55)
  }
  throw Error('未观测到稳定镜头 '+JSON.stringify({stage,actor,actual:s.stage,speaker:s.actor,names:s.marks,frame:s.frame,meshes:s.samples.length,actors:s.people.length,hero:!!s.hero}))
 }
 async function mock(prompt,signal,options){
  if(!plan||plan.calls>=2){errors.push('意外本机推理');throw Error('意外调用')}
  calls.push(prompt)
  const pass=plan,first=++pass.calls===1
  if(first&&!options?.grammar)errors.push('未按预期先选择岗位')
  if(!first)await new Promise((ok,bad)=>{
   pass.release=ok
   signal.addEventListener('abort',()=>{pass.cancelled=true;bad(Error('已取消模拟回答'))},{once:true})
  })
  return {text:first?pass.route:pass.text,usage:{input:39,output:11,usd:0}}
 }
 async function begin(route,name,text,action){
  const pending=plan={route,text,calls:0}
  await action()
  await el('stopTalk').waitFor()
  await settle('working',name)
  await pic('working-'+name+'-'+inbound.length)
  assert.match(await el('endTalk').innerText(),/停下并回岛/)
  assert.ok(await el('roamTalk').isVisible())
  assert.equal(pending.calls,2)
  return pending
 }
 async function exchange(route,name,text,action){
  const pending=await begin(route,name,text,action)
  pending.release()
  await el('talkInput').waitFor()
  assert.ok((await el('talkAnswer').innerText()).includes(text))
  const result=await settle('reply',name)
  await pic('answer-'+name+'-'+inbound.length)
  plan=null
  return result
 }
 try{
  app=await serve({port:0,folder,dir,history:{at:'',items:[]},library:createLibrary([{...contextCard}]),
   providers:[{name:'qwen',ready:true,maxChars:4800},{name:'codex',ready:true}],
   islandModel:mock,model:async()=>{errors.push('普通客户端调用');throw Error('禁用普通模型')}})
  app.engine.action('settings',{values:{time:'day'}})
  ctx=await browser.newContext({viewport:{width,height},isMobile:touch,hasTouch:touch,deviceScaleFactor:1,
   permissions:[],acceptDownloads:false,serviceWorkers:'block',reducedMotion:touch?'reduce':'no-preference'})
  await ctx.route('**/*',r=>{
   const req=r.request(),url=new URL(req.url()),path=url.pathname
   const allowed=req.method()==='GET'?(!path.startsWith('/api/')||['/api/state','/api/revision'].includes(path)):
    req.method()==='POST'&&['/api/pair','/api/settings','/api/island-talk','/api/island-forget'].includes(path)
   if(url.origin!==app.origin||!allowed){errors.push('禁止的请求 '+path);return r.abort()}
   if(path==='/api/island-talk')inbound.push(req.postDataJSON())
   return r.continue()
  })
  page=await ctx.newPage()
  page.setDefaultTimeout(30000)
  page.on('pageerror',e=>errors.push(e.message.slice(0,180)))
  page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+new URL(r.url()).pathname)})
  page.on('dialog',d=>{errors.push('意外确认框');return d.dismiss()})
  await page.addInitScript(watchScene)
  const launch=await fetch(app.origin+'/api/launch',{method:'POST',redirect:'error',
   headers:{origin:app.origin,'content-type':'application/json','x-isle-key':app.key},body:'{}'})
  assert.equal(launch.status,200)
  await page.goto(app.origin+'/#join='+(await launch.json()).ticket)
  await el('start').waitFor({state:'hidden'})
  assert.ok(await el('flat').isHidden(),'意外退回平面模式')
  const map=await settle()
  assert.deepEqual([map.canvas.w,map.canvas.h],[width,height])
  await pic('map')
  const claude=person(map,'claude'),kimi=person(map,'kimi-code')
  step='实点三维角色'
  const {x,y}=claude.face
  assert.equal(await page.evaluate(([x,y])=>document.elementFromPoint(x,y)?.id,[x,y]),'scene')
  if(touch)await page.touchscreen.tap(x,y)
  else await page.mouse.click(x,y)
  await el('talkInput').waitFor()
  const hello=await settle('listen','Claude')
  await pic('hello')
  assert.ok(hello.hero&&distance(hello.hero,claude)<2.2,'拜访后未拍到身边的岛主')
  assert.ok(distance(hello.people[0],claude)<.25,'面对面时没有对准拜访的伙伴')
  assert.ok(inbound.length===0&&!calls.length)
  step='按键、拖动、滚轮不能带动岛主'
  await el('endTalk').focus()
  await page.keyboard.down('w')
  await page.mouse.move(35,70);await page.mouse.down();await page.mouse.move(140,115,{steps:4});await page.mouse.up()
  if(touch)await page.touchscreen.tap(width/2,112)
  else await page.mouse.wheel(0,-180)
  await page.waitForFunction(f=>window.readStage().frame>=f+4,hello.frame)
  await page.keyboard.up('w')
  const paused=await settle('listen','Claude')
  assert.ok(distance(paused.hero,hello.hero)<.001)
  sameView(paused,hello)
  step='伙伴回答'
  const message='请给潮汐观察活动写一小段介绍'
  const text='请站在岸边观察水线。'+('每隔一段时间记录一次水位，再比较前后的变化。'.repeat(7))
  await el('talkInput').fill(message)
  const first=await exchange('C|Claude|文案','Claude',text,()=>press('sendTalk'))
  assert.equal(inbound.length,1)
  assert.deepEqual([inbound[0].target,inbound[0].message],['claude',message])
  assert.ok(distance(first.people[0],claude)<.25)
  // On short screens all of a long reply must remain reachable, including
  // the last line and its reading controls. Do not actually invoke audio.
  assert.ok(await el('talkAnswer').evaluate(node=>{
   node.scrollTop=node.scrollHeight
   const r=node.getBoundingClientRect(),end=node.querySelector('.talk-reply').getBoundingClientRect()
   return end.bottom<=r.bottom+1&&end.bottom>r.top
  }),'长答复无法滚动到底部')
  step='交给 Kimi 挑错'
  const second=await exchange('D|Kimi|反例','Kimi','如果风速改变，水线也可能移动。请同步测量风速。',
   ()=>tap(el('conversation').getByRole('button',{name:/Kimi.*挑|挑错.*Kimi/})))
  assert.equal(inbound.length,2)
  assert.ok(inbound[1].previous&&calls.at(-1).includes('请站在岸边观察水线'))
  assert.ok(distance(second.people[0],kimi)<2.3&&distance(second.people[0],claude)>3,'对话文字换人但镜头没有换人')
  assert.ok(!second.hero,'岛主被瞬移到远处')
  if(touch){
   step='对话中横竖屏切换'
   await page.setViewportSize({width:568,height:320})
   await settle('reply','Kimi')
   await pic('landscape')
   await page.setViewportSize({width,height})
   await settle('reply','Kimi')
  }
  step='退出后回到原来位置'
  await press('endTalk')
  await el('toast').filter({hasText:/Claude.*印记/}).waitFor()
  const back=await settle()
  assert.ok(distance(back.hero,hello.hero)<.001)
  sameView(back,map)
  step='斜线、继续聊、退出键'
  await page.keyboard.press('/')
  await el('talkInput').waitFor()
  await settle('reply','Kimi')
  await press('newTopic')
  const fresh=await settle('listen','小邱')
  assert.ok(!fresh.hero||distance(fresh.hero,back.hero)<.001)
  await el('talkInput').focus()
  await page.keyboard.type('a/swd')
  assert.equal(await el('talkInput').inputValue(),'a/swd')
  await el('talkInput').fill('')
  await page.keyboard.press('Escape')
  const idle=await settle()
  assert.ok(distance(idle.hero,back.hero)<.001)
  step='实点名签重新拜访'
  await tap(page.locator('[data-resident="kimi-code"]'))
  await el('talkInput').waitFor()
  const secondVisit=await settle('listen','Kimi')
  step='允许自己继续逛，回看同一个待答问题'
  const deferred='再写一条海岸观察提醒。'
  await el('talkInput').fill(deferred)
  const pending=await begin('C|Kimi|文案','Kimi','带一支笔记录潮位。',()=>press('sendTalk'))
  const working=page.locator('#talk[data-turn="waiting"]')
  await press('roamTalk');await working.waitFor()
  const shore=await settle()
  const badge=page.locator('#labels [data-resident="kimi-code"] span')
  assert.match(await badge.textContent(),/思考|改稿/)
  assert.equal(await page.locator('#talk .talkGlyph img').count(),1)
  assert.ok(distance(shore.hero,secondVisit.hero)<.001)
  await page.keyboard.down('a')
  await page.waitForFunction(f=>window.readStage().frame>=f+4,shore.frame)
  await page.keyboard.up('a')
  const walk=await settle()
  assert.ok(distance(walk.hero,shore.hero)>.12,'等回信时无法在岛上走路')
  await pic('waiting')
  await press('talk')
  await settle('working','Kimi')
  assert.equal(inbound.length,3)
  assert.ok((await el('talkAnswer').innerText()).includes(deferred))
  await press('roamTalk');await working.waitFor()
  await settle()
  assert.ok(!pending.cancelled)
  pending.release()
  await page.locator('#talk[data-turn="reply"]').waitFor()
  assert.equal(await badge.textContent(),'回信')
  assert.ok(await el('conversation').isHidden())
  await press('talk')
  const resumed=await settle('reply','Kimi')
  assert.equal(await badge.textContent(),'')
  assert.equal(await page.locator('#talk .talkGlyph img').count(),0)
  assert.ok((await el('talkAnswer').innerText()).includes(pending.text))
  assert.equal(inbound.length,3)
  step='只换标题，沿用原来的伙伴'
  await el('talkInput').fill('给上一句换个标题。')
  const revised=await exchange('E|Kimi|改写','Kimi','带笔看潮汐',()=>press('sendTalk'))
  assert.ok(distance(revised.people[0],resumed.people[0])<.001)
  assert.ok(inbound[3].previous&&calls.at(-1).includes(pending.text))
  step='明确停下后回岛'
  const unfinished='请 Claude 接着上一句，改成一个标题。'
  await el('talkInput').fill(unfinished)
  const cancelled=await begin('E|Claude|改写','Claude','不应该出现这一条。',()=>press('sendTalk'))
  await press('endTalk')
  await settle()
  const until=Date.now()+5000
  while(!cancelled.cancelled&&Date.now()<until)await delay(40)
  assert.ok(cancelled.cancelled&&app.engine.getState().islandUsage.at(-1).stopped,'停下后仍在生成')
  assert.equal(await el('talk').getAttribute('data-turn'),'idle')
  await press('talk')
  await settle('reply','Kimi')
  assert.equal(await el('talkInput').inputValue(),unfinished)
  assert.ok((await el('talkAnswer').innerText()).includes('带笔看潮汐'))
  assert.ok(!(await el('talkAnswer').innerText()).includes(cancelled.text))
  await press('endTalk');await settle()
  assert.deepEqual([...app.engine.getState().settings.visited],['claude','kimi-code'])
  assert.equal(app.engine.getState().islandCalls,5)
  assert.equal(app.engine.getState().calls,0)
  assert.equal(app.engine.getState().jobs.length,0)
  assert.equal(calls.length,10)
  assert.equal(inbound.length,5)
  assert.deepEqual(errors,[])
  console.log(label,'通过，实点角色与名签、同框交接、长答复、暂停移动、快捷键、漫游等回信、停下并回岛')
 }catch(e){
  await pic('failure').catch(()=>{})
  const excerpt=await el('conversation').innerText({timeout:400}).catch(()=>'')
  const message=label+' '+step+' '+e.message.slice(0,400)+' '+excerpt.slice(0,110)+' '+errors.join(' ')
  console.error(message)
  failures.push(message)
 }finally{
  plan?.release?.()
  await ctx?.close();app?.close();await rm(folder,{recursive:true,force:true})
 }
}
try{
 for(const [w,h] of [[1100,720],[320,568]])await run(w,h)
}finally{await browser.close()}
if(failures.length)process.exitCode=1
