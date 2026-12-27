import * as T from 'three'
import {kit,V} from './kit.js'
import {motes} from './architecture.js'
import {home,library,studio,archive,workshop,garden,lookout} from './interiors.js'

const layouts={home,library,studio,archive,workshop,garden,lookout}

// The world owns frame scheduling, renderer configuration, CSS sizing, and navigation.
// Coordinates returned from spots() and passed to pick() are relative CSS pixels.
// Pass elapsed seconds to tick(). Calling enter again refreshes the decor and lighting.
export function createRooms({renderer,canvas,onAction}){
  const camera=new T.OrthographicCamera(),ray=new T.Raycaster()
  let room,points=[],width=1,height=1
  function resize(){
    width=canvas.clientWidth||1;height=canvas.clientHeight||1
    if(!room)return
    const ratio=width/height
    const aim=V(0,1.855,0)
    camera.position.copy(aim).add(V(6.3,10.2,14.1))
    camera.lookAt(aim)
    const half=Math.max(7.32/ratio,6.32)
    Object.assign(camera,{left:-half*ratio,right:half*ratio,top:half,bottom:-half,near:.1,far:90})
    camera.updateProjectionMatrix();camera.updateMatrixWorld()
    points=room.anchors.map(({id,title,position})=>{
      const point=position.clone().project(camera)
      return {id,title,x:(point.x+1)*width/2,y:(1-point.y)*height/2}
    })
  }
  function enter(key,options={}){
    if(!Object.hasOwn(layouts,key))return false
    leave()
    room=kit(options)
    try{
      layouts[key](room)
      motes(room)
      room.bake()
      resize()
    }catch(error){
      leave()
      throw error
    }
    return true
  }
  function tick(t=0,dt=0){
    if(!room)return
    for(const fn of room.frames)fn(t,dt)
    renderer.render(room.scene,camera)
  }
  function pick(x,y){
    if(!room||!Number.isFinite(x)||!Number.isFinite(y)||x<0||y<0||x>width||y>height)return false
    let action=points.find(p=>Math.hypot(x-p.x,y-p.y)<19)?.id
    if(!action){
      ray.setFromCamera({x:x/width*2-1,y:1-y/height*2},camera)
      const hit=ray.intersectObjects(room.scene.children,true).find(h=>h.object.isMesh&&!h.object.material.transparent)
      action=hit?.object.userData.action
    }
    if(!action)return false
    onAction?.(action);return true
  }
  function leave(){
    room?.dispose();room=null;points=[]
  }
  return {enter,leave,tick,resize,pick,spots:()=>points,dispose:leave}
}
