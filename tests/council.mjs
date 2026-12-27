// CHROMIUM_PATH=/path/to/chromium COUNCIL_PREVIEW=1 node tests/council.mjs
import {build} from 'esbuild'
import {chromium} from 'playwright-core'
import {fileURLToPath} from 'node:url'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'

const root=fileURLToPath(new URL('../',import.meta.url))
const preview=process.env.COUNCIL_PREVIEW==='1'
if(preview)await mkdir(root+'local',{recursive:true})
const entry=`
import * as T from 'three'
import {createCouncil} from './src/council/council.js'
import {seatsFor} from './src/world/routines.js'
const canvas=document.querySelector('canvas')
const renderer=new T.WebGLRenderer({canvas,antialias:true,preserveDrawingBuffer:true})
const actions=[]
const render=renderer.render.bind(renderer)
let camera,scene
renderer.render=(s,c)=>{scene=s;camera=c;render(s,c)}
const council=createCouncil({renderer,canvas,onAction:id=>actions.push(id)})
canvas.addEventListener('click',e=>council.pick(e.offsetX,e.offsetY))
function resize(){
  renderer.setSize(innerWidth,innerHeight,false)
  council.resize()
}
function show(t=1.84){
  council.tick(t,.04)
  document.querySelectorAll('.tag').forEach(b=>b.remove())
  const markers=council.spots()
  for(const {id,title,x,y} of markers){
    const b=document.createElement('button')
    b.className='tag';b.textContent=title;b.style.left=x+'px';b.style.top=y+'px'
    document.body.append(b)
  }
  return {markers,seats:council.seats(),calls:renderer.info.render.calls,triangles:renderer.info.render.triangles}
}
function enter(opts){
  resize()
  if(!council.enter('council',opts)||council.enter('missing',opts))throw Error('Bad key handling')
  return show()
}
function faces(){
  const ray=new T.Raycaster()
  for(const seat of council.seats()){
    ray.setFromCamera({x:2*seat.x/innerWidth-1,y:1-2*seat.y/innerHeight},camera)
    const first=ray.intersectObject(scene,true).find(h=>h.object.isMesh&&!h.object.material.transparent)
    if(first?.object.userData.action!==seat.id)throw Error('Occluded '+seat.id+' at '+innerWidth+'x'+innerHeight)
    let object=first.object
    while(object&&object.name!==seat.name)object=object.parent
    if(!object)throw Error('Hit seat instead of face '+seat.id)
  }
}
function verify(ids){
  faces()
  const markers=council.spots(),seats=council.seats()
  if(markers.map(p=>p.id).join()!=='meet,councilRecords,team')throw Error('Wrong actions')
  if(seats.map(p=>p.index).join()!==ids.join())throw Error('Wrong seats')
  const points=[...markers,...seats]
  function hit(p){
    actions.length=0
    return council.pick(p.x,p.y)&&actions.length===1&&actions[0]===p.id
  }
  for(const p of points){
    if(!Number.isFinite(p.x+p.y)||!hit(p))throw Error('No direct hit for '+p.id)
    if(p.x<14||p.y<30||p.x>innerWidth-14||p.y>innerHeight-12)throw Error('Off canvas '+p.id)
    let physical=false
    for(const dy of [14,23,38,54,-17,-28,-43,-68,0,73,-91,105,128,146,167,192,211,241,264]){
      for(const dx of [0,13,-13,24,-24,46,-46]){
        const x=p.x+dx,y=p.y+dy
        if(points.some(q=>Math.hypot(x-q.x,y-q.y)<=12))continue
        if(hit({x,y,id:p.id})){physical=true;break}
      }
      if(physical)break
    }
    if(!physical)throw Error('Physical mesh blocked '+p.id+' at width '+innerWidth)
  }
  for(const seat of seats){
    const person=scene.getObjectByName(seat.name)
    if(!person||!person.visible||person.userData.action!==seat.id)throw Error('Missing robot '+seat.name)
  }
  if(!scene.getObjectByName('主理人'))throw Error('Missing traveller')
  const rects=[...document.querySelectorAll('.tag')].map(b=>b.getBoundingClientRect())
  for(const [i,r] of rects.entries()){
    if(r.left<0||r.right>innerWidth||r.top<0||r.bottom>innerHeight)throw Error('Offscreen '+i)
    for(const b of rects.slice(i+1))if(r.left<b.right&&r.right>b.left&&r.top<b.bottom&&r.bottom>b.top)throw Error('Overlap '+i)
    for(const {x,y,id} of seats)if(x>r.left-7&&x<r.right+7&&y>r.top-7&&y<r.bottom+7)throw Error('Face under marker '+id)
  }
  if(council.pick(-1,0)||council.pick(NaN,0)||council.pick(1,1))throw Error('False activation')
  return true
}
function imageCode(t){
  council.tick(t,.04)
  const gl=renderer.getContext(),data=new Uint8Array(innerWidth*innerHeight*4)
  gl.readPixels(0,0,innerWidth,innerHeight,gl.RGBA,gl.UNSIGNED_BYTE,data)
  let n=0
  for(let i=0;i<data.length;i+=19)n=(n*31+data[i])|0
  return n
}
function leave(){
  council.leave();council.dispose()
  if(council.spots().length||council.seats().length||council.guestLabels().length||council.pick(30,30))throw Error('Active while away')
  return {...renderer.info.memory}
}
function invite(state,options){
  return enter({...seatsFor(state),...options})
}
function checkGuests(){
  const names=council.guestLabels(),seats=council.seats()
  const labels=names.map(p=>({
    id:p.id,left:p.x-p.width/2,right:p.x+p.width/2,top:p.y-p.height/2,bottom:p.y+p.height/2
  }))
  const tags=[...document.querySelectorAll('.tag')].map(b=>b.getBoundingClientRect())
  for(const [i,a] of labels.entries()){
    if(a.left<0||a.right>innerWidth||a.top<0||a.bottom>innerHeight)throw Error('Hidden plaque '+a.id)
    for(const b of [...labels.slice(i+1),...tags])if(a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top)throw Error('Plaques overlap '+a.id+' '+innerWidth)
    for(const {id,x,y} of seats)if(x>=a.left-5&&x<=a.right+5&&y>=a.top-5&&y<=a.bottom+5)throw Error('Covered eyes '+id)
  }
  for(const seat of seats){
    const person=scene.getObjectByName(seat.name)
    if(person.userData.guestId!==seat.guestId)throw Error('Wrong guest model '+seat.id)
  }
  actions.length=0
  return [...names,...seats]
}
window.test={
  resize:(ratio=1)=>{renderer.setPixelRatio(ratio);resize();return show()},
  watch:()=>{for(const t of [0,.18,1.024,2.14,3.039,4.65,8.397,10.492]){council.tick(t,.04);faces()}},
  show,enter,verify,imageCode,leave,invite,checkGuests,received:()=>actions.slice()
}
`
const js=(await build({stdin:{contents:entry,resolveDir:root},bundle:true,write:false,minify:true})).outputFiles[0].text
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||process.env.CHROME_BIN||undefined,
  headless:true,args:['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']})
