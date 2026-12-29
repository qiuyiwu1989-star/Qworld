import {shadows} from './batches.js'
import * as T from 'three'
import {kit,V,pi} from '../rooms/kit.js'
import {traveller} from '../world/traveller.js'
import {navigation,turn,travel} from '../world/navigation.js'
import {dinghy,shore} from './shore.js'
import {vegetation} from './flora.js'
import {buildPlaces} from './places.js'
import {memoryIsle} from './memories.js'

const {sin,hypot}=Math
const boarding=2.5
const schedules={
  reading:{
    phase:0,plots:[[-.418,-2.713],[-4.449,1.108],[4.302,.132]],
    labels:[['library','图书灯塔'],['meet','读书会'],['diary','写日记']]
  },
  makers:{
    phase:2.285,plots:[[-.314,-2.844],[-4.355,.569],[4.22,.696]],
    labels:[['skills','风车工坊'],['compose','开委托'],['exhibits','成果展']]
  },
  memories:{
    phase:4.41,plots:[[-4.348,.817],[4.37,.466],[.068,-2.849]],
    labels:[['timeline','旅行相册'],['memory','琥珀记忆树'],['progress','星空天文台']]
  }
}
function smooth(from,to,v){
  const t=Math.min(1,Math.max(0,(v-from)/(to-from)))
  return t*t*(3-2*t)
}
function port(key,options,resume,extension,travellerMaterials){
  const custom=key==='frontier'?extension:null,obstacles=[]
  const k=kit(custom&&options.island.biome==='night'?{...options,night:true}:options)
  let coast,places,layout,mount
  if(custom)({coast,places,layout,mount}=custom.frontier(k,obstacles))
  else{
    const plan=schedules[key],makers=key==='makers'
    coast=shore(k,plan.phase,plan.plots,key==='memories')
    places=plan.labels.map(([id,title])=>({id,title}))
    if(key==='memories')memoryIsle(k,coast,plan.plots,places,obstacles)
    else{
      buildPlaces(k,makers,plan.plots,places,obstacles)
      vegetation(k,coast,makers,plan.plots,obstacles)
    }
  }
  const boat=dinghy(k)
  const free=p=>coast.inside(p)&&!obstacles.some(([x,z,r])=>(p.x-x)**2+(p.z-z)**2<r*r)
  shadows(k.scene)
  k.bake()
  const buildings=mount?.()
  const {hero,feet}=traveller(k.scene,travellerMaterials);hero.name='风铃岛来客'
  const circle=new T.Mesh(new T.RingGeometry(.231,.322,32),new T.MeshBasicMaterial({color:0xfff8bd}))
  circle.rotation.x=-pi/2;circle.visible=false;k.scene.add(circle)
  const shade=new T.Mesh(new T.CircleGeometry(.466,26),new T.MeshBasicMaterial({
    color:0x523623,opacity:.247,transparent:true,depthWrite:false
  }))
  shade.rotation.x=-pi/2;k.scene.add(shade)
  const motion=options.motion!==false,heading={value:0},pos=hero.position
  // A private host factory is only supplied by the owner's 3D view.
  // Visiting windows have no access to the roster or the owner's atlas.
  const welcome=()=>custom&&options.welcomeHosts?options.welcomeHosts({scene:k.scene,layout,coast,obstacles,hero,motion}):null
  let hosts=welcome(),route=navigation(free,.274)
  let timer=motion&&!(custom&&options.preview)?(resume?.timer??0):boarding,walk=0,stride=0,steps=[],last=-1,input=V(),manual=0
  const ray=new T.Raycaster(),ground=new T.Plane(V(0,1,0),0)
  const camera=new T.OrthographicCamera(),focus=V()
  let points=[],width=1,height=1,half=1
  const pickable=[]
  function targets(){
    pickable.length=0
    k.scene.traverse(obj=>{if(obj.isMesh&&obj.userData.action&&!obj.material.transparent)pickable.push(obj)})
  }
  targets()
  function lens(){
    const q=smooth(.086,2.217,timer)
    const aspect=width/height
    const view=half*(.476+.524*q)
    focus.set(boat.position.x*(1-q),.583,boat.position.z*(1-q)+q*1.252)
    camera.position.copy(focus).add(V(0,33.488,42.2556))
    camera.lookAt(focus)
    Object.assign(camera,{left:-view*aspect,right:view*aspect,top:view,bottom:-view,near:.065,far:160})
    camera.updateProjectionMatrix();camera.updateMatrixWorld()
    if(timer>=boarding)points=k.anchors.map(({id,title,position})=>{
      const a=position.clone().project(camera)
      return {id,title,x:(1+a.x)*width/2,y:(1-a.y)*height/2}
    })
  }
  function resize(w,h){
    width=w;height=h
    half=Math.max(10.465*h/w,8.537)
    lens()
  }
  function arrive(t){
    const f=1-smooth(0,1.686,timer)
    boat.position.set(2.988+f*5.72,-.441+.044*sin(t*1.73),8.954+f*5.179)
    boat.rotation.y=-.624*f
    boat.rotation.z=.036*sin(t*1.26)
    boat.rotation.x=.046*sin(t*.89)
    const hop=smooth(1.51,2.087,timer),step=smooth(2.087,boarding,timer)
    const start=V(-.876,.704,.199).applyQuaternion(boat.quaternion).add(boat.position)
    pos.copy(start).lerp(V(0,.151,8.869),hop)
    pos.y+=.617*sin(pi*hop)
    pos.z-=1.382*step
    hero.rotation.y=-1.227-1.916*hop-.001
    feet.forEach((f,i)=>f.rotation.x=motion?.512*sin(i*pi+step*2*pi)*sin(step*pi):0)
    heading.value=hero.rotation.y
    lens()
  }
  function pick(x,y){
    if(timer<boarding||!Number.isFinite(x)||!Number.isFinite(y)||x<0||y<0||x>width||y>height)return false
    const spot=points.find(p=>hypot(x-p.x,y-p.y)<19)
    if(spot)return spot.id
    ray.setFromCamera({x:x/width*2-1,y:1-y/height*2},camera)
    const hit=ray.intersectObjects(pickable,false)[0]
    if(hit)return hit.object.userData.action
    const dst=ray.ray.intersectPlane(ground,V())
    if(!dst||!coast.inside(dst))return false
    steps=route(pos,dst)
    if(!steps.length)return false
    const end=steps.at(-1)
    circle.position.set(end.x,coast.height(end)+.039,end.z);circle.visible=true
    return true
  }
  function steer(forward,right,dt){
    if(timer<boarding||(!forward&&!right)||![forward,right,dt].every(Number.isFinite)||dt<=0)return false
    steps=[];circle.visible=false
    input.set(right,0,-forward).normalize();manual=Math.min(.1,dt)
    return true
  }
  function walkAround(t,dt){
    let moved=0
    if(manual>0){
      const delta=input.multiplyScalar(4.8*manual),next=pos.clone().add(delta)
      if(free(next)){pos.copy(next);moved=delta.length()}
      else for(const d of ['x','z']){
        const candidate=pos.clone();candidate[d]+=delta[d]
        if(free(candidate)){pos.copy(candidate);moved+=Math.abs(delta[d])}
      }
      heading.value=Math.atan2(delta.x,delta.z)
      manual=0
    }else if(steps.length)moved=travel(pos,steps,5.2*dt,heading)
    if(!steps.length)circle.visible=false
    hero.rotation.y=motion?turn(hero.rotation.y,heading.value,dt):heading.value
    walk+=((moved>.0001?1:0)-walk)*(1-Math.exp(-dt*14))
    stride+=moved*2.36
    pos.y=coast.height(pos)+(motion?Math.abs(sin(stride))*.065*walk+.008*sin(t*2.8):0)
    feet.forEach((f,i)=>f.rotation.x=motion?sin(stride+i*pi)*.62*walk:0)
  }
  function tick(t,dt){
    const clock=motion?t:0
    const elapsed=last<0?dt:Math.max(dt,t-last)
    last=t
    if(timer<boarding){
      timer=Math.min(boarding,timer+elapsed)
      arrive(clock)
    }else{
      boat.position.y=-.441+.044*sin(clock*1.73)
      boat.rotation.z=.036*sin(clock*1.26);boat.rotation.x=.046*sin(clock*.89)
      walkAround(clock,Math.min(.1,dt))
    }
    shade.visible=timer>=2.087
    shade.position.set(pos.x,coast.height(pos)+.026,pos.z)
    for(const fn of k.frames)fn(clock,dt)
    hosts?.tick(clock,dt)
  }
  function dispose(){
    // The application or viewer owns the traveller's palette across shores.
    // Only the mesh geometries belong to this traveller instance.
    hosts?.dispose()
    buildings?.dispose()
    hero.removeFromParent()
    hero.traverse(m=>m.geometry?.dispose())
    k.dispose();steps=[];points=[];pickable.length=0
  }
  function save(){
    return {timer,position:pos.clone(),yaw:hero.rotation.y,heading:heading.value,
      stride,walk,steps:[...steps],destination:circle.position.clone(),last}
  }
  function reroute(){
    if(!steps.length)return
    // A changed doorstep can invalidate a path partway through a walk.
    const end=steps.at(-1)
    steps=free(end)?route(pos,end):[]
    circle.visible=!!steps.length
  }
  function patch(next){
    if(!buildings||options.night!==next.night||options.decor!==next.decor||
      options.motion!==next.motion||timer<boarding&&next.preview)return false
    const delta=buildings.patch(next.island)
    if(!delta)return false
    const rehost=delta.hosts||options.welcomeHosts!==next.welcomeHosts
    Object.assign(options,next)
    if(rehost){
      hosts?.dispose()
      hosts=welcome()
      route=navigation(free,.274)
      reroute()
    }
    if(rehost||delta.replaced){
      k.scene.updateMatrixWorld(true)
      targets()
    }
    return true
  }
  arrive(motion&&resume?.last>0?resume.last:0)
  if(resume?.timer>=boarding&&(!custom||free(resume.position))){
    pos.copy(resume.position);hero.rotation.y=resume.yaw
    heading.value=resume.heading;stride=resume.stride;walk=resume.walk
    steps=resume.steps
    if(custom)reroute()
    circle.visible=!!steps.length;circle.position.copy(resume.destination)
  }
  return {key,options,camera,scene:k.scene,save,tick,pick,resize,dispose,steer,patch,spots:()=>points,places:()=>places}
}

