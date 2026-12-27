import * as T from 'three'
import {kit,V} from '../rooms/kit.js'
import {bot} from '../world/town-bot.js'
import {traveller} from '../world/traveller.js'
import {roster} from '../runtime/roster.js'
import {hall} from './hall.js'
import {arrange,coats,evidenceTable,states} from './table.js'
import {seatPlan} from './seats.js'
import {journal,sizeGuestPlaque} from './guest.js'

const {hypot}=Math

function plaque(k,seat){
  const title=seat.name
  const width=title==='Claude'?238:title==='M5'?149:192
  const tex=seat.guestId?k.texture(568,144,()=>{}):k.texture(width,72,(ctx,w,h)=>{
    ctx.fillStyle='#193b42'
    ctx.beginPath();ctx.roundRect(0,0,w,h,36);ctx.fill()
    ctx.fillStyle='#fff8de'
    ctx.font='bold 44px system-ui, sans-serif'
    ctx.textBaseline='middle';ctx.textAlign='center'
    ctx.fillText(title,w*.5+16,h*.514,w-62)
    ctx.fillStyle='#'+seat.coat.toString(16).padStart(6,'0')
    ctx.beginPath();ctx.arc(28,36,13,0,2*Math.PI);ctx.fill()
  })
  const q=k.plane(k.scene,tex,seat.x,2.832,seat.z,1,.281,false,true)
  q.material.toneMapped=false
  q.userData.action=seat.id
  q.userData.ratio=width/72
  return q
}

function makeRoom(options){
  const plan=seatPlan(options.participants,options.guests)
  const seats=arrange(plan.map(p=>p.index))
  for(const [i,seat] of seats.entries()){
    const p=plan[i]
    Object.assign(seat,p,{name:p.guestId?p.name:roster[seat.index].name})
  }
  const guests=seats.filter(s=>s.guestId)
  const activity=Object.hasOwn(states,options.activity)?options.activity:'idle'
  const k=kit(options),scene=k.scene,motion=options.motion!==false
  hall(k)
  evidenceTable(k,seats,activity)
  k.shade(scene,0,.074,3.394,1.584,.927,.46)
  k.bake()
  const actors=[]
  // Only scenery is batched. The traveller and each robot own their rig and
  // keep the shared materials used by the other island scenes.
  const {hero}=traveller(scene)
  hero.name='主理人'
  hero.position.set(0,.084,3.459)
  hero.rotation.y=-2.817
  actors.push(hero)
  for(const seat of seats){
    const m=seat.guestId?journal(k,seat):bot(scene,coats[seat.index])
    m.name=seat.name
    m.position.set(seat.x,.669,seat.z)
    if(seat.guestId)m.rotation.y=seat.yaw*.673
    else{
      m.rotation.set(-.153,seat.yaw,0,'YXZ')
      m.scale.setScalar(1.174)
      actors.push(m)
    }
    m.traverse(obj=>{obj.userData.action=seat.id})
    seat.plate=plaque(k,seat)
    seat.robot=m
  }
  const camera=new T.OrthographicCamera(),ray=new T.Raycaster()
  const hitMeshes=[]
  scene.traverse(o=>{
    if(o.isMesh&&o.userData.action)hitMeshes.push(o)
  })
  let width=1,height=1,markers=[],members=[],names=[]
  function project(v){
    const p=v.clone().project(camera)
    return {x:(1+p.x)*width/2,y:(1-p.y)*height/2}
  }
  function resize(w,h){
    width=w;height=h
    const ratio=w/h,half=Math.max(6.63/ratio,5.427)
    const focus=V(0,1.682,-.188)
    camera.position.copy(focus).add(V(0,13.316,18.931))
    camera.lookAt(focus)
    Object.assign(camera,{left:-half*ratio,right:half*ratio,top:half,bottom:-half,near:.1,far:100})
    camera.updateProjectionMatrix();camera.updateMatrixWorld()
    const px=h/(half*2)
    markers=k.anchors.map(({id,title,position})=>({id,title,...project(position)}))
    // In a narrow viewport the same labels would cover the robots' eyes.
    // Put the three actions in the open band of sky above the meeting instead.
    if(px<64)for(const [i,p] of markers.entries()){
      p.x=w/2+[0,-1,1][i]*Math.max(74,2.727*px)
      p.y=h/2-2.814*px-(guests.length?20:0)
    }
    members=seats.map(seat=>{
      const {index,id,plate,robot,guestId}=seat
      const size=T.MathUtils.clamp(16.34/px,.283,.592)
      if(guestId)sizeGuestPlaque(plate,seat,px)
      else plate.scale.set(size*plate.userData.ratio,size,1)
      plate.quaternion.copy(camera.quaternion)
      return {id,index,name:robot.name,...(guestId?{guestId}:{}),...project(robot.position.clone().add(V(0,1.211,.178)))}
    })
    names=guests.map(({id,guestId,name,plate,retired})=>({
      id,guestId,name,retired,...project(plate.position),width:plate.scale.x*px,height:plate.scale.y*px
    }))
    scene.updateMatrixWorld(true)
  }
  function tick(t,dt){
    const clock=motion?t:0
    for(const animate of k.frames)animate(clock,motion?dt:0)
    for(const seat of seats)seat.robot.userData.tick(clock,false,activity==='working')
    hero.rotation.y=-2.817+.052*Math.sin(clock*1.347)
    hero.rotation.z=.013*Math.sin(clock*1.716)
  }
  function pick(x,y){
    if(!Number.isFinite(x)||!Number.isFinite(y)||x<0||y<0||x>width||y>height)return
    const button=markers.find(p=>hypot(x-p.x,y-p.y)<=12)
    if(button)return button.id
    const title=names.find(p=>Math.abs(p.x-x)<=p.width/2&&Math.abs(p.y-y)<=p.height/2)
    if(title)return title.id
    const face=members.find(p=>hypot(x-p.x,y-p.y)<=10)
    if(face)return face.id
    ray.setFromCamera({x:2*x/width-1,y:1-2*y/height},camera)
    return ray.intersectObjects(hitMeshes,false)[0]?.object.userData.action
  }
  function dispose(){
    for(const m of actors){
      m.removeFromParent()
      m.traverse(part=>part.geometry?.dispose())
    }
    k.dispose()
    hitMeshes.length=markers.length=members.length=names.length=0
  }
  return {scene,camera,tick,pick,resize,dispose,spots:()=>markers,seats:()=>members,guestLabels:()=>names}
}

// Coordinates are CSS pixels relative to canvas, times are seconds. The parent
// keeps the renderer, frame loop, focus, action dispatch and keyboard shortcuts.
export function createCouncil({renderer,canvas,onAction}){
  let room
  function resize(){
    room?.resize(canvas.clientWidth||1,canvas.clientHeight||1)
  }
  function leave(){
    room?.dispose()
    room=null
  }
  function enter(key,options={}){
    if(key!=='council')return false
    const next=makeRoom(options)
    leave()
    room=next
    resize()
    return true
  }
  function tick(t=0,dt=1/60){
    if(!room)return
    room.tick(t,dt)
    renderer.render(room.scene,room.camera)
  }
  function pick(x,y){
    const id=room?.pick(x,y)
    if(!id)return false
    onAction?.(id)
    return true
  }
  return {enter,resize,tick,pick,leave,dispose:leave,
    spots:()=>room?.spots()||[],seats:()=>room?.seats()||[],guestLabels:()=>room?.guestLabels()||[]}
}
