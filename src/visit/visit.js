import {WebGLRenderer} from 'three'
import {createVoyage} from '../voyage/sailing.js'

const $=q=>document.querySelector(q)
const key=location.hash.slice(1)
history.replaceState(null,'','/')
const stages={
 reading:['问津岛',[['library','图书灯塔','每条知识都有一个可以沿路回去的出处。找一件你最近相信的事，想想第一次是在哪里看到的。'],['meet','读书会','如果两位读者引用了同一段话，他们的结论算两份证据吗？'],['diary','写日记','把今天最想继续追问的事记成一句话。参观时这里不会收集或保存文字。']]],
 makers:['工匠岛',[['skills','风车工坊','给同一个工具两种样例，想想什么条件下它会失效。'],['compose','开委托','一份好委托讲清楚问题、交付物和验收条件。参观时不能发出任务。'],['exhibits','成果展','每一件作品都要经过本人验收。这里保留空展台，私人作品留在主人的手帐中。']]],
 memories:['拾光岛',[['timeline','旅行相册','想一想你曾经改变主意的那一天。发生了什么？这本相册不含主人的记录。'],['memory','琥珀记忆树','你希望谁记住哪一句话，又希望它在什么时候被忘记？'],['progress','星空天文台','一颗星代表一个自己重新回答过的问题。你最近用过哪条新经验？']]]
}
let pass,until,sea,renderer,last,frame,ended=false,night=false,monitor,checking=false
const keys=new Set()
async function send(route,token){
 const response=await fetch('/'+route,{method:'POST',headers:{'x-visit':token},cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(5000)})
 if(!response.ok)throw Error()
 return response.json()
}
function finish(){
 if(ended)return
 ended=true
 cancelAnimationFrame(frame);clearInterval(monitor)
 sea?.dispose();renderer?.dispose()
 pass=null
 $('main').hidden=true
 $('section').hidden=false
 $('section').textContent='参观已结束。再次参观需要主人另开一次入口。'
}
async function alive(){
 if(ended||checking)return
 checking=true
 try{
  if(Date.now()>=until)throw Error()
  await send('active',pass)
  $('#timer').textContent='还可看 '+Math.max(1,Math.ceil((until-Date.now())/60000))+' 分钟'
 }catch{finish()}finally{checking=false}
}
async function start(){
 const data=await send('enter',key)
 const [title,topics]=stages[data.place]
 pass=data.token;until=data.expires
 $('main').hidden=false;$('section').hidden=true
 $('#name').textContent=title+' · 参观'
 document.title=title+' · 参观'
 $('#exit').onclick=()=>{send('leave',pass).catch(()=>{});finish()}
 monitor=setInterval(alive,2500)
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)alive()})
 addEventListener('pagehide',finish)
 await alive()
 if(ended)return
 const buttons=new Map()
 function open(id){
  const choice=topics.find(v=>v[0]===id)
  if(!choice||ended)return
  $('#topic').textContent=choice[1];$('#message').textContent=choice[2]
  for(const [k,node] of buttons)node.setAttribute('aria-pressed',String(id===k))
 }
 for(const [id,title] of topics){
  const n=document.createElement('button')
  n.textContent=title;n.onclick=()=>open(id);n.hidden=true
  $('nav').append(n);buttons.set(id,n)
 }
 const canvas=$('canvas')
 const few=matchMedia('(prefers-reduced-motion:reduce)').matches
 const flat=()=>{
  cancelAnimationFrame(frame);sea?.dispose();sea=null;renderer?.dispose();renderer=null
  $('main').className='flat';canvas.hidden=true;$('#time').hidden=true
  for(const b of buttons.values())b.hidden=false
  $('#message').textContent='当前使用文字参观。点一个地点，了解这里能做什么。'
 }
 function resize(){
  if(!renderer||!sea)return
  renderer.setSize(canvas.clientWidth,canvas.clientHeight,false)
  sea.resize()
 }
 function draw(ms){
  if(ended||!renderer||!sea)return
  frame=requestAnimationFrame(draw)
  if(last&&ms-last<(few&&!keys.size?95:26))return
  const dt=Math.min(.1,(ms-(last||ms))/1000)
  last=ms
  const axis=(a,b)=>Number(keys.has(a)||keys.has(b))
  if(keys.size)sea.steer(axis('w','arrowup')-axis('s','arrowdown'),axis('d','arrowright')-axis('a','arrowleft'),dt)
  try{
   sea.tick(ms/1000,dt)
   for(const spot of sea.spots()){
    const b=buttons.get(spot.id)
    b.hidden=false
    b.style.left=Math.round(Math.max(53,Math.min(canvas.clientWidth-53,spot.x)))+'px'
    b.style.top=Math.round(Math.max(95,spot.y))+'px'
   }
  }catch{flat()}
 }
 try{
  renderer=new WebGLRenderer({canvas,antialias:true})
  renderer.setPixelRatio(Math.min(1.6,devicePixelRatio))
  sea=createVoyage({canvas,renderer,onAction:open})
  if(!sea.enter(data.place,{motion:!few,night:false,decor:'mint'}))throw Error()
  resize()
  addEventListener('resize',resize)
  addEventListener('keydown',e=>{
   const k=e.key.toLowerCase()
   if(!e.altKey&&!e.ctrlKey&&!e.metaKey&&['w','a','s','d','arrowup','arrowdown','arrowright','arrowleft'].includes(k)){
    keys.add(k);e.preventDefault()
   }
  })
  addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()))
  addEventListener('blur',()=>keys.clear())
  canvas.addEventListener('webglcontextlost',flat,{once:true})
  canvas.onclick=e=>sea?.pick(e.clientX,e.clientY)
  $('#time').onclick=()=>{night=!night;sea?.update({night});$('#time').textContent=night?'看白天':'看夜景'}
  frame=requestAnimationFrame(draw)
 }catch{flat()}
}
start().catch(finish)