// Fixed routes are all a visitor ever receives. A separate owner entry imports
// the optional Qworld adapter and its rendering code.
export function createVoyage({renderer,canvas,onAction,travellerMaterials},extension){
  let current
  function resize(){
    current?.resize(canvas.clientWidth||1,canvas.clientHeight||1)
  }
  function leave(){
    current?.dispose();current=null
  }
  function enter(key,options={}){
    if(key==='frontier'){
      const island=extension?.snapshot(options.island)
      if(!island)return false
      options={...options,island}
    }else if(!Object.hasOwn(schedules,key))return false
    leave()
    current=port(key,{...options},null,extension,travellerMaterials)
    resize()
    return true
  }
  // Refresh the environment without restarting the voyage or losing the destination.
  function update(changes={}){
    if(!current)return false
    if(Object.keys(changes).every(key=>changes[key]===current.options[key]))return true
    const previous=current,options={...previous.options,...changes}
    if(previous.key==='frontier'&&Object.hasOwn(changes,'island')){
      options.island=extension.snapshot(changes.island)
      if(!options.island)return false
    }
    const before=previous.options.island,after=options.island
    const sameIsland=previous.key!=='frontier'||(before.id===after.id&&before.seed===after.seed)
    if(sameIsland&&previous.patch(options)){
      resize()
      return true
    }
    current=port(previous.key,options,sameIsland?previous.save():undefined,extension,travellerMaterials)
    previous.dispose()
    resize()
    return true
  }
  function tick(t=0,dt=1/60){
    if(!current)return
    current.tick(t,Math.max(0,dt))
    renderer.render(current.scene,current.camera)
  }
  function pick(x,y){
    const hit=current?.pick(x,y)
    if(typeof hit==='string')onAction?.(hit)
    return !!hit
  }
  return {enter,update,leave,resize,tick,pick,dispose:leave,
    steer:(forward,right,dt=1/60)=>current?.steer(forward,right,dt)??false,
    spots:()=>current?.spots()||[],places:()=>current?.places()||[]}
}
