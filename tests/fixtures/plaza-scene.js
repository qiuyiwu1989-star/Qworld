// Disposable control scene. Advance simulation explicitly to compare the same motion
// across runs. Intervening samples update the matrices, and each stop renders to WebGL.
// Never imported by the application or connected to a user session.
import {createWorld} from '../../src/world/engine.js'
import {roster} from '../../src/shared/catalog.js'
import * as THREE from 'three'
let frame,clock=0,renderer,camera,isle,silent=false
window.requestAnimationFrame=fn=>{frame=fn;return 1}
THREE.Scene.prototype.onBeforeRender=function(r,scene,cam){
 if(!renderer){
  renderer=r
  const render=r.render.bind(r)
  r.render=(s,c)=>{
   if(silent){s.updateMatrixWorld(true);return}
   render(s,c)
  }
 }
 camera=cam
 if(scene.getObjectByName('风铃岛'))isle=scene
}
const guests=['纸鸢','海风资料复核','提问小组','投影测评','纸页装订师','资料核对与说明专项演示文档归档员','候选岗','已停用岗'].map((name,i)=>({name,id:'guest-demo-'+i,status:i===6?'trial':i===7?'retired':'active'}))
const s={guests,jobs:[],settings:{time:'day',weather:'clear',season:'summer',motion:true,decor:'mint',plants:0,team:[],stamps:[]}}
const events=[]
const canvas=document.querySelector('#scene'),labels=document.querySelector('#labels')
document.querySelector('#start').remove()
const app=createWorld({canvas,labels,emit(name,arg){events.push([name,arg]);if(name==='dismiss')app?.setPanel(false)},snapshot:s})
function updateInteraction(){
 const el=document.querySelector('#interaction')
 el.hidden=!app.party.length
 const button=document.createElement('button')
 button.textContent=app.party.length>1?'开始圆桌':'查看伙伴'
 el.replaceChildren(button)
}
function draw(n=1){
 for(let i=0;i<n;i++){silent=i<n-1;frame(clock+=83.35)}
 return inspect()
}
function gather(keys){
 const team=keys.map(k=>typeof k==='number'?roster[k].id:'guest-demo-'+k)
 s.settings.team=team
 app.config(s);app.gather(team)
 updateInteraction()
 return draw(46)
}
function inspect(){
 const guestNodes=isle.children.filter(o=>o.userData.guestId)
 const projected=app.names()
 const guest=projected.filter(x=>typeof x.index==='string')
 const buttons=[...labels.querySelectorAll('[data-plaza-guest]')]
 const lines=[...labels.querySelectorAll('circle[data-for^=guest]')]
 const people=isle.children.filter(o=>typeof o.userData.tick==='function')
 const ray=new THREE.Raycaster()
 const bad=[]
 for(const p of guest){
  const b=buttons.find(b=>b.dataset.plazaGuest===p.id)
  if(!b||b.hidden||b.getAttribute('aria-label')!=='拜访'+guests.find(g=>g.id===p.id).name)bad.push('aria '+p.id)
  if(document.elementFromPoint(p.x,p.y)?.closest('button')!==b)bad.push('name '+p.id)
  const target=document.elementFromPoint(p.faceX,p.faceY)
  if(target!==canvas)bad.push('face '+p.id+' under '+(target?.closest('button')?.outerHTML||target?.id))
  ray.setFromCamera({x:p.faceX/innerWidth*2-1,y:1-p.faceY/innerHeight*2},camera)
  let first=ray.intersectObjects(people,true)[0]?.object
  while(first&&first.parent!==isle)first=first.parent
  if(first?.userData?.guestId!==p.id)bad.push('ray '+p.id+' '+first?.name)
 }
 const marks=[...labels.querySelectorAll('.mark:not([hidden])')].map(b=>({name:b.textContent,rect:b.getBoundingClientRect()}))
 for(const [i,{name,rect:a}] of marks.entries())for(const {name:n,rect:b} of marks.slice(i+1)){
   if(a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top)bad.push('overlap '+name+' '+n)
 }
 return {party:app.party,companion:app.companion,mode:app.mode,names:projected.length,
  guest,guestNodes:guestNodes.length,buttons:buttons.length,lines:lines.length,tethers:document.querySelector('#labels svg')?.childElementCount,
  memory:{...renderer.info.memory},residentCount:isle.children.filter(o=>o.userData.tick&&!o.userData.guestId).length,bad}
}
window.p={
 draw,gather,inspect,steps:n=>{const batch=[];for(let i=0;i<n;i++){silent=true;frame(clock+=35);batch.push(inspect())}return batch},events:()=>events.splice(0),
 panel:(id)=>{app.setPanel(Boolean(id),id);return draw(23)},
 room:()=>{app.agenda();return draw(2)},leave:()=>{app.leave();return draw(21)},
 day:()=>{s.settings.time='day';app.config(s);return draw(14)},
 night:()=>{s.settings.time='night';app.config(s);return draw(14)},
 mode:m=>{app.changeMode(m);return draw(24)},
 refresh:()=>{
  s.settings.team=s.settings.team.slice(1)
  s.guests[2].status='retired';app.config(s);updateInteraction();return draw(21)
 },
 restored:()=>{s.guests[2].status='active';app.config(s)},
 follow:i=>{app.accompany(i);updateInteraction();return draw(42)},
 visit:i=>{app.visit(i);return draw(62)},
 stop:()=>app.stop()
}
draw(4)
