// Portable 3D adapter. Only accepts a projected shore. No host code, storage,
// credentials, owners' contents, model or actions are bundled with it.
import {WebGLRenderer} from 'three'
import {createVoyage} from '../voyage/voyage.js'

export function createViewer(canvas,onSelect,{motion=true}={}){
  const renderer=new WebGLRenderer({canvas,antialias:true,alpha:false})
  // Three attaches per-renderer dispose listeners to each material. Keep
  // this palette for the life of this viewer, including district changes.
  const travellerMaterials=new Map()
  const sea=createVoyage({renderer,canvas,travellerMaterials,onAction:id=>{
    if(id.startsWith('plot:'))onSelect?.(id.slice(5))
  }})
  let mounted=false,closed=false,clock=0
  function resize(){
    const w=canvas.clientWidth||1,h=canvas.clientHeight||1
    renderer.setPixelRatio(Math.min(1.8,window.devicePixelRatio||1,Math.sqrt(1900000/(w*h))))
    renderer.setSize(w,h,false)
    sea.resize()
  }
  function show(island){
    if(closed)throw new Error('视图已关闭')
    const opts={island,motion,preview:true,night:island.biome==='night'}
    const ok=mounted?sea.update(opts):sea.enter('frontier',opts)
    if(!ok)throw new TypeError('需要已经投影到单个片区的场景')
    mounted=true
    sea.tick(clock,0)
  }
  function tick(dt){
    if(closed||!mounted)return
    const step=Math.min(.07,Math.max(0,dt))
    clock+=step
    sea.tick(clock,step)
  }
  function dispose(){
    if(closed)return
    closed=true
    sea.dispose()
    for(const material of travellerMaterials.values())material.dispose()
    travellerMaterials.clear()
    renderer.dispose()
  }
  resize()
  return {show,tick,resize,dispose,
    positions:()=>sea.spots().map(({x,y,id})=>({x,y,slot:id.slice(5)})),
    pick:(x,y)=>!closed&&sea.pick(x,y),
    steer:(forward,side,dt)=>!closed&&sea.steer(forward,side,dt)}
}
