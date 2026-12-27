// CHROMIUM_PATH=/path/to/chromium node tests/voyage.mjs
// Set VOYAGE_PREVIEW=1 to retain screenshots in local/voyage-*.png.
import {build} from 'esbuild'
import {chromium} from 'playwright-core'
import {fileURLToPath} from 'node:url'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'

const root=fileURLToPath(new URL('../',import.meta.url)),preview=process.env.VOYAGE_PREVIEW==='1'
if(preview)await mkdir(root+'local',{recursive:true})
const source=`
import * as T from 'three'
import {createVoyage} from './src/voyage/voyage.js'
const canvas=document.querySelector('canvas')
const renderer=new T.WebGLRenderer({canvas,antialias:true,preserveDrawingBuffer:true})
const render=renderer.render.bind(renderer)
const actions=[]
let hero,cam,silent=false
renderer.render=(scene,camera)=>{
  cam=camera
  hero=scene.getObjectByName('风铃岛来客')
  if(!silent)render(scene,camera)
}
const v=createVoyage({renderer,canvas,onAction:id=>actions.push(id)})
canvas.addEventListener('click',event=>v.pick(event.offsetX,event.offsetY))
let t=0
function tick(dt=1/60){
  t+=dt;v.tick(t,dt)
}
function draw(){
  silent=false;tick()
  document.querySelectorAll('.pin').forEach(node=>node.remove())
  const points=v.spots()
  for(const {id,title,x,y} of points){
    if(!Number.isFinite(x+y))throw Error('Missing coordinate for '+id)
    const mark=document.createElement('span')
    mark.className='pin';mark.textContent=title
    mark.style.left=x+'px';mark.style.top=y+'px'
    document.body.append(mark)
  }
  return {points,hero:hero.position.toArray(),calls:renderer.info.render.calls,triangles:renderer.info.render.triangles}
}
function resize(){renderer.setSize(innerWidth,innerHeight,false);v.resize()}
function enter(key,options){
  t=0
  resize();if(!v.enter(key,options))throw Error('Failed to enter '+key)
  return draw()
}
function land(){
  silent=true
  for(let i=0;i<155;i++)tick()
  return draw()
}
function verify(keys){
  const gl=renderer.getContext(),pixel=new Uint8Array(4)
  for(const x of [1,innerWidth>>1,innerWidth-2]){
    gl.readPixels(x,1,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel)
    if(pixel[0]>=pixel[2])throw Error('Water does not fill bottom edge at '+x+' '+pixel)
  }
  const points=v.spots()
  if(v.places().map(p=>p.id).join()!==keys||points.map(p=>p.id).join()!==keys)throw Error('Unexpected actions')
  const dims=Array.from(document.querySelectorAll('.pin'),p=>p.getBoundingClientRect())
  for(const [i,a] of dims.entries()){
    if(a.left<0||a.right>innerWidth||a.top<0||a.bottom>innerHeight)throw Error('Offscreen '+i)
    for(const b of dims.slice(i+1))if(a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top)throw Error('Pins overlap')
    const {x,y,id}=points[i]
    if(!v.pick(x,y)||actions.at(-1)!==id)throw Error('No activation for '+id)
    let hit=false
    for(const [dx,dy] of [[0,25],[0,37],[0,58],[0,93],[-29,22],[37,26],[0,117]]){
      actions.length=0
      if(v.pick(x+dx,y+dy)&&actions.at(-1)===id){hit=true;break}
    }
    if(!hit)throw Error('No building ray hit for '+id)
  }
  if(v.pick(-1,0)||v.pick(NaN,0)||v.pick(0,0))throw Error('Offsite click')
}
function useTravel(){
  silent=true
  const old=hero.position.clone()
  for(let i=0;i<49;i++){v.steer(1,0,1/60);tick()}
  if(hero.position.z>=old.z-2.9)throw Error('Steering did not advance')
  const target=new T.Vector3(0,.018,1.31).project(cam)
  actions.length=0
  if(!v.pick((1+target.x)*innerWidth/2,(1-target.y)*innerHeight/2)||actions.length)throw Error('Cannot walk to the plaza')
  for(let i=0;i<10;i++)tick()
  const underway=hero.position.clone()
  if(!v.update({decor:'ocean',plants:26,artifacts:3}))throw Error('Could not refresh island')
  tick(0)
  if(Math.hypot(hero.position.x-underway.x,hero.position.z-underway.z)>.001)throw Error('Lost position on refresh')
  for(let i=0;i<135;i++)tick()
  if(Math.hypot(hero.position.x,hero.position.z-1.31)>.36)throw Error('Did not reach plaza')
  return draw()
}
function project(point){
  const projected=point.clone().project(cam)
  return {x:Math.round((1+projected.x)*innerWidth/2),y:Math.round((1-projected.y)*innerHeight/2)}
}
function landmarks(){
  actions.length=0
  return v.places().map(({id,title})=>{
    const place=hero.parent.getObjectByName(title)
    const local={timeline:[0,1.973,.274],memory:[0,3.248,.331],progress:[0,1.343,1.663]}[id]
    const {x,y}=project(place.localToWorld(new T.Vector3(...local)))
    if(v.spots().some(p=>Math.hypot(p.x-x,p.y-y)<20))throw Error('Expected mesh outside pin for '+id)
    return {id,x,y}
  })
}
function collisions(){
  silent=true
  const square=project(new T.Vector3(0,0,1.31))
  for(const {id,title} of v.places()){
    const center=hero.parent.getObjectByName(title).position
    const radius={timeline:1.946,memory:1.854,progress:2.196}[id]
    let closest=Infinity
    for(let j=0;j<72;j++){
      v.steer(hero.position.z-center.z,center.x-hero.position.x)
      tick()
      closest=Math.min(closest,Math.hypot(center.x-hero.position.x,center.z-hero.position.z))
    }
    if(closest<radius-.001||closest>radius+.1)throw Error('Unexpected collision at '+id+' '+closest)
    actions.length=0
    if(!v.pick(square.x,square.y)||actions.length!==0)throw Error('Cannot return from '+id)
    for(let j=0;j<90;j++)tick()
    if(Math.hypot(hero.position.x,hero.position.z-1.31)>.23)throw Error('Path back blocked from '+id)
  }
  return draw()
}
function pageTurn(){
  silent=true
  tick(16-t%16+6.863)
  draw()
  const leaf=hero.parent.getObjectByName('翻动的旅行页')
  if(!leaf?.visible)throw Error('No page turn')
  const pos=leaf.children[0].geometry.attributes.position
  let height=0
  for(let j=0;j<pos.count;j++)height=Math.max(height,pos.getZ(j))
  if(height<.5)throw Error('Page did not lift from the spine')
}
window.check={enter,land,draw,verify,resize,useTravel,
  landmarks,collisions,pageTurn,received:()=>[...actions],
  later:()=>{silent=true;tick(8.157);return draw()},
  half:()=>{silent=true;tick(.73);return draw()},
  change:()=>{
    const from=hero.position.clone()
    if(!v.update({night:true}))throw Error('Missing update')
    tick(0)
    if(hero.position.distanceTo(from)>.001||v.spots().length)throw Error('Boarding restarted on refresh')
    v.update({night:false})
  },
  stop:()=>{v.update({motion:false});return draw()},
  transit:()=>v.spots().length===0&&!v.pick(180,180)&&v.places().length===3,
  leave:()=>{v.leave();v.dispose();return {...renderer.info.memory,actions:v.spots().length}},
  invalid:()=>v.enter('forgotten')||v.update({night:false})
}
`
const js=(await build({stdin:{contents:source,resolveDir:root},bundle:true,minify:true,write:false})).outputFiles[0].text
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||process.env.CHROME_BIN||undefined,
  headless:true,args:['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']})
