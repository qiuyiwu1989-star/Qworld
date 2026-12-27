// Standalone island and synthetic records, with no server, accounts or saved world.
// DIALOGUE_PREVIEW=1 keeps pictures in a new temporary folder for art review.
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {mkdtemp} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {chromium,webkit} from 'playwright-core'
import {placeMarks} from '../src/world/navigation.js'

// Adjacent frames can straddle the precision boundary at 512 CSS pixels.
// Restoring a full two-line badge must not make it jump 22 px sideways.
for(const bottom of [478,478+2**-44,478+2**-43]){
 const upper={ax:93,ay:bottom-3,dx:0,dy:0,width:60,height:42,around:true}
 const mark={ax:158,ay:447,dx:-26,dy:68,width:56,height:42,around:true}
 placeMarks([upper,mark],[],375,840)
 assert.equal(mark.x,132)
 assert.equal(mark.y,bottom+mark.height)
}
const root=fileURLToPath(new URL('../',import.meta.url))
process.env.PLAYWRIGHT_BROWSERS_PATH??=join(root,'local','webkit')
const preview=process.env.DIALOGUE_PREVIEW?await mkdtemp(join(tmpdir(),'island-dialogue-')):null
if(preview)console.log(preview)
const scene=`
import {createWorld} from './src/world/engine.js'
import {roster} from './src/shared/catalog.js'
import * as T from 'three'
let frame,ms=0,isle,camera,renderer,current=null,scan,silent=false
const events=[]
window.requestAnimationFrame=fn=>{frame=fn;return 1}
const s={jobs:[],guests:[],settings:{time:'day',weather:'clear',season:'summer',motion:true,decor:'mint',plants:0,team:[],stamps:[]}}
const canvas=document.querySelector('canvas'),labels=document.querySelector('#labels'),bubble=document.querySelector('#bubble')
function point(obj,y=0,z=0){
 const p=obj.localToWorld(new T.Vector3(0,y,z)).project(camera)
 return [(.5+p.x/2)*innerWidth,(.5-p.y/2)*innerHeight,p.z]
}
T.Scene.prototype.onBeforeRender=function(r,scene,c){
 if(!scene.getObjectByName('风铃岛'))return
 if(!renderer){
  renderer=r
  const render=r.render.bind(r)
  r.render=(world,cam)=>{
   if(silent)world.updateMatrixWorld(true)
   else render(world,cam)
  }
 }
 isle=scene;camera=c
 const members=isle.children.filter(o=>o.isGroup&&o.userData.tick&&!o.userData.guestId)
 const hero=isle.children.find(o=>o.isGroup&&!o.name&&!o.userData.tick)
 const prop=isle.getObjectByName('对话信笺')
 const selected=members[current],dir=c.getWorldDirection(new T.Vector3()).setY(0).normalize()
 const frame={mode:app.mode,party:app.party,hero:hero.visible,traveller:hero.position.toArray(),
  camera:[...c.position.toArray(),...c.quaternion.toArray(),...c.projectionMatrix.elements],
  count:members.filter(a=>a.visible).length,places:members.map(m=>m.position.toArray()),
  icon:prop?.visible?prop.children.find(q=>q.visible)?.name:'',mark:prop?.visible?point(prop):null}
 if(selected){
  const body=selected.children.find(o=>o.isGroup)
  const hand=body.children.filter(o=>o.isGroup).at(-1)
  frame.wave=hand.rotation.z
  frame.busy=body.rotation.x>.08
  frame.eye=point(selected,1,.44)
  frame.crown=point(selected,1.6)
  frame.foot=point(selected,.05,.2)
  frame.front=selected.getWorldDirection(new T.Vector3()).dot(dir.negate())
  if(hero.visible){frame.hat=point(hero,2.04);frame.friend=point(hero,1.23,.55)}
 }
 scan=frame
}
const app=createWorld({canvas,labels,snapshot:s,emit:(...args)=>events.push(args)})
function draw(n=1){
 for(let i=0;i<n;i++){silent=i<n-1;frame(ms+=83.4)}
 return {...scan,names:app.names().length,marks:labels.querySelectorAll('button:not([hidden])').length,
  lines:labels.querySelector('svg')?.style.display,events:events.splice(0),memory:{...renderer.info.memory}}
}
window.probe={
 draw,
 say:(index,phase,cover,n=15)=>{
  current=index
  const ok=app.converse(index==null?null:roster[index]?.id,phase,cover)
  bubble.style.height=(ok?cover*100:0)+'%'
  return {...draw(n),ok}
 },
 book:i=>{app.setPanel(i!==null,roster[i]?.id);return draw(24)},
 change:mode=>{app.changeMode(mode);return draw(28)},
 gather:team=>{app.gather(team);return draw(43)},
 visit:i=>{app.visit(i);return draw(52)},
 room:()=>{app.enter('home');return draw(3)},
 leave:()=>{app.leave();return draw(20)},
 style:(time,motion)=>{Object.assign(s.settings,{time,motion});app.config(s);return draw(4)},
 task:i=>{
  const role=roster[i]
  s.jobs=role?[{id:'synthetic-job',type:'task',status:'running',owner:role.id,team:[role.id],versions:[{actor:role.id,steps:[]}]}]:[]
  app.config(s);return draw(3)
 },
 press:()=>{
  document.body.dispatchEvent(new KeyboardEvent('keydown',{key:'w',bubbles:true}))
  app.magnify(2);app.changeMode('first');app.visit(1)
  return draw(12)
 },
 stop:()=>app.stop()
}
draw(12)
`
const built=await build({stdin:{contents:scene,resolveDir:root},bundle:true,write:false,minify:true})
const useWebkit=process.env.BROWSER==='webkit'
const browser=await (useWebkit?webkit:chromium).launch(useWebkit?{}:{executablePath:process.env.CHROMIUM_PATH,
 args:['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader','--disable-background-networking']})
