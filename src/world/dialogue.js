import * as T from 'three'
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import {distance,turn} from './navigation.js'

const {sin,cos,atan2,PI}=Math
const {clamp,lerp,smoothstep}=T.MathUtils
const vec=(...args)=>new T.Vector3(...args)
const arc=(from,to)=>atan2(sin(to-from),cos(to-from))

// A little porcelain thought bubble and a sealed letter. These are transient
// stage props. No question, answer or other personal data enters the scene.
function stationery(scene){
 const root=new T.Group(),dots=new T.Group(),letter=new T.Group()
 root.name='对话信笺';dots.name='构思';letter.name='回信'
 root.add(dots,letter);scene.add(root);root.visible=false
 const ink=new T.MeshStandardMaterial({color:0x205c62,roughness:.56})
 const milk=new T.MeshStandardMaterial({color:0xfff5d4,emissive:0x523a19,roughness:.48})
 const gold=new T.MeshStandardMaterial({color:0xffbc40,emissive:0x713302,roughness:.48})
 const red=new T.MeshStandardMaterial({color:0xf16449,emissive:0x651401})
 function mesh(parent,geo,material,x=0,y=0,z=0){
  const item=new T.Mesh(geo,material)
  item.position.set(x,y,z);parent.add(item);return item
 }
 function tile(parent,m,x,y,z,w,h,d,r){
  return mesh(parent,new RoundedBoxGeometry(w,h,d,2,r),m,x,y,z)
 }
 tile(dots,ink,0,0,0,.534,.256,.127,.063)
 tile(dots,milk,0,.009,.021,.503,.231,.142,.07)
 const bead=new T.SphereGeometry(.037,14,10)
 const lights=[-1,0,1].map(k=>mesh(dots,bead,k?ink:gold,k*.118,.008,.094))
 mesh(dots,bead,milk,.14,-.158,.015)
 tile(letter,gold,0,0,0,.433,.287,.068,.03)
 tile(letter,milk,0,0,.025,.414,.267,.071,.023)
 for(const side of [-1,1]){
  const fold=tile(letter,ink,.095*side,.047,.063,.216,.015,.012,.005)
  fold.rotation.z=.57*side
 }
 mesh(letter,new T.CylinderGeometry(.052,.05,.033,22),red,0,-.011,.079).rotation.x=PI/2
 mesh(letter,bead,gold,0,-.011,.099).scale.set(.41,.41,.2)
 function show(p,yaw,which,side,age,t,still,size){
  const typing=which==='working'
  root.visible=(typing||which==='reply')&&size>0
  if(!root.visible)return
  dots.visible=typing;letter.visible=!typing
  root.rotation.y=yaw
  const x=.474*side,z=.14
  root.position.set(p.x+x*cos(yaw)+z*sin(yaw),p.y+1.55+(still?0:.024*sin(t*2.9)),p.z-x*sin(yaw)+z*cos(yaw))
  root.scale.setScalar(size*(still?1:smoothstep(age,0,.24)))
  letter.rotation.set(-.12,0,side*(.105+(still?0:.042*sin(t*2.6))))
  dots.rotation.y=side*.08
  lights.forEach((b,i)=>b.position.y=.008+(still?0:.035*Math.max(0,sin(5.4*t-i*1.25))))
 }
 function dispose(){
  const resources=new Set([ink,milk,gold,red])
  root.traverse(o=>{if(o.geometry)resources.add(o.geometry)})
  root.removeFromParent();resources.forEach(r=>r.dispose())
 }
 return {show,hide:()=>{root.visible=false},dispose}
}