try{
  const page=await browser.newPage({viewport:{width:1280,height:810},hasTouch:true})
  const errors=[]
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,220))})
  page.on('pageerror',e=>errors.push(e.message))
  await page.setContent('<style>body{margin:0}canvas{width:100%;height:100%;position:fixed}.pin{position:fixed;border-radius:24px;background:#fff9e8;color:#314d46;font:600 14px/1.4 system-ui;padding:6px 13px;transform:translate(-50%,-100%);box-shadow:0 2px 5px #4324}.pin::after{content:"";position:absolute;left:45%;bottom:-5px;border-inline:5px solid transparent;border-top:6px solid #fff9e8}@media(max-width:640px){.pin{font-size:12px;padding:4px 9px}}</style><canvas></canvas>')
  await page.addScriptTag({content:js})
  const run=(name,...args)=>page.evaluate(([name,args])=>window.check[name](...args),[name,args])
  const shot=name=>preview?page.screenshot({path:root+'local/voyage-'+name+'.png'}):null
  async function clickModels(){
    const targets=await run('landmarks')
    for(const {x,y} of targets){
      if(page.viewportSize().width<=390)await page.touchscreen.tap(x,y)
      else await page.mouse.click(x,y)
    }
    assert.deepEqual(await run('received'),targets.map(p=>p.id))
  }
  const samples={reading:'library,meet,diary',makers:'skills,compose,exhibits',memories:'timeline,memory,progress'}
  assert.equal(await run('invalid'),false)
  let base
  for(const [key,ids] of Object.entries(samples)){
    await page.setViewportSize({width:1280,height:810})
    await run('enter',key,{night:false,decor:'mint',plants:5,artifacts:2,motion:true})
    assert(await run('transit'))
    await run('half');await shot(key+'-sail')
    await run('change')
    const active=await run('land');console.log(key,active)
    await shot(key)
    await run('verify',ids)
    if(key==='memories'){
      await clickModels()
      await run('pageTurn');await shot(key+'-turn')
      await clickModels()
    }
    await run('useTravel');await shot(key+'-square')
    if(key==='memories')await run('collisions')
    for(const [width,height] of [[390,844],[320,568],[720,380]]){
      await page.setViewportSize({width,height})
      await run('resize');await run('draw')
      await run('verify',ids)
      if(key==='memories')await clickModels()
      if(width===390)await shot(key+'-mobile')
    }
    await page.setViewportSize({width:1280,height:810})
    await run('enter',key,{night:true,decor:'sunset',artifacts:0,plants:0,motion:true})
    const stopped=await run('stop')
    assert.equal(stopped.points.length,3)
    await run('enter',key,{night:true,decor:'sunset',artifacts:0,plants:0,motion:false})
    await run('verify',ids);await shot(key+'-night')
    if(key==='memories'){
      await clickModels()
      const before=await page.screenshot()
      await run('later')
      assert(before.equals(await page.screenshot()),'Reduced motion should keep the whole frame still')
      await page.setViewportSize({width:390,height:844})
      await run('resize');await run('draw');await run('verify',ids)
      await clickModels();await shot(key+'-mobile-night')
    }
    await run('useTravel')
    const memory=await run('leave')
    assert.equal(memory.actions,0)
    if(!base)base=memory
    else assert.deepEqual(memory,base)
  }
  assert.deepEqual(errors,[])
  console.log('Voyage tests passed. Released renderer baseline',base)
}finally{await browser.close()}
