// Isolated projection and hit testing. Use crew-ui for the full app and real-time controls.
import {build} from 'esbuild'
import {readFile} from 'node:fs/promises'
import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
process.env.PLAYWRIGHT_BROWSERS_PATH??=process.cwd()+'/local/webkit'
const source=(await build({entryPoints:['tests/fixtures/plaza-scene.js'],bundle:true,write:false,minify:true})).outputFiles[0].text
const [pageRoot,css]=await Promise.all(['index.html','app.css'].map(f=>readFile('src/interface/'+f,'utf8')))
const html=pageRoot.replace(/<link[^>]*>/g,'').replace(/ src="[^"]*"/g,'').replace(/<script.*<\/script>/g,'').replace('</head>','<style>'+css+'</style></head>')
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,args:['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader','--disable-background-networking']})
const page=await browser.newPage({viewport:{width:1280,height:810},hasTouch:true,offline:true})
const errors=[]
await page.route('**/*',route=>{errors.push(route.request().url());return route.abort()})
page.on('pageerror',e=>errors.push(e.message))
page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,140))})
try{
 await page.setContent(html)
 await page.addScriptTag({content:source})
 const call=(m,...args)=>page.evaluate(([m,args])=>window.p[m](...args),[m,args])
 const seen=await call('inspect')
 assert.equal(seen.names,6)
 await call('night')
 const startMem=(await call('day')).memory
 const all=['0','1','2','3','4','5']
 const mixed=[0,'0','2',3,4,'5']
 const check=(v,n,label)=>{
  assert.equal(v.guest.length,n,label)
  assert.equal(v.residentCount,6)
  assert.equal(v.guestNodes,n)
  assert.equal(v.buttons,n)
  assert.equal(v.lines,n)
  assert.equal(v.tethers,24+3*n)
  assert.deepEqual(v.bad,[])
 }
 async function clicks(obs){
  const tap=page.viewportSize().width<=390?(x,y)=>page.touchscreen.tap(x,y):(x,y)=>page.mouse.click(x,y)
  await call('events')
  for(const g of obs.guest){
   await tap(g.x,g.y)
   await tap(g.faceX,g.faceY)
  }
  const clicks=(await call('events')).filter(([type])=>type==='action'||type==='resident')
  assert.deepEqual(clicks,obs.guest.flatMap(g=>Array(2).fill(['action','plaza-guest-'+g.id])))
 }
 const six=await call('gather',all)
 check(six,6,'desktop')
 await clicks(six)
 for(const [width,height] of [[320,568],[390,844],[568,320],[768,1024],[1280,810]]){
  await page.setViewportSize({width,height})
  const obs=await call('draw',15)
  check(obs,6,'guests-'+width)
  await clicks(obs)
 }
 const mix=await call('gather',mixed)
 check(mix,3,'mixed')
 await clicks(mix)
 assert.equal((await call('panel','guest-demo-5')).names,0)
 check(await call('panel',null),3,'portrait-back')
 const first=await call('mode','first')
 assert.equal(first.guestNodes,3)
 check(await call('mode','follow'),3,'follow')
 await page.setViewportSize({width:320,height:568})
 const narrowMix=await call('draw',15)
 check(narrowMix,3,'mixed-320')
 await clicks(narrowMix)
 await call('night')
 await call('gather',all)
 const refreshed=await call('refresh')
 check(refreshed,4,'retire-2-remove-0')
 await clicks(refreshed)
 await call('restored')
 const ex=await call('follow',2)
 check(ex,0,'accompany')
 assert.equal(ex.companion,2)
 const none=await call('gather',[])
 check(none,0,'clear')
 console.log('客席退场后几何体与纹理数量回到基线',startMem)
 assert.deepEqual(none.memory,startMem)
 for(let i=0;i<3;i++){await call('gather',all);const out=await call('gather',[]);assert.deepEqual(out.memory,startMem)}
 const original=await call('gather',[5,3,1])
 assert.deepEqual(original.party,[5,3,1]);check(original,0,'resident-only')
 await call('events')
 await call('visit',3)
 assert((await call('events')).some(([type,id])=>type==='resident'&&id===3))
 await call('gather',['0','2'])
 await call('room')
 assert.equal((await call('inspect')).names,0)
 check(await call('leave'),2,'council-back')
 await call('gather',[])
 // Idle labels must be stable to the same hundredth of a CSS pixel we render.
 for(const [width,height] of [[390,844],[320,568],[1280,810]]){
  await page.setViewportSize({width,height})
  for(const group of [all,mixed,['1'],[3,'2']]){
   const atRest=await call('gather',group)
   const xy=s=>s.guest.map(o=>[o.id,o.x.toFixed(2),o.y.toFixed(2)])
   const frames=await call('steps',100)
   for(const view of frames){
    assert.deepEqual(view.bad,[])
    assert.deepEqual(xy(view),xy(frames[0]),width+' px 的静止名签发生位移')
    assert.equal(view.guest.length,atRest.guest.length)
   }
  }
 }
 console.log('静止检查 · 3 种宽度 × 4 种组队 × 100 帧')
 // Reset the camera and teams for a sequence of actual drag gestures.
 await call('gather',[])
 for(const [width,height] of [[320,568],[568,320],[390,844],[1280,810],[480,320],[667,375]]){
  await page.setViewportSize({width,height})
  let prior=await call('gather',all),worst=0,travel=0
  assert.equal(await page.evaluate(()=>{
   const title=document.getElementById('identity').getBoundingClientRect()
   const map=document.getElementById('seaMap'),box=map.getBoundingClientRect()
   return title.height>=39&&title.right<box.left&&map.contains(document.elementFromPoint(box.x+box.width/2,box.y+box.height/2))
  }),true,'队伍聚齐后仍能打开航海图')
  for(let run=0;run<4;run++){
   const y=await page.evaluate(()=>{
    for(let y=72;y<innerHeight-6;y+=5)if(document.elementFromPoint(15,y)?.id==='scene')return y
   })
   assert.ok(y,'没有留出可拖动区域')
   await page.mouse.move(15,y);await page.mouse.down()
   for(let i=1;i<=8;i++){
    await page.mouse.move(15+i*32,y)
    const frames=await call('steps',13)
    for(const frame of frames){
     assert.equal(frame.guest.length,6,'旋转时有名签消失')
     assert.deepEqual(frame.bad,[])
     for(const g of frame.guest){
      const prev=prior.guest.find(o=>o.id===g.id)
      worst=Math.max(worst,Math.hypot(g.x-prev.x,g.y-prev.y))
      travel+=Math.hypot(g.faceX-prev.faceX,g.faceY-prev.faceY)
     }
     prior=frame
    }
   }
   await page.mouse.up()
  }
  console.log('广场旋转',width,'最大单帧位移',worst.toFixed(1),'px')
  assert.ok(travel>1200,'未实际转动')
  assert.ok(worst<(width<800?36:60),'密集名签发生大幅换位')
 }
 await call('stop')
 assert.deepEqual(errors,[])
 console.log('Passed, no network or personal data')
}finally{
 if(errors.length)console.error(errors)
 await browser.close()
}
