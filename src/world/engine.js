import {createCouncil} from '../council/council.js'
import {routine,localHour,responsibility,seatsFor} from './routines.js'
import * as T from 'three'
import {createIsland} from '../landscape/island.js'
import {createVoyage} from '../voyage/voyage.js'
import {createRooms} from '../rooms/rooms.js'
import {roster,rooms,palette,active,latest} from '../shared/catalog.js'
import {bot} from './town-bot.js'
import {isWorkJob,workProps} from './work-props.js'
import {welcomeHosts} from './harbour-hosts.js'
import {traveller} from './traveller.js'
import {navigation,distance,travel,turn,placeMarks} from './navigation.js'
import {plazaGuests,plazaParty,meetingSpot,plazaMarks} from './plaza.js'
import {createDialogue} from './dialogue.js'

const {PI,sin,cos,hypot}=Math,vec=(...v)=>new T.Vector3(...v)
const clamp=T.MathUtils.clamp,up=vec(0,1,0)
const label=(root,name,action,kind='person')=>{
 const b=document.createElement('button')
 b.type='button';b.className='mark '+kind;b.textContent=name;b.onclick=action;b.hidden=true;root.append(b);return b
}
const project=(pos,cam,w,h)=>{
 const q=pos.clone().project(cam)
 return {x:(q.x+1)*w/2,y:(1-q.y)*h/2,visible:q.z>=-1&&q.z<=1&&Math.abs(q.x)<1&&Math.abs(q.y)<1}
}
function tether(root,id,color){
 const ns='http://www.w3.org/2000/svg'
 function add(tag,attributes){
  const node=document.createElementNS(ns,tag)
  for(const [k,v] of Object.entries(attributes))node.setAttribute(k,v)
  root.append(node)
  return node
 }
 const line=add('path',{'data-for':id,fill:'none',stroke:'#3c302894','stroke-width':4,'stroke-linecap':'round'})
 const inner=add('path',{fill:'none',stroke:'#fffbea','stroke-width':2,'stroke-linecap':'round'})
 const dot=add('circle',{'data-for':id,fill:color,stroke:'#fffbea','stroke-width':1.3,r:2.4})
 function draw(p){
  const value=p?'':'none'
  for(const node of [line,inner,dot])node.style.display=value
  if(!p)return
  const cy=p.y-p.height/2
  const dx=(p.face?.x??p.ax)-p.x,dy=(p.face?.y??p.ay)-cy
  const edge=1/Math.max(1,Math.abs(dx)/(p.width/2-5),Math.abs(dy)/(p.height/2-2))
  const x=p.x+dx*edge,y=cy+dy*edge
  const r=p.face?1/Math.max(1,hypot(dx/Math.max(7,p.unit*.586),dy/Math.max(7,p.unit*(dy<0?.84:.466)))):0
  const ex=p.face?p.face.x-dx*r:p.ax,ey=p.face?p.face.y-dy*r:p.ay
  const d='M'+x+' '+y+' L'+ex+' '+ey
  line.setAttribute('d',d);inner.setAttribute('d',d)
  dot.setAttribute('cx',ex);dot.setAttribute('cy',ey)
 }
 draw.dispose=()=>{line.remove();inner.remove();dot.remove()}
 return draw
}
function shadow(obj){
 const material=new T.MeshBasicMaterial({color:0x332812,transparent:true,opacity:.25,depthWrite:false})
 const sh=new T.Mesh(new T.CircleGeometry(.47,22),material)
 sh.position.y=.034;sh.rotation.x=-PI/2;obj.add(sh)
}
export function climate(settings,d=new Date()){
 const month=d.getMonth()+1
 const night=settings.time==='night'||settings.time==='auto'&&(d.getHours()<6||d.getHours()>=19)
 const season=settings.season==='auto'?(month<3||month===12?'winter':month<6?'spring':month<9?'summer':'autumn'):settings.season
 return {night,season,weather:settings.weather}
}
export function createWorld({canvas,labels,emit,snapshot}){
 const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'})
 const world=new T.Scene(),ortho=new T.OrthographicCamera(),eyes=new T.PerspectiveCamera(67,1,.055,130)
 world.background=new T.Color(0xa8ebff)
 const island=createIsland({world,folks:roster,renderer})
 const cabin=createRooms({renderer,canvas,onAction:id=>emit('action',id)})
 const sea=createVoyage({renderer,canvas,onAction:id=>emit('action',id)})
 const hall=createCouncil({renderer,canvas,onAction:id=>emit('action',id)})
 let indoor=cabin,agendaId=null,weather='clear',hour=12
 const free=island.free,route=navigation(free),center=island.center
 const {hero,feet}=traveller(world);shadow(hero)
 let dialogue
 const focus=center.clone(),h=hero.position
 const keys=new Set(),ray=new T.Raycaster(),plane=new T.Plane(up,0)
 let mode='island',previousMode='island',last=0,t=0,angle=0,view=0,lens=1,zoom=1,pitch=-.21,w=1,height=1,cam=ortho
 let buddy=-1,party=[],near=-1,room='',marks=[],panel=false,returning=false,direct=null,drag=null,touch=new Map(),pinch=0,muted=false,options={},optKey='',previousClimate=''
 let speaking='',turnBadge=''
 let steps=[],pending=null,stride=0,heroWalk=0,moveTime=0,heading={value:0},busy=[],work=[],handle,stopped=false,started=false
 const ring=new T.Mesh(new T.RingGeometry(.24,.34,36),new T.MeshBasicMaterial({color:0xfff6c5,side:T.DoubleSide}))
 ring.rotation.x=-PI/2;ring.visible=false;world.add(ring)
 const paths=document.createElementNS('http://www.w3.org/2000/svg','svg')
 paths.setAttribute('aria-hidden','true')
 paths.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none'
 labels.append(paths)
 const characters=roster.map(({id,name},i)=>{
  const m=bot(world,[0,1,2,3,5,6][i]);m.position.copy(island.hubs[i]);m.scale.setScalar(.85);shadow(m)
  const b=label(labels,name,()=>visit(i))
  b.style.setProperty('--agent',palette[i])
  b.style.overflow='hidden'
  b.title='点名签或角色拜访 '+name
  b.dataset.resident=id
  b.onpointerdown=e=>{if(e.button===0)b.setPointerCapture?.(e.pointerId)}
  const state=document.createElement('span');b.append(state)
  return {m,b,id,i,state,props:workProps(m,id),line:tether(paths,id,palette[i]),walk:0,track:[],heading:{value:0},goal:null,arrived:false}
 })
 const home=label(labels,'我的家',()=>goBuilding(6),'place')
 const boat=label(labels,'出海',()=>sail(),'place')
 const landmarks=[{b:home,pos:island.homeAnchor,id:'home'},{b:boat,pos:island.boatAnchor,id:'boat'}]
 for(const p of landmarks){p.b.style.overflow='hidden';p.line=tether(paths,p.id,'#18594b')}
 let visibleNames=[],pixelRatio=0
 const controls=[...document.querySelectorAll('#identity,#hud,#camera,#dock,#interaction,#tips,#leave')]
 const coastControls=[...document.querySelectorAll('#identity,#hud,#dock,#leave,#shoreTray,#shorePassage,#toast')]
 const plaza=plazaGuests({world,island,labels,paths,label,tether,shadow,select:selectGuest})
 let people=characters,places=[...characters,...landmarks],visiting=false
 function selectGuest(id){
  if(!stopped&&!room&&!panel&&!dialogue?.target&&plaza.visitors.some(g=>g.id===id))emit('action','plaza-guest-'+id)
 }
 function setParty(ids,refresh=false){
  const previous=party
  party=plazaParty(ids,snapshot,refresh&&!visiting)
  if(!party.length)visiting=false
  for(const i of previous)if(Number.isInteger(i)&&!party.includes(i))characters[i].restAtHome=2.5
  if(!plaza.sync(party,snapshot))return
  people=[...characters,...plaza.visitors]
  places=[...people,...landmarks]
  for(const place of places)place.last=null
  visibleNames=visibleNames.filter(p=>Number.isInteger(p.index))
  if(direct)direct=people.find(p=>p.id===direct.id)||null
 }
 function resize(){
  const cw=canvas.clientWidth||1,ch=canvas.clientHeight||1
  const ratio=Math.min(1.7,window.devicePixelRatio||1,Math.sqrt(2200000/(cw*ch)))
  if(cw===w&&ch===height&&pixelRatio===ratio)return
  w=cw;height=ch;pixelRatio=ratio
  // A full three-character work state can almost double a phone label.
  // Keep it legible on a second row so the names can still orbit the plaza.
  const narrow=w<=760
  for(const {b,state} of characters){
   b.style.display=narrow?'grid':''
   b.style.gridTemplateColumns=narrow?'9px auto':''
   b.style.rowGap=narrow?'1px':''
   state.style.cssText=narrow?'grid-column:1/-1;justify-self:center;font-size:10px;line-height:12px;padding:1px 3px':''
  }
  renderer.setDrawingBufferSize(w,height,pixelRatio);indoor.resize()
  eyes.aspect=w/height;eyes.updateProjectionMatrix()
  return true
 }
 // A resize clears the WebGL buffer. Redraw the current pose before
 // paint without advancing the simulation or starting a second loop.
 const observer=new ResizeObserver(()=>{
  if(stopped||!started||document.hidden)return
  try{if(resize())draw(0)}
  catch(e){console.error(e.message);stop();emit('fallback')}
 })
 observer.observe(canvas);resize()
 function config(s){
  snapshot=s
  if(plaza.visitors.length)setParty(party,true)
  const prefs=s.settings
  weather=prefs.weather;hour=localHour(prefs)
  muted=!prefs.motion||matchMedia('(prefers-reduced-motion: reduce)').matches
  const sky=climate(prefs),clKey=JSON.stringify(sky)
  if(clKey!==previousClimate){
   island.season(sky.season);island.weather(sky.weather);island.night(sky.night)
   world.background.set(sky.night?0x1d4266:sky.weather==='rain'?0xa7cdd7:0xa8eaff)
   previousClimate=clKey
  }
  options={...seatsFor(s,agendaId),motion:!muted,night:sky.night,decor:prefs.decor,plants:prefs.plants,artifacts:s.jobs.filter(j=>j.status==='accepted'&&!j.trial&&j.type!=='chat').length}
  if(JSON.stringify(options)!==optKey){
   island.decor?.(options.decor);optKey=JSON.stringify(options)
   if(room&&indoor!==sea)enter(room);else if(room)sea.update?.(options)
  }
  const live={jobs:s.jobs.filter(isWorkJob)}
  work=characters.map(({id})=>responsibility(live,id))
  plaza.updateWork(live)
  for(const {i,props} of characters)props.set(work[i])
  showWork()
 }
 // A conversation is never inserted as a fake journal job. Its temporary
 // badge overrides the visible badge only while the user is away.
 function markDialogue(id='',badge=''){
  if(speaking===id&&turnBadge===badge)return
  speaking=id;turnBadge=badge
  showWork()
 }
 function showWork(){
  busy=work.map(x=>x.busy)
  for(const {i,b,state,id} of characters){
   const {job,badge}=work[i]
   const temporary=id===speaking&&turnBadge
   const status=temporary||badge
   if(temporary)busy[i]=turnBadge!=='回信'
   if(state.textContent!==status)state.textContent=status
   b.classList.toggle('hasWork',!!(job||temporary))
   b.classList.toggle('working',!!busy[i]);b.setAttribute('aria-label','拜访'+roster[i].name+(status?' · '+status:''))
   b.title=temporary?roster[i].name+' · '+status+'。点这里接着聊。':'点名签或角色拜访 '+roster[i].name
  }
 }
 config(snapshot)
 function stopMove(){steps=[];pending=null;ring.visible=false;keys.clear()}
 let restoreRing=false
 function converse(id,phase='listen',cover){
  if(stopped||room)return false
  const actor=characters.find(a=>a.id===id)||null
  if(actor&&!dialogue?.target){
   panel=false;direct=null;returning=false
   restoreRing=ring.visible;ring.visible=false
   keys.clear();touch.clear();pinch=0;drag=null
   heroWalk=0;feet.forEach(f=>f.rotation.x=0)
   h.y=island.groundY(h)
   visibleNames=[];paths.style.display='none'
   for(const {b} of places)b.hidden=true
  }
  if(!actor&&dialogue?.target)ring.visible=restoreRing&&steps.length>0
  if(actor)dialogue??=createDialogue(world,island,hero)
  dialogue?.set(actor,phase,cover)
  return !!actor
 }
 function setPanel(open,id){
  if(open&&dialogue?.target)converse(null)
  panel=open
  if(open)stopMove()
  // The portrait camera points across the island. Keep its labels put away
  // until the wide view is back, rather than flashing names across the screen.
  returning=!!direct&&!open&&!room&&mode!=='first'
  direct=open&&!room?people.find(p=>p.id===id):null
 }
 function go(target,after,marker=true){
  steps=route(h,target)
  if(!steps.length&&distance(h,target)>.6){emit('notice','这里暂时走不到，请点小路或门口。');return}
  pending=after||null
  if(marker){
   const p=steps.at(-1)||target;ring.position.copy(p);ring.position.y=island.groundY(p)+.085;ring.visible=true
  }
 }
 function visit(i){
  if(!roster[i]||dialogue?.target)return
  emit('dismiss')
  if(room)leave()
  const pos=characters[i].m.position,target=pos.clone().sub(h);target.y=0
  if(target.length()<1.75){heading.value=Math.atan2(target.x,target.z);emit('resident',i);return}
  const stand=pos.clone().addScaledVector(target.normalize(),-1.45)
  go(free(stand)?stand:pos,{type:'resident',i},false)
  emit('notice','正在去找 '+roster[i].name)
 }
 function nearestResident(){
  if(room)leave()
  const choice=characters.reduce((best,a)=>distance(h,a.m.position)<distance(h,best.m.position)?a:best)
  visit(choice.i)
 }
 function approach(i){
  if(!Number.isInteger(i)||!island.houses[i])return
  emit('dismiss');if(room)leave()
  go(island.houses[i].door)
 }
 function goBuilding(i){
  if(dialogue?.target)return
  emit('dismiss');if(room)leave()
  go(i===6?island.homeDoor:island.houses[i].door,{type:'house',i})
 }
 function sail(){
  if(dialogue?.target)return
  emit('dismiss');if(room)leave()
  go(island.dock,{type:'boat'})
 }
 function agenda(id){
  agendaId=id||null
  if(room==='council')leave()
  config(snapshot);enter('council')
 }
 // The painted plaque remains part of the 3D scene. Give it a matching
 // keyboard target and reveal the unabridged role name on focus or hover.
 function guestButton(spot){
  const b=document.createElement('button'),tip=document.createElement('span')
  const title=spot.name+(spot.retired?' · 历史客席':' · 客席')
  b.type='button';b.dataset.guestSeat=spot.guestId;b.hidden=true
  b.setAttribute('aria-label',title)
  b.style.cssText='position:absolute;top:0;left:0;min-height:0;padding:0;pointer-events:auto;background:transparent;transition:none'
  tip.textContent=title;tip.hidden=true
  tip.style.cssText='position:absolute;bottom:100%;width:max-content;overflow-wrap:anywhere;padding:5px 8px;border-radius:10px;background:#402851;color:#fff8de;pointer-events:none;transform:translateX(-50%)'
  b.onclick=()=>emit('action',spot.id)
  const show=()=>{tip.hidden=false;b.style.zIndex='2'}
  const hide=()=>{tip.hidden=true;b.style.zIndex=''}
  b.onfocus=show;b.onblur=hide
  b.onpointerenter=e=>{if(e.pointerType==='mouse')show()}
  b.onpointerleave=()=>{if(!b.matches(':focus-visible'))hide()}
  b.append(tip);labels.append(b)
  return b
 }
 function enter(key,sceneOptions={}){
  dialogue?.clear()
  stopMove();direct=null
  if(key==='frontier'&&room===key&&indoor===sea){
   if(!sea.update({...options,...sceneOptions,welcomeHosts}))return false
  }else{
   indoor.leave();indoor=key==='council'?hall:['makers','reading','memories','frontier'].includes(key)?sea:cabin
   if(!indoor.enter(key,key==='frontier'?{...options,...sceneOptions,welcomeHosts}:options)){leave();return false}
  }
  room=key;marks.forEach(b=>b.remove())
  marks=(indoor.places?.()||indoor.spots()).map(spot=>label(labels,spot.title,()=>emit('action',spot.id),'room'))
  if(key==='frontier')marks.forEach((b,i)=>{
   const id=indoor.places()[i].id
   const plot=sceneOptions.island.plots.find(p=>id==='plot:'+p.slot)
   if(!plot)return
   const name=document.createElement('span');name.textContent=plot.name
   const index=roster.findIndex(a=>a.id===plot.host)
   if(index>=0){
    const face=document.createElement('img')
    face.src='/face-'+index+'.png';face.alt='';face.width=24;face.height=24
    b.replaceChildren(face,name)
    b.title=plot.name+' · '+roster[index].name+' 接待'
   }else b.replaceChildren(name)
   b.classList.add('coast-mark')
   b.setAttribute('aria-label',plot.name)
   b.dataset.slot=plot.slot
  })
  if(indoor===hall)marks.push(...hall.guestLabels().map(guestButton))
  emit('room',key)
  return true
 }
 function leave(){
  stopMove();indoor.leave();room='';marks.forEach(b=>b.remove());marks=[];emit('room','')
 }
 function gather(ids,temporary=false){
  visiting=temporary
  setParty(ids)
  if(plaza.visitors.length)plaza.updateWork({jobs:snapshot.jobs.filter(isWorkJob)})
  buddy=-1;emit('dismiss');if(room)leave()
  if(party.length){
   mode=previousMode='follow';emit('view',mode);angle=0;zoom=plaza.visitors.length?1.92:1.56
   go(center);emit('notice',visiting?'广场见。点名签打招呼，原来的小队已保留。':'小队正前往广场，点名签开始交流。')
  }
  else reset()
 }
 function accompany(index){
  buddy=index;setParty([]);emit('dismiss');if(room)leave()
  emit('notice',index<0?'伙伴已返回小屋':'和 '+roster[index].name+' 一起去栈桥看海吧')
 }
 function reset(){
  if(dialogue?.target)return
  if(room)leave()
  mode=previousMode='island';angle=0;zoom=1;pitch=-.21
  emit('view',mode)
 }
 function changeMode(next){
  if(dialogue?.target)return
  if(room)leave()
  previousMode=mode=next
  if(mode==='island')reset()
  else{if(mode==='follow')zoom=1.65;else zoom=1;emit('view',mode)}
 }
 function magnify(f){
  if(dialogue?.target)return
  if(mode==='first'){eyes.fov=clamp(eyes.fov/f,48,84);eyes.updateProjectionMatrix();return}
  zoom=clamp(zoom*f,.67,3)
  if(mode==='island'&&zoom>1.05){mode=previousMode='follow';emit('view',mode)}
 }
 function hit(x,y){
  if(dialogue?.target)return
  if(room){indoor.pick(x,y);return}
  ray.setFromCamera({x:x/w*2-1,y:1-y/height*2},cam)
  const result=ray.intersectObjects(people.map(c=>c.m),true)[0]
  if(result){
   let node=result.object
   while(node.parent!==world&&node.parent)node=node.parent
   if(node.userData.guestId)return selectGuest(node.userData.guestId)
   return visit(characters.findIndex(c=>c.m===node))
  }
  if(w<=760){
   let closest,d=11
   for(const p of visibleNames){
    const r=hypot(x-p.faceX,y-p.faceY)
    if(r<d){closest=p;d=r}
   }
   if(closest)return Number.isInteger(closest.index)?visit(closest.index):selectGuest(closest.id)
  }
  const house=island.pickHouse(ray)
  if(house>=0)return goBuilding(house)
  if(island.pickBoat(ray))return sail()
  const p=ray.ray.intersectPlane(plane,vec())
  if(!p||!island.walkable(p))return emit('notice','试试点小路、木桥或人物名签')
  go(p)
 }
 const pointer=e=>{
  const r=canvas.getBoundingClientRect();return [e.clientX-r.left,e.clientY-r.top]
 }
 // The canvas already picks the 3D target on pointerup. On a small screen
 // WebKit can synthesize another click on a neighbouring DOM label, even
 // when down and up both hit the canvas. Only consume canvas touch endings.
 const finishTouch=e=>{if(e.cancelable)e.preventDefault()}
 canvas.addEventListener('touchend',finishTouch,{passive:false})
 canvas.onpointerdown=e=>{
  if(e.button!==0||dialogue?.target)return
  if(panel){emit('dismiss');return}
  canvas.setPointerCapture(e.pointerId)
  const [x,y]=pointer(e);touch.set(e.pointerId,[x,y])
  drag={x,y,moved:touch.size>1?10:0}
  if(touch.size===2){const [a,b]=[...touch.values()];pinch=hypot(a[0]-b[0],a[1]-b[1])}
 }
 canvas.onpointermove=e=>{
  if(!drag||!touch.has(e.pointerId)||room)return
  const [x,y]=pointer(e);touch.set(e.pointerId,[x,y])
  if(touch.size>1){
   const [a,b]=[...touch.values()],span=hypot(a[0]-b[0],a[1]-b[1])
   if(pinch>3&&span>3)magnify(span/pinch)
   pinch=span;drag.moved=10;return
  }
  const dx=x-drag.x,dy=y-drag.y
  drag.moved+=Math.abs(dx)+Math.abs(dy);drag.x=x;drag.y=y
  angle-=dx*.007
  if(mode==='first')pitch=clamp(pitch-dy*.005,-1.05,.73)
 }
 canvas.onpointercancel=e=>{touch.delete(e.pointerId);drag=null}
 canvas.onpointerup=e=>{
  touch.delete(e.pointerId)
  if(drag&&drag.moved<7&&!touch.size)hit(...pointer(e))
  drag=null
 }
 canvas.onwheel=e=>{e.preventDefault();if(!room&&!panel)magnify(Math.exp(clamp(-e.deltaY*.0014,-.33,.33)))}
 const keydown=e=>{
  if(dialogue?.target||panel||e.altKey||e.ctrlKey||e.metaKey||e.target.closest('input,textarea,select,[contenteditable]'))return
  const k=e.key.toLowerCase()
  if(room){if(k==='escape'){leave();return}if(indoor!==sea)return}
  if(!room&&k==='e'&&near>=0){visit(near);return}
  if(k==='escape'){stopMove();reset();return}
  if(['w','a','s','d','arrowup','arrowdown','arrowright','arrowleft'].includes(k)){
   if(!keys.size)stopMove()
   keys.add(k);e.preventDefault()
  }
 }
 addEventListener('keydown',keydown)
 addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()))
 addEventListener('blur',()=>{keys.clear();drag=null;touch.clear()})
 function movePlayer(dt){
  const bit=(k,l)=>Number(keys.has(k)||keys.has(l))
  const delta=vec(bit('d','arrowright')-bit('a','arrowleft'),0,bit('s','arrowdown')-bit('w','arrowup')).applyAxisAngle(up,angle)
  const moving=delta.lengthSq()>0
  let dist=0
  if(moving){
   delta.setLength(4.8*dt)
   const candidate=h.clone().add(delta)
   if(free(candidate)){dist=delta.length();h.copy(candidate)}
   else for(const k of ['x','z']){
    candidate.copy(h);candidate[k]+=delta[k];if(free(candidate)){h.copy(candidate);dist+=Math.abs(delta[k])}
   }
   heading.value=Math.atan2(delta.x,delta.z)
   if(mode==='island'&&Math.abs(h.z-center.z)>10){mode=previousMode='follow';emit('view',mode)}
  }else if(steps.length)dist=travel(h,steps,5.2*dt,heading)
  if(!steps.length){
   ring.visible=false
   const dest=pending;pending=null
   if(dest?.type==='resident')emit('resident',dest.i)
   if(dest?.type==='house')enter(dest.i===6?'home':rooms[dest.i])
   if(dest?.type==='boat')emit('action','voyage')
  }
  // Arriving at a resident may have entered dialogue synchronously. Keep
  // the neutral feet and body pose instead of starting one last stride.
  if(dialogue?.target)return
  if(buddy>=0&&h.z>13&&!snapshot.settings.stamps.includes(roster[buddy].id)&&distance(characters[buddy].m.position,h)<2.55)emit('stamp',buddy)
  heroWalk+=((dist>.0001?1:0)-heroWalk)*(1-Math.exp(-dt*14))
  stride+=dist*2.36
  h.y=island.groundY(h)+(muted?0:Math.abs(sin(stride))*.065*heroWalk+.008*sin(t*2.8))
  feet.forEach((f,i)=>f.rotation.x=muted?0:sin(stride+i*PI)*.62*heroWalk)
  if(direct){const dest=direct.m.position;heading.value=Math.atan2(dest.x-h.x,dest.z-h.z)}
  hero.rotation.y=turn(hero.rotation.y,heading.value,dt)
 }
 function moveResidents(dt){
  let closest=1.95,nearest=-1
  const unit=height*lens/(2*Math.max(11.85,14.3*height/w))
  for(const a of characters){
   const {i,m}=a,p=m.position
   if(dialogue?.target===a){
    a.props.hold(t,0,true)
    dialogue.rest(dt,t,muted,busy[i])
    if(distance(p,h)<closest){closest=distance(p,h);nearest=i}
    continue
   }
   const duty=work[i].priority,follow=buddy===i&&!duty,meeting=party.includes(i)&&party.length>0&&!duty
   const watching=direct===a||pending?.type==='resident'&&pending.i===i
   const atHome=island.hubs[i]
   const target=atHome.clone()
   if(meeting)target.copy(meetingSpot(center,party.indexOf(i),party.length))
   if(follow)target.copy(h)
   // Keep the plaza free for any gathering. Count the pause after a
   // dismissal only once the returning resident has reached their cottage.
   if(a.restAtHome>0&&!meeting&&!follow&&distance(p,atHome)<.14)a.restAtHome-=dt
   if(!duty&&!follow&&!work[i].job&&!party.length&&!(a.restAtHome>0)){
    const {toward,side}=routine(i,t,hour,weather,!muted)
    if(toward){
     const v=center.clone().sub(atHome).normalize()
     target.addScaledVector(v,toward).add(vec(-v.z*side,0,v.x*side))
     if(!free(target))target.copy(atHome)
    }
   }
   const dist=distance(p,target)
   if(watching||!meeting&&!follow&&distance(p,h)<1.12&&!duty){
    a.track=[];a.goal=null
    a.heading.value=Math.atan2(h.x-p.x,h.z-p.z)
   }else{
    if(dist>(follow?1.52:.13)&&(!a.goal||distance(target,a.goal)>(follow?.57:.05))){
     a.track=route(p,target);a.goal=target
    }
    if(dist<(follow?1.18:.04)){a.track=[];a.goal=null}
    if(!a.track.length){
     const facing=Math.atan2(-p.x,center.z-p.z)
     a.heading.value=meeting?facing:follow?Math.atan2(h.x-p.x,h.z-p.z):a.props.kind?facing*.29:
      busy[i]?Math.atan2(island.houses[i].x-p.x,island.houses[i].z-p.z):.22*sin(i+t*.4)
    }
   }
   let step=travel(p,a.track,dt*(follow?5.75:meeting?2.65:2.35),a.heading)
   a.walk+=((step>.001?1:0)-a.walk)*(1-Math.exp(-14*dt))
   m.rotation.y=turn(m.rotation.y,a.heading.value,dt);p.y=island.groundY(p)
   const scale=mode==='first'?height/(2*Math.tan(eyes.fov*PI/360)*Math.max(1,distance(p,h))):unit
   const away=watching||follow||meeting||a.walk>=.02||a.id===speaking||dialogue?.visible
   const held=a.props.hold(t,scale,away,muted)
   m.userData.tick(t,muted?0:a.walk,busy[i]&&!watching&&a.walk<.02,direct===a&&!muted?1:0,held)
   if(distance(p,h)<closest){closest=distance(p,h);nearest=i}
  }
  if(near!==nearest){near=nearest;emit('near',near)}
 }
 function camera(dt){
  const speed=muted?1:1-Math.exp(-dt*(returning?11:6))
  // Footstep bounce and breathing belong to the traveller, not the lens.
  // Project labels from a fixed floor height once the player has stopped.
  const ground=island.groundY(h)
  let facing=angle,scale=zoom,target=mode==='island'?center.clone():vec(h.x,ground,h.z)
  if(direct){
   const dest=direct.m.position,d=dest.clone().sub(h)
   facing=Math.atan2(-d.z,d.x);if(cos(facing-angle)<0)facing+=PI
   scale=2.45;target=h.clone().lerp(dest,.55);target.y=.69
  }else if(panel&&mode==='island'&&w/height<.75)scale=.9
  const orbit=Math.atan2(sin(facing-view),cos(facing-view))*speed
  // A single swipe can deliver an entire turn between two slow frames.
  // Keep the visible island and its radial labels moving together.
  const step=w/height<.78?.13:.21
  const maxOrbit=muted||returning||direct||mode==='first'?PI:Math.min(step,dt*5.25)
  view+=clamp(orbit,-maxOrbit,maxOrbit)
  lens+=(scale-lens)*speed
  if(Math.abs(scale-lens)<.00001)lens=scale
  const ratio=w/height,span=Math.max(11.85,14.3/ratio)/lens
  if(direct&&innerWidth<=760)target.add(vec(sin(view),0,cos(view)).multiplyScalar(span*.75))
  if(mode==='island'&&!direct)target.z=1.05
  focus.lerp(target,speed)
  if(focus.distanceToSquared(target)<1e-8)focus.copy(target)
  hero.visible=mode!=='first'||!!direct
  if(mode==='first'&&!direct){
   cam=eyes;eyes.position.set(h.x,ground+1.5,h.z)
   eyes.lookAt(eyes.position.clone().add(vec(-sin(view)*cos(pitch),sin(pitch),-cos(view)*cos(pitch))))
  }else{
   cam=ortho
   Object.assign(cam,{left:-span*ratio,right:span*ratio,top:span,bottom:-span,near:.12,far:150})
   cam.position.copy(focus).add(vec(sin(view)*30,27,cos(view)*30))
   cam.lookAt(focus);cam.updateProjectionMatrix()
  }
  cam.updateMatrixWorld()
  if(returning&&Math.abs(lens-scale)<.055&&Math.abs(Math.atan2(sin(facing-view),cos(facing-view)))<.071)returning=false
  island.focus?.(hero.visible?h:cam.position)
 }
 // Each shore has at most three signs. Give a tall central building first
 // choice of its anchor, then arrange the flanks around the actual HUD.
 function coastSigns(points){
  const items=[]
  for(const [i,b] of marks.entries()){
   const p=points[i]
   b.hidden=panel||!p
   if(b.hidden)continue
   const nearest=Math.min(...points.filter(q=>q!==p&&Math.abs(p.y-q.y)<48).map(q=>Math.abs(q.x-p.x)))
   const width=Math.floor(clamp(Math.min(w*.29,Math.max(80,nearest-7)),70,214))+'px'
   if(b.style.maxWidth!==width)b.style.maxWidth=width
   items.push({b,ax:p.x,ay:p.y,around:true,dx:0,dy:0})
  }
  if(!items.length)return
  const area=canvas.getBoundingClientRect(),avoid=[]
  for(const element of coastControls){
   if(element.hidden)continue
   const r=element.getBoundingClientRect()
   if(r.width&&r.height)avoid.push({left:r.left-area.left-5,right:r.right-area.left+5,top:r.top-area.top-5,bottom:r.bottom-area.top+5})
  }
  for(const item of items){
   item.width=item.b.offsetWidth;item.height=item.b.offsetHeight
  }
  items.sort((a,b)=>Math.abs(a.ax-w/2)-Math.abs(b.ax-w/2))
  for(const {b,x,y,ax,width} of placeMarks(items,avoid,w,height)){
   if(!Number.isFinite(x+y)){b.hidden=true;continue}
   const placement='translate('+Math.round(x)+'px,'+Math.round(y)+'px) translate(-50%,-100%)'
   if(b.style.transform!==placement)b.style.transform=placement
   const tip=Math.round(clamp(ax-x,13-width/2,width/2-13))+'px'
   if(b.style.getPropertyValue('--shore-tip')!==tip)b.style.setProperty('--shore-tip',tip)
  }
 }
 function showMarks(dt){
  const outside=!panel&&!room&&!returning&&!dialogue?.visible
  paths.style.display=outside?'':'none'
  visibleNames=[]
  if(!outside){
   for(const item of places){item.b.hidden=true;item.last=null}
   if(room){
    const points=indoor===hall?[...hall.spots(),...hall.guestLabels()]:indoor.spots?.()||indoor.places()
    if(room==='frontier')return coastSigns(points)
    marks.forEach((b,i)=>{
     const p=points[i]
     b.hidden=panel||!p||p.y<16||p.y>height-30
     if(b.hidden)return
     if(p.guestId){
      const tip=b.firstChild,max=Math.min(w-12,224)
      b.style.width=p.width+'px';b.style.height=p.height+'px'
      b.style.transform='translate('+p.x+'px,'+p.y+'px) translate(-50%,-50%)'
      tip.style.maxWidth=max+'px'
      tip.style.left=p.width*.5+clamp(p.x,max/2+6,w-max/2-6)-p.x+'px'
      return
     }
     const half=b.offsetWidth/2
     const x=clamp(p.x,half+6,w-half-6)
     if(p.y<b.offsetHeight+5){b.hidden=true;return}
     const y=p.y
     b.style.transform='translate('+Math.round(x)+'px,'+Math.round(y)+'px) translate(-50%,-100%)'
    })
   }
   return
  }
  const avoid=[],items=[]
  const gathering=plaza.visitors.length>0&&cam===ortho
  const point=v=>project(v,cam,w,height)
  const right=vec().setFromMatrixColumn(cam.matrixWorld,0)
  function protect(m,r,headY){
   const p=gathering&&m===hero?vec(h.x,island.groundY(h),h.z):m.position
   const foot=point(p),anchor=point(p.clone().add(vec(0,headY,0)))
   const face=point(p.clone().add(vec(0,headY*.647,0)))
   const unit=Math.abs(point(p.clone().add(right)).x-foot.x)
   const radius=Math.max(7,r*unit)+2
   if(face.visible||anchor.visible){
    if(gathering&&m!==hero){
     const clear=Math.max(8,unit*.5)
     avoid.push({left:face.x-clear,right:face.x+clear,top:face.y-clear,bottom:face.y+clear})
    }else avoid.push({
     left:face.x-radius,right:face.x+radius,
     top:Math.min(anchor.y,face.y)-3,bottom:Math.max(foot.y,face.y)+3
    })
   }
   return {anchor,face,unit}
  }
  if(hero.visible)protect(hero,.84,2.164)
  const area=canvas.getBoundingClientRect()
  for(const el of controls){
   if(el.hidden)continue
   const r=el.getBoundingClientRect()
   if(r.width&&r.height)avoid.push({left:r.left-area.left-3,right:r.right-area.left+3,
    top:r.top-area.top-3,bottom:r.bottom-area.top+3})
  }
  const origin=point(center.clone().add(vec(0,1.514,0)))
  // Read dimensions together after revealing the new set of visible labels.
  for(const item of places){
   const {b,m}=item
   const {anchor,face,unit}=m?protect(m,.586,1.514):{anchor:point(item.pos)}
   b.hidden=!anchor.visible||anchor.y<26||anchor.y>height-10
   if(b.hidden){item.line(null);item.last=null;continue}
   const spread=m&&cam===ortho?clamp((29-unit)/10,0,1):0
   const ox=anchor.x-origin.x,oy=(anchor.y-origin.y)/.669
   const radial=Math.max(31,hypot(ox,oy))
   items.push({item,ax:anchor.x,ay:anchor.y,face,unit,last:item.last,
     around:spread>0,spread,dx:48*spread*ox/radial,dy:(6+46*oy/radial)*spread})
  }
  for(const p of items){
   p.width=p.item.b.offsetWidth;p.height=p.item.b.offsetHeight
   p.dy+=p.height*.5*p.spread-6*(1-p.spread)
  }
  if(gathering)plazaMarks(items,avoid,w,height,dt,origin,party)
  else placeMarks(items,avoid,w,height,muted?1:dt)
  for(const p of items){
   const {item,x,y,face}=p,b=item.b
   if(x===undefined){b.hidden=true;item.line(null);item.last=null;continue}
   b.style.transform='translate('+x.toFixed(2)+'px,'+y.toFixed(2)+'px) translate(-50%,-100%)'
   item.line(p)
   item.last={ax:p.ax,ay:p.ay,dx:p.dx,dy:p.dy,x,y}
   if(item.m)visibleNames.push({id:item.id,index:item.i,x,y:y-p.height/2,faceX:face.x,faceY:face.y})
  }
 }
 function frame(ms){
  if(stopped)return
  handle=requestAnimationFrame(frame)
  if(document.hidden||ms-last<(muted&&!steps.length&&!keys.size?74:24))return
  const dt=Math.min(.1,(ms-last)/1000)
  last=ms;moveTime=moveTime?moveTime*.9+dt*.1:dt
  if(!muted)t+=dt
  try{
   // A mobile orientation change may arrive before ResizeObserver. Never
   // project one frame into the previous CSS viewport.
   resize()
   if(!room){if(!dialogue?.target)movePlayer(dt);moveResidents(dt)}
   draw(dt)
   if(!started){started=true;emit('ready')}
  }catch(e){console.error(e.message);stop();emit('fallback')}
 }
 function draw(dt){
   if(room){
    if(dt&&indoor===sea&&keys.size){
     const bit=(a,b)=>Number(keys.has(a)||keys.has(b))
     sea.steer(bit('w','arrowup')-bit('s','arrowdown'),bit('d','arrowright')-bit('a','arrowleft'),dt)
    }
    indoor.tick(t,dt)
   }
   else{
    camera(dt);plaza.face(cam,t,cam===eyes);island.tick(t,dt)
    if(dialogue?.visible)dialogue.draw(renderer,cam,people,dt,t,muted,w/height)
    else renderer.render(world,cam)
   }
   showMarks(dt)
 }
 function stop(){
  stopped=true;cancelAnimationFrame(handle);observer.disconnect();removeEventListener('keydown',keydown)
  canvas.removeEventListener('touchend',finishTouch)
  for(const a of characters)a.props.dispose()
  setParty([]);dialogue?.dispose();indoor.dispose();island.dispose();renderer.dispose();labels.replaceChildren()
 }
 canvas.addEventListener('webglcontextlost',()=>{stop();emit('fallback')},{once:true})
 handle=requestAnimationFrame(frame)
 return {config,markDialogue,reset,agenda,visit,nearestResident,approach,goBuilding,sail,enter,leave,changeMode,magnify,setPanel,converse,gather,accompany,stop,
  // CSS pixels relative to the canvas, matching hit() and the actual buttons.
  names:()=>visibleNames.map(p=>({...p})),
  get visiting(){return visiting},
  get agendaId(){return agendaId},get companion(){return buddy},get party(){return party},get room(){return room},get mode(){return mode},
  get stats(){return {x:h.x,z:h.z,mode,room,fps:Math.round(1/Math.max(.001,moveTime)),calls:renderer.info.render.calls}}}
}