const page=await browser.newPage({viewport:{width:1060,height:750},offline:true})
const errors=[]
page.on('pageerror',e=>errors.push(e.message))
page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,140))})
await page.route('**/*',r=>{errors.push('unexpected request');return r.abort()})
const run=(op,...args)=>page.evaluate(([op,args])=>window.probe[op](...args),[op,args])
const pic=async name=>{if(preview)await page.screenshot({path:join(preview,name+'.png')})}
function check(row,cover,icon='',duo=false){
 const {width:w,height:h}=page.viewportSize()
 assert.deepEqual([row.count,row.names,row.marks,row.lines,row.icon,row.hero],[1,0,0,'none',icon,duo])
 assert.ok(row.front>.95,'没面向镜头 '+row.front)
 for(const p of [row.crown,row.eye,row.foot,row.mark,row.hat,row.friend].filter(Boolean)){
  assert.ok(p[0]>0&&p[0]<w&&p[1]>0&&p[1]<h*(1-cover)&&Math.abs(p[2])<1,JSON.stringify({point:p,w,h,cover}))
 }
 assert.ok(row.foot[1]-row.eye[1]>Math.min(h*(1-cover),w)*.17,'人物过小')
}
function sameCamera(a,b){
 assert.ok(a.camera.every((v,i)=>Math.abs(v-b.camera[i])<.0001),'没有恢复原镜头')
}
try{
 await page.setContent('<style>[hidden]{display:none!important}body{margin:0}canvas,#labels,#bubble{position:absolute;width:100%;height:100%}#labels{pointer-events:none}button{position:absolute}#bubble{bottom:0;height:0;background:#fbf5dbdd;pointer-events:none}</style><canvas></canvas><div id="labels"></div><div id="bubble"></div>')
 await page.addScriptTag({content:built.outputFiles[0].text})
 const initial=await run('draw',24)
 assert.equal(initial.names,6)
 for(let i=0;i<6;i++){
  const before=await run('draw')
  const start=await run('say',i,'listen',.48,2)
  assert.ok(start.ok)
  const chat=await run('draw',10)
  check(chat,.48)
  assert.ok(chat.wave>1.1)
  assert.deepEqual(chat.places[i],before.places[i])
  assert.notDeepEqual(start.camera,before.camera)
  assert.notDeepEqual(start.camera,chat.camera)
  await pic('hello-'+i)
 }
 const thought=await run('say',5,'working',.48)
 check(thought,.48,'构思')
 assert.ok(thought.busy)
 await pic('thinking')
 const answer=await run('say',5,'reply',.48)
 check(answer,.48,'回信')
 sameCamera(answer,await run('say',5,'reply',.48,1))
 await pic('answer')
 await page.mouse.click(120,240);await page.mouse.wheel(0,-180)
 const noWalk=await run('press')
 assert.equal(noWalk.mode,initial.mode)
 assert.deepEqual(noWalk.traveller,answer.traveller)
 sameCamera(noWalk,answer)
 assert.deepEqual(noWalk.events,[])
 const wide=await run('say',null)
 assert.equal(wide.names,6);sameCamera(wide,initial)
 // An old resident panel can hand off to the scene and take focus back.
 assert.equal((await run('book',3)).names,0)
 check(await run('say',3,'listen',0),0)
 assert.equal((await run('book',3)).names,0)
 assert.equal((await run('book',null)).names,6)
 assert.equal((await run('say',42,'listen',.6)).ok,false)
 const first=await run('change','first')
 check(await run('say',3,'reply',.48),.48,'回信')
 await pic('first')
 sameCamera(first,await run('say',null))
 await run('change','follow')
 await run('style','night',true)
 for(const [w,h,cover] of [[320,568,.56],[390,844,.68],[568,320,.8],[768,1024,.41]]){
  await page.setViewportSize({width:w,height:h})
  const row=await run('say',1,'reply',cover)
  check(row,cover,'回信')
  await pic('night-'+w)
 }
 await run('say',null)
 await run('style','day',false)
 const still=await run('say',4,'listen',.44,1)
 check(still,.44)
 assert.ok(still.wave<.4)
 sameCamera(still,await run('draw',28))
 assert.ok((await run('task',4)).busy)
 await run('task',null)
 await run('say',null)
 await run('visit',2)
 const near=await run('say',2,'reply',.54)
 check(near,.54,'回信',true)
 await pic('near')
 await run('say',null)
 const gathered=await run('gather',[1,2,4])
 const together=await run('say',4,'working',.46)
 check(together,.46,'构思')
 assert.deepEqual(together.party,gathered.party)
 assert.deepEqual(together.places,gathered.places)
 const back=await run('say',null)
 assert.deepEqual(back.party,gathered.party);sameCamera(back,gathered)
 await run('room')
 assert.equal((await run('say',3,'listen',.6)).ok,false)
 await run('leave')
 assert.deepEqual(errors,[])
 console.log('通过 · 六位居民、挥手与信笺、交接、工作优先、静止、远近、室内、集合、首人称和名签恢复')
 await run('stop')
}finally{
 if(errors.length)console.error(errors)
 await browser.close()
}