try{
  const page=await browser.newPage({viewport:{width:1280,height:810},hasTouch:true})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,200))})
  await page.setContent(`<style>
    body{margin:0}canvas{position:fixed;width:100%;height:100%}
    .tag{position:fixed;white-space:nowrap;font:600 15px/1.4 system-ui;background:#fffbea;color:#244236;padding:9px 16px;min-height:31px;border-radius:21px;border:0;box-shadow:0 3px 9px #452d282d;transform:translate(-50%,-100%)}
    .tag:after{content:"";position:absolute;top:calc(100% - 1px);left:45%;border-top:5px solid #fffbea;border-inline:5px solid transparent}
    @media(max-width:640px){.tag{font-size:13px;min-height:29px;padding:7px 11px}}
    @media(max-width:360px),(max-height:480px){.tag{font-size:11px;min-height:24px;padding:3px 8px}}
  </style><canvas></canvas>`)
  await page.addScriptTag({content:js})
  const doIt=(fn,...args)=>page.evaluate(([fn,args])=>window.test[fn](...args),[fn,args])
  const shot=id=>preview?page.screenshot({path:root+'local/council-'+id+'.png'}):null
  const guests=['江小鹤','小竹','海风材料校对员','棠梨','校对资料与设计长名称专项试验员','Moonlight'].map((name,i)=>({
    name,id:'guest-demo-'+i,status:'active'
  }))
  const guestIds=guests.map(g=>g.id)
  const state=team=>({guests,settings:{team:[]},jobs:[{id:'round-demo',team,type:'round',status:'running'}]})
  async function inspectGuests(indices,ids){
    await doIt('verify',indices)
    const targets=await doIt('checkGuests')
    assert.deepEqual(targets.slice(-indices.length).map(p=>p.id),ids)
    for(const p of targets){
      if(page.viewportSize().width<=390)await page.touchscreen.tap(p.x,p.y)
      else await page.mouse.click(p.x,p.y)
    }
    assert.deepEqual(await doIt('received'),targets.map(p=>p.id))
  }
  const mixed=[guestIds[0],'claude',guestIds[2],'fande','codex-m5',guestIds[4]]
  const memberIds=['guest-seat-'+guestIds[0],'seat-1','guest-seat-'+guestIds[2],'seat-4','seat-0','guest-seat-'+guestIds[4]]
  const borrowed=[2,1,3,4,0,5]
  const party=await doIt('invite',state(mixed),{motion:true})
  console.log('Guests and residents',party.calls,'draw calls',party.triangles,'triangles')
  await shot('guests')
  await inspectGuests(borrowed,memberIds)
  await doIt('watch')
  for(const [width,height] of [[390,844],[320,568],[568,320],[768,1024],[920,600]]){
    await page.setViewportSize({width,height})
    await doIt('resize',width===390?2:1)
    await shot('guests-'+width)
    await inspectGuests(borrowed,memberIds)
  }
  const released=await doIt('leave')
  const all=[0,1,2,3,4,5]
  await page.setViewportSize({width:1280,height:810})
  await doIt('invite',state(guestIds),{night:true,motion:false})
  await shot('visitors-night')
  await inspectGuests(all,guestIds.map(id=>'guest-seat-'+id))
  assert.equal(await doIt('imageCode',.05),await doIt('imageCode',9.57))
  await page.setViewportSize({width:320,height:568})
  await doIt('resize')
  await shot('visitors-narrow')
  await inspectGuests(all,guestIds.map(id=>'guest-seat-'+id))
  // Re-open a different round in place. The same physical seat must now
  // address the new person and the previous label must disappear as well.
  for(let n=1;n<=5;n++){
    const team=guestIds.slice(-n).reverse()
    const crowd=await doIt('invite',state(team),{motion:true})
    assert.deepEqual(crowd.seats.map(s=>s.name),team.map(id=>guests.find(g=>g.id===id).name))
    await inspectGuests(all.slice(0,n),team.map(id=>'guest-seat-'+id))
    await page.setViewportSize({width:1280,height:810})
    await doIt('resize')
    await inspectGuests(all.slice(0,n),team.map(id=>'guest-seat-'+id))
    await page.setViewportSize({width:320,height:568})
  }
  assert.deepEqual(await doIt('leave'),released)
  await page.setViewportSize({width:1280,height:810})
  const initial=await doIt('enter',{activity:'working',night:false,motion:true,participants:[]})
  console.log('Full room',initial.calls,'draw calls',initial.triangles,'triangles')
  await shot('desktop')
  await doIt('verify',all)
  assert.notEqual(await doIt('imageCode',1),await doIt('imageCode',3.13))
  await doIt('watch')
  for(const [width,height,label] of [[390,844,'mobile'],[320,568,'narrow'],[568,320,'landscape'],
      [768,1024,'tablet'],[920,600,'small-desktop'],[1200,670,'laptop']]){
    await page.setViewportSize({width,height})
    await doIt('resize',label==='mobile'?2:1)
    await shot(label)
    await doIt('verify',all)
    if(label==='mobile')await doIt('watch')
  }
  const baseline=await doIt('leave')
  assert.deepEqual(released,baseline)
  await page.setViewportSize({width:1280,height:810})
  const hashes=[]
  for(const activity of ['idle','working','waiting','accepted']){
    await doIt('enter',{activity,night:true,motion:false,decor:'ocean',participants:[5,2,0]})
    await shot('night-'+activity)
    await doIt('verify',[5,2,0])
    const still=await doIt('imageCode',.4)
    assert.equal(still,await doIt('imageCode',11.3),'Reduced motion changed')
    hashes.push(still)
  }
  assert.equal(new Set(hashes).size,4,'Activity visuals indistinguishable')
  assert.deepEqual(await doIt('leave'),baseline)
  for(const ids of [[3],[2,0],[1,4,2],[5,4,0,2],[2,3,4,1,0],all]){
    await page.setViewportSize({width:390,height:844})
    const active=await doIt('enter',{participants:[...ids,ids[0],-2,88],decor:'sunset',activity:'waiting'})
    await shot('mobile-'+ids.length)
    await doIt('verify',ids)
    assert.equal(active.seats.length,ids.length)
    await page.setViewportSize({width:1280,height:810})
    await doIt('resize')
    await doIt('verify',ids)
    assert.deepEqual(await doIt('leave'),baseline)
  }
  assert.deepEqual(errors,[])
  console.log('Council verified, 1–6 participants, physical picks, four activities, reduced motion, released',baseline)
}finally{await browser.close()}