// Keep the exploration cameras, routes, zoom, work state and party intact.
// Both lenses below support an off-centre frustum. The bubble simply takes up
// the bottom of the image, so no character needs to move to find their mark.
export function createDialogue(world,island,hero){
 const flat=new T.OrthographicCamera(),eye=new T.PerspectiveCamera()
 const props=stationery(world)
 const fill=new T.AmbientLight(0xffd7b4,0)
 fill.visible=false;world.add(fill)
 // Keep small flying silhouettes out of the speaker's face in a close shot.
 const airborne=island.root.children.filter(m=>m.isInstancedMesh&&!m.frustumCulled)
 // Trim only scenery between the lens and the lane. Cutting the entire
 // camera frustum here would also remove the grass beneath the portrait.
 const scenery=new Map(),lane=new T.Plane(),planes=[lane]
 island.root.traverse(m=>{
  if(m.isInstancedMesh&&m.frustumCulled)scenery.set(m.material,m.material.clippingPlanes)
 })
 let actor=null,outgoing=null,phase='listen',cover=.48,shown=.48,pose=null,from=null,stage=null,elapsed=0,age=0
 function set(next,action,area){
  if(Number.isFinite(area))cover=clamp(area,0,.8)
  if(actor!==next){
   if(!actor)shown=cover
   outgoing=actor
   actor=next;from=pose;elapsed=age=0;props.hide()
   if(actor){
    const p=actor.m.position,h=hero.position,dist=distance(p,h)
    const pair=dist>=1.13&&dist<=2.16
    // Look in from the lane, using the cottage as a backdrop. When the
    // traveller is close, turn broadside to the line between the two feet.
    const inward=atan2(island.center.x-p.x,island.center.z-p.z)
    let yaw=inward,side=-1
    if(pair){
     yaw=atan2(h.x-p.x,h.z-p.z)-PI/2
     if(cos(yaw-inward)<0){yaw+=PI;side=1}
    }
    stage={yaw,side,pair,dist}
   }
  }
  if(action!==phase){phase=action;age=0}
 }
 function clear(){actor=outgoing=pose=stage=from=null;props.hide();fill.visible=false}
 function rest(dt,t,still,working){
  const {yaw,pair,side}=stage,m=actor.m
  const turnTo=(a,b)=>still?b:turn(a,b,dt)
  if(pair)hero.rotation.y=turnTo(hero.rotation.y,yaw+side*1.03)
  m.rotation.y=turnTo(m.rotation.y,yaw-(pair?side*.23:0))
  const busy=working||phase==='working'
  const wave=busy||still||phase!=='listen'?0:.77*smoothstep(elapsed,.18,.65)*(1-smoothstep(elapsed,1.42,2.08))
  m.userData.tick(still?0:t,0,busy,wave)
 }
 function normal(camera){
  const forward=camera.getWorldDirection(vec()),flat=camera.isOrthographicCamera
  const depth=flat?Math.hypot(30,27):3
  return {target:camera.position.clone().addScaledVector(forward,depth),yaw:atan2(-forward.x,-forward.z),
   pitch:Math.asin(clamp(-forward.y,-1,1)),half:flat?camera.top:depth*Math.tan(camera.fov*PI/360),
   depth,offset:0,close:0}
 }
 function portrait(aspect,ortho){
  const {yaw,pair,dist}=stage,p=actor.m.position
  const target=p.clone()
  if(pair)target.lerp(hero.position,.5)
  target.y=island.groundY(p)+(pair?1.02:.81)
  const half=.5*Math.max((pair?2.55:2.1)/(1-shown),(pair?dist+1.93:1.92)/aspect)
  return {target,yaw,pitch:.212,half,depth:ortho?24:6.8,offset:shown,close:1}
 }
 function draw(renderer,base,people,dt,t,still,aspect){
  elapsed+=dt;age+=dt
  const regular=normal(base)
  from??=regular
  shown=still||Math.abs(cover-shown)<.0001?cover:lerp(shown,cover,1-Math.exp(-dt*17))
  const destination=actor?portrait(aspect,base.isOrthographicCamera):regular
  const k=still?1:smoothstep(elapsed,0,actor?.72:.55)
  if(!actor&&k===1){clear();renderer.render(world,base);return}
  const mix=key=>lerp(from[key],destination[key],k)
  const target=from.target.clone().lerp(destination.target,k)
  const yaw=from.yaw+arc(from.yaw,destination.yaw)*k
  const pitch=mix('pitch'),depth=mix('depth'),offset=mix('offset'),close=mix('close')
  const half=mix('half')+sin(k*PI)*Math.min(2,from.target.distanceTo(destination.target)*.21)
  pose={target,yaw,pitch,half,depth,offset,close}
  const cam=base.isOrthographicCamera?flat:eye
  cam.position.copy(target).addScaledVector(vec(sin(yaw)*cos(pitch),sin(pitch),cos(yaw)*cos(pitch)),depth)
  cam.lookAt(target)
  cam.near=base.near
  cam.far=base.far
  if(cam===flat){
   cam.top=half*(1-offset);cam.bottom=cam.top-2*half
   cam.left=-half*aspect;cam.right=half*aspect
  }else{
   cam.fov=2*Math.atan(half/depth)*180/PI
   cam.setViewOffset(aspect,1,0,offset/2,aspect,1)
  }
  cam.updateProjectionMatrix();cam.updateMatrixWorld()
  const view=actor||outgoing
  if(view)island.focus(view.m.position)
  if(actor)props.show(actor.m.position,stage.yaw,phase,stage.side,age,t,still,smoothstep(k,.57,.93))
  fill.visible=island.state.night
  fill.intensity=.71*close
  const hidden=[]
  const heroVisible=hero.visible
  if(view&&close>.81){
   const hide=m=>{if(m.visible){m.visible=false;hidden.push(m)}}
   for(const person of people)if(person!==view&&(person!==outgoing||k>.95))hide(person.m)
   for(const m of airborne)hide(m)
   if(!stage.pair)hide(hero)
   else hero.visible=true
  }
  const local=renderer.localClippingEnabled
  lane.normal.set(-sin(yaw),0,-cos(yaw))
  lane.constant=1.75+25*(1-close)-lane.normal.dot(target)
  for(const m of scenery.keys())m.clippingPlanes=planes
  renderer.localClippingEnabled=true
  try{renderer.render(world,cam)}
  finally{
   renderer.localClippingEnabled=local
   for(const [m,saved] of scenery)m.clippingPlanes=saved
   hidden.forEach(m=>m.visible=true);hero.visible=heroVisible
  }
 }
 function dispose(){props.dispose();fill.removeFromParent()}
 return {set,clear,rest,draw,dispose,
  get target(){return actor},get visible(){return !!(actor||pose)}}
}
