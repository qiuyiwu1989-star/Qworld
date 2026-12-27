// CHROMIUM_PATH=/path/to/chromium node tests/rooms.mjs
// Optionally set ROOM_PREVIEW=1 to save desktop and mobile previews in local/.
import {chromium} from 'playwright-core'
import {build} from 'esbuild'
import {fileURLToPath} from 'node:url'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'

const root=fileURLToPath(new URL('../',import.meta.url)),preview=process.env.ROOM_PREVIEW==='1'
if(preview)await mkdir(root+'local',{recursive:true})

const entry=`import * as T from 'three'
import {createRooms} from './src/rooms/rooms.js'
const canvas=document.querySelector('canvas')
const render=new T.WebGLRenderer({canvas,antialias:true,preserveDrawingBuffer:true})
render.setPixelRatio(devicePixelRatio)
let clicks=[]
const r=createRooms({renderer:render,canvas,onAction:id=>clicks.push(id)})
const fit=()=>{render.setSize(innerWidth,innerHeight,false);r.resize()}
window.run=(key,night,decor,plants=2,artifacts=3)=>{
  document.querySelectorAll('.spot').forEach(i=>i.remove())
  fit()
  const start=performance.now()
  if(!r.enter(key,{night,decor,plants,artifacts}))throw Error('Room not found '+key)
  const creation=performance.now()-start
  r.tick(4.3,.016)
  const spots=r.spots();clicks=[]
  for(const {id,title,x,y} of spots){
   const btn=document.createElement('div')
   btn.className='spot';btn.style.left=x+'px';btn.style.top=y+'px'
   btn.textContent=title;document.body.append(btn)
   if(!r.pick(x,y)||clicks.at(-1)!==id)throw Error('bad spot '+id)
  }
  if(r.pick(-1,0)||r.pick(NaN,0)||r.pick(0,0))throw Error('bad offscene click')
  const dims=[...document.querySelectorAll('.spot')].map(a=>a.getBoundingClientRect())
  for(let i=0;i<dims.length;i++){
    const a=dims[i]
    if(a.left<0||a.right>innerWidth||a.top<0||a.bottom>innerHeight)throw Error('offscreen spot '+spots[i].id)
    for(const b of dims.slice(i+1))if(a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top)throw Error('overlap spot '+spots[i].id)
  }
  const {calls,triangles}=render.info.render
  return {key,night,decor,cost:creation.toFixed(),calls,triangles,mem:render.info.memory}
}
window.probe=(key,match)=>{
  const expected=match.split(',')
  const pointKeys=r.spots().map(p=>p.id)
  if(pointKeys.join()!==match)throw Error('mismatch '+key+' '+pointKeys.join()+' / '+match)
  if(r.enter('unknown'))throw Error('Accepted unknown room')
  const now=r.spots()
  const hits=expected.map(id=>{
    const p=now.find(p=>p.id===id)
    for(const j of [24,32,43,67,89,117,136,17,-35,163,-61]){
      for(const k of [0,-15,15,-34,37,-71,78,-123,116]){
        if(Math.hypot(j,k)<20)continue
        if(now.some(a=>Math.hypot(a.x-p.x-k,a.y-p.y-j)<19))continue
        if(r.pick(p.x+k,p.y+j)&&clicks.at(-1)===id)return id
      }
    }
    throw Error('No object matched ray '+id)
  })
  return {hits,geometry:render.info.memory.geometries,textures:render.info.memory.textures}
}
window.view=()=>{
  fit()
  return r.spots().map(p=>[p.id,p.x,p.y])
}
window.kill=()=>{
  r.leave();r.dispose()
  if(r.spots().length||r.pick(30,30))throw Error('Room still active on leave')
  return render.info.memory
}
`;
const js=(await build({stdin:{contents:entry,resolveDir:root},bundle:true,write:false,minify:true})).outputFiles[0].text
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||process.env.CHROME_BIN||undefined,
  headless:true,args:['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']})
try{
  const page=await browser.newPage({viewport:{width:1280,height:810},deviceScaleFactor:1})
  const errors=[]
  page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text().slice(0,220))})
  page.on('pageerror',e=>errors.push(e.message))
 await page.setContent('<style>body{margin:0}canvas{width:100%;height:100%;position:fixed}.spot{position:fixed;border-radius:24px;background:#fff9e8;color:#314d46;font:600 14px/1.4 system-ui;padding:6px 13px;transform:translate(-50%,-100%);box-shadow:0 2px 5px #4324}.spot::after{content:"";position:absolute;left:45%;bottom:-5px;border-inline:5px solid transparent;border-top:6px solid #fff9e8}@media(max-width:640px){.spot{font-size:12px;padding:4px 9px}}</style><canvas></canvas>')
 await page.addScriptTag({content:js})
 const expected={home:'decor,diary,tasks',library:'library,compose,exhibits',studio:'meet,compose,exhibits',archive:'history,timeline,team',workshop:'skills,tasks,compose',garden:'memory,decor,diary',lookout:'timeline,meet,tasks'}
 const shot=key=>preview?page.screenshot({path:root+'local/room-'+key+'.png'}):null
 let base
 for(const [key,ids] of Object.entries(expected)){
   await page.setViewportSize({width:1280,height:810})
   const desktop=await page.evaluate(key=>run(key,false,'mint',0,0),key)
   const probeHits=()=>page.evaluate(([k,a])=>probe(k,a),[key,ids])
   assert.equal((await probeHits()).hits.join(),ids)
   await shot(key+'-empty')
   await page.setViewportSize({width:390,height:844})
   const mobile=await page.evaluate(()=>view())
   assert(mobile.every(x=>x[1]>25&&x[1]<365&&x[2]>0&&x[2]<844))
   await page.evaluate(key=>run(key,true,'ocean',1000,1000),key)
   assert.equal((await probeHits()).hits.join(),ids)
   await shot(key+'-mobile-night')
   await page.setViewportSize({width:568,height:320})
   await page.evaluate(key=>run(key,false,'sunset',2,2),key)
   assert.equal((await probeHits()).hits.join(),ids)
   const memory=await page.evaluate(()=>kill())
   if(!base)base=memory
   else assert.deepEqual(memory,base)
   console.log(key,ids,'Desktop, portrait, landscape passed.',desktop.calls,'draw calls')
 }
 assert.deepEqual(errors,[])
 console.log('Room tests passed. Released renderer baseline',base)
}finally{await browser.close()}
