// No installed app or real data. WebKit by default, or CHROMIUM_PATH=/path/to/browser.
// MARKS_PREVIEW=1 writes diagnostic PNGs to a separate temporary directory.
import {build} from 'esbuild'
import {readFile,writeFile,copyFile,mkdtemp,rm} from 'node:fs/promises'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'
import {serve} from '../server.mjs'
import {createLibrary} from '../src/library/index.js'
import {roster} from '../src/runtime/roster.js'

process.umask(0o077)
const root=fileURLToPath(new URL('../',import.meta.url))
process.env.PLAYWRIGHT_BROWSERS_PATH??=join(root,'local','webkit')
const {webkit,chromium}=await import('playwright-core')
const chrome=process.env.CHROMIUM_PATH
const preview=process.env.MARKS_PREVIEW==='1'?await mkdtemp(join(tmpdir(),'island-marks-preview-')):''
if(preview)console.log('预览文件夹',preview)
const folder=await mkdtemp(join(tmpdir(),'island-marks-'))
const errors=[]

// Observe the real rendered meshes independently of the DOM label projection.
// The production main module does not expose this probe.
const monitor=`
import * as T from 'three'
import './src/interface/main.js'
import {roster} from './src/runtime/roster.js'
const before=T.Scene.prototype.onBeforeRender
let queue=[],capturing=false,latest,generation=0
T.Scene.prototype.onBeforeRender=function(renderer,scene,cam,...args){
 before.call(this,renderer,scene,cam,...args)
 const robots=scene.children.filter(o=>o.isGroup&&typeof o.userData.tick==='function')
 if(robots.length!==6)return
 const visitor=scene.children.find(o=>o.isGroup&&!o.name&&!o.userData.tick)
 const yaw=visitor?.rotation.y
 const canvas=renderer.domElement,r=canvas.getBoundingClientRect()
 const project=(m,y)=>{
   const v=m.position.clone().add(new T.Vector3(0,y,0)).project(cam)
   return [(v.x+1)*r.width/2,(1-v.y)*r.height/2]
 }
 const poses=robots.map(m=>({a:m.rotation.y,point:project(m,1.514),face:project(m,1.03)}))
 const time=performance.now()
 queueMicrotask(()=>{
   const labels=window.readNames()
   const rows=poses.map(({a,point,face},i)=>{
     const id=roster[i].id
     const n=labels.find(x=>x.id===id)
     const button=document.querySelector('[data-resident="'+id+'"]')
     if(!n||!button||button.hidden)return {id,a,point,face}
     const end=document.querySelector('circle[data-for="'+id+'"]')
     const d=button.getBoundingClientRect(),x=d.left+d.width/2,y=d.top+d.height/2
     const hit=document.elementFromPoint(x,y)?.closest('button')
     const beneath=document.elementFromPoint(face[0]+r.left,face[1]+r.top)
     return {id,a,point,face,x,y,w:d.width,h:d.height,
       line:end?[+end.getAttribute('cx'),+end.getAttribute('cy')]:null,
       obstructed:beneath?.closest('.mark')?.textContent||'',
       own:hit===button,delta:Math.hypot(n.x+r.left-x,n.y+r.top-y)}
   })
   if(!labels.length)generation++
   const pose=[cam.position.x,cam.position.z,cam.top]
   const steady=latest&&pose.every((x,i)=>Math.abs(x-latest.pose[i])<.08)&&labels.length===6?latest.steady+1:0
   latest={time,rows,generation,yaw,aw:r.width,ah:r.height,pose,steady}
   if(capturing&&queue.length<1400)queue.push(latest)
 })
}
window.probe={current:()=>latest,count:(w,h)=>queue.filter(f=>f.aw===w&&f.ah===h).length,start(){queue=[];capturing=true},finish(){capturing=false;return queue}}
`
async function compile(){
 const out=await build({stdin:{contents:monitor,resolveDir:root},bundle:true,platform:'browser',format:'esm',
   minify:true,write:false,target:'es2022',plugins:[{name:'read-only-test-view',setup(api){
     api.onLoad({filter:/src\/interface\/main\.js$/},async({path})=>({
       contents:(await readFile(path,'utf8'))+'\nwindow.readNames=()=>world?.names()||[]',loader:'js'
     }))
   }}]})
 await writeFile(join(folder,'app.js'),out.outputFiles[0].contents)
 for(const file of ['app.css','index.html','favicon.svg'])await copyFile(join(root,'src/interface',file),join(folder,file))
 await copyFile(join(root,'src/interface/assets/fallback.webp'),join(folder,'fallback.webp'))
 for(const n of ['shore','waltz'])await copyFile(join(root,'src/audio/'+n+'.mp3'),join(folder,n+'.mp3'))
 for(let i=0;i<6;i++)await copyFile(join(root,'src/interface/assets/face-'+i+'.png'),join(folder,'face-'+i+'.png'))
}
function measure(frames,label){
 assert(frames.length>2,'没有取得连续渲染帧')
 const failures=new Set()
 let maxTurn=0,jump=0,travel=0,visitorTravel=0,orbit=0
 for(const [j,{rows}] of frames.entries()){
   assert(Number.isFinite(frames[j].yaw),'未测到旅人的朝向')
   if(j&&frames[j].generation===frames[j-1].generation){
     const turn=Math.abs(frames[j].yaw-frames[j-1].yaw)
     const bearing=f=>Math.atan2(f.pose[0],f.pose[1]-1.05)
     const angle=bearing(frames[j])-bearing(frames[j-1])
     orbit+=Math.abs(Math.atan2(Math.sin(angle),Math.cos(angle)))
     maxTurn=Math.max(maxTurn,turn);visitorTravel+=turn
   }
   for(const [i,m] of rows.entries()){
     const previous=frames[j-1]?.rows[i]
     if(!m.line){failures.add('名签消失 '+m.id);continue}
     if(Math.hypot(m.line[0]-m.face[0],m.line[1]-m.face[1])>Math.max(12,Math.abs(m.point[1]-m.face[1])*2.7))
       failures.add('引线没有跟住 '+m.id)
     if(m.delta>1.25||!m.own)failures.add('按钮中心不匹配 '+m.id)
     if(m.obstructed)failures.add('角色被遮挡 '+m.id+' / '+m.obstructed)
     for(const p of rows.slice(i+1)){
       if(!p.line)continue
       if(Math.abs(m.x-p.x)<(m.w+p.w)/2-.5&&Math.abs(m.y-p.y)<(m.h+p.h)/2-.5)
         failures.add('名签互相遮挡 '+m.id+' / '+p.id)
     }
     if(previous?.line&&frames[j].generation===frames[j-1].generation){
       const change=m.a-previous.a
       maxTurn=Math.max(maxTurn,Math.abs(change))
       travel+=Math.abs(change)
       const relative=Math.hypot((m.x-previous.x)-(m.point[0]-previous.point[0]),(m.y-previous.y)-(m.point[1]-previous.point[1]))
       if(relative>17&&relative>jump)console.log('大幅变化',m.id,j,[previous,m].map(p=>[p.x,p.y,...p.point].map(Math.round)))
       jump=Math.max(jump,relative)
     }
   }
 }
 console.log(label,'帧数',frames.length,'最大转角',Math.round(maxTurn*180/Math.PI)+'°','单帧相对偏移',jump.toFixed(1)+'px','异常',[...failures])
 assert.deepEqual([...failures],[])
 assert(maxTurn<=.60001,'单帧转角超过限幅')
 return {jump,travel,visitorTravel,orbit}
}
let app,browser,page
try{
 await compile()
 app=await serve({port:0,folder,dir:folder,history:{at:'',items:[]},providers:[],library:createLibrary([]),
   model:async()=>{errors.push('模型调用');throw Error('练习中禁用模型')}})
 browser=chrome?await chromium.launch({executablePath:chrome,args:['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']}):await webkit.launch()
 const ctx=await browser.newContext({viewport:{width:375,height:840},hasTouch:true,isMobile:true,deviceScaleFactor:1,serviceWorkers:'block'})
 await ctx.route('**/*',route=>{
   const req=route.request(),url=new URL(req.url())
   const allowed=req.method()==='GET'||(req.method()==='POST'&&url.pathname==='/api/settings')
   if(url.origin===app.origin&&allowed)return route.continue()
   errors.push('非练习请求');return route.abort()
 })
 page=await ctx.newPage()
 page.setDefaultTimeout(chrome?60000:22000)
 page.on('pageerror',e=>errors.push(e.message.slice(0,180)))
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,160))})
 await page.goto(app.origin+'/#'+app.key)
 try{
   await page.locator('#start').waitFor({state:'hidden'})
 }catch(e){
   const hint=await page.locator('#start').textContent({timeout:2000}).catch(()=>'页面不可读')
   console.error('名签测试未进岛',String(hint).slice(0,250).replaceAll(app.key,'[会话]'),errors.slice(0,5).map(m=>m.replaceAll(app.key,'[会话]')))
   throw e
 }
 if(await page.locator('#flat').isVisible())throw Error('浏览器未启用 3D')
 const all=()=>page.waitForFunction(()=>window.probe?.current()?.rows.filter(m=>m.line).length===6)
 const settled=()=>page.waitForFunction(()=>window.probe.current().steady>=2)
 const shot=id=>preview?page.screenshot({path:join(preview,id+'.png')}):null
 const begin=()=>page.evaluate(()=>window.probe.start())
 const finish=()=>page.evaluate(()=>window.probe.finish())
 await all()
 for(const [width,height] of [[375,840],[320,568],[390,844],[568,320],[768,1024],[1280,810]]){
   await begin()
   await page.setViewportSize({width,height})
   await page.waitForFunction(([w,h])=>window.probe.current().aw===w&&window.probe.current().ah===h,[width,height])
   await all()
   await page.waitForFunction(([w,h,n])=>window.probe.count(w,h)>=n,[width,height,chrome?5:13])
   await shot('phone-'+width)
   const frames=(await finish()).filter(f=>f.aw===width&&f.ah===height)
   const result=measure(frames,'首帧与静态 '+width)
   if(width===375)console.table(frames.at(-1).rows.map(p=>({id:p.id,x:Math.round(p.x),y:Math.round(p.y),headX:Math.round(p.face[0]),headY:Math.round(p.face[1])})))
   assert(result.jump<6)
 }
 await page.setViewportSize({width:375,height:840})
 await page.waitForFunction(()=>window.probe.current().aw===375&&window.probe.current().ah===840)
 await all()
 await begin()
 for(let cycle=0;cycle<3;cycle++){
   await page.mouse.move(28,580);await page.mouse.down()
   for(let i=1;i<=64;i++){
     await page.mouse.move(28+i*4.9,580)
     if(i%4===0)await page.waitForTimeout(60)
   }
   await page.mouse.up();await page.waitForTimeout(500)
   await shot('rotated-'+cycle)
 }
 // Also deliver a full-width flick in one event (trackpad / slow device).
 await page.mouse.move(28,580);await page.mouse.down()
 await page.mouse.move(342,580);await page.mouse.up()
 await page.waitForTimeout(1000)
 const drag=measure(await finish(),'整圈拖动与快速甩动')
 assert(drag.orbit>6,'没有实际转过一圈')
 assert(drag.jump<17,'旋转期间名签跳动')
 await page.locator('#reset').tap()
 await page.waitForFunction(()=>Math.abs(window.probe.current().pose[0])<.15&&window.probe.current().pose[1]>30.9)
 await settled()
 await begin()
 for(const member of roster){
   await settled()
   const loc=await page.evaluate(id=>window.readNames().find(p=>p.id===id),member.id)
   console.log('实点名签',member.name,Math.round(loc.x),Math.round(loc.y))
   await page.touchscreen.tap(Math.round(loc.x),Math.round(loc.y))
   await page.locator('#panel[data-page="resident"]').waitFor({state:'visible'})
   assert.equal(await page.locator('#title').innerText(),member.name+' · '+member.role)
   await page.waitForFunction(()=>window.probe.current().rows.every(m=>!m.line))
   await page.locator('#close').tap()
 }
 const visits=await finish()
 // Menu close and visitor portraits intentionally hide every name.
 assert(visits.every(f=>[0,6].includes(f.rows.filter(m=>m.line).length)),'存在单个名签间歇消失')
 const walking=visits.filter(frame=>frame.rows.every(m=>m.line))
 const walk=measure(walking,'走向六位成员')
 assert(walk.travel>.9&&walk.visitorTravel>.9,'未实际观测到旅人与居民转向')
 assert(walk.jump<17,'走动期间名签跳动')
 // A completed tap on canvas must not also activate a nearby label.
 await page.evaluate(()=>{
   window.extraLabels=[]
   document.querySelector('#labels').addEventListener('click',e=>{
     const b=e.target.closest('[data-resident]')
     if(b)window.extraLabels.push(b.dataset.resident)
   },true)
 })
 for(const member of [...roster].reverse()){
   await settled()
   const loc=await page.evaluate(id=>window.readNames().find(p=>p.id===id),member.id)
   await page.touchscreen.tap(Math.round(loc.faceX),Math.round(loc.faceY))
   await page.locator('#panel[data-page="resident"]').waitFor({state:'visible'})
   assert.equal(await page.locator('#title').innerText(),member.name+' · '+member.role)
   await page.waitForFunction(()=>window.probe.current().rows.every(m=>!m.line))
   await page.locator('#close').tap()
 }
 assert.deepEqual(await page.evaluate(()=>window.extraLabels),[],'点脸时浏览器又点到了名签')
 // A synthetic busy row only changes the temporary browser fixture. Keep
 // every badge at its longest while rotating, without creating actual jobs.
 await settled()
 await page.evaluate(()=>{
   for(const button of document.querySelectorAll('.person[data-resident]')){
     const span=button.querySelector('span')
     function fill(){
       if(span.textContent!=='已交接')span.textContent='已交接'
       button.classList.add('hasWork')
     }
     fill()
     new MutationObserver(fill).observe(span,{childList:true})
   }
 })
 await page.waitForFunction(()=>window.probe.current().rows.every(m=>m.h>35))
 await shot('all-busy')
 await begin()
 for(let i=0;i<3;i++){
   await page.mouse.move(28,580);await page.mouse.down()
   await page.mouse.move(342,580,{steps:14});await page.mouse.up()
   const after=await page.evaluate(()=>window.probe.current().time)
   await page.waitForFunction(time=>window.probe.current().time>time,after)
   await settled()
 }
 const crowded=await finish()
 assert(crowded.every(f=>f.rows.every(m=>m.h>35&&m.w<80)),'手机端状态文字挤宽名签')
 const busy=measure(crowded,'六个三字状态同时显示')
 assert(busy.orbit>6,'工作中没有实际转过一圈')
 assert(busy.jump<17,'满载时名签跳动')
 assert.equal(app.store.state.jobs.length,0)
 assert.deepEqual(app.store.state.settings.visited,roster.map(r=>r.id))
 assert.deepEqual(errors,[])
 console.log('六枚名签与六个角色实点通过，手帐与书架均为临时空数据')
}finally{
 try{await browser?.close()}finally{app?.close();await rm(folder,{force:true,recursive:true})}
}
