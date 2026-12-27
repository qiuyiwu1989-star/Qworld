import * as T from 'three'
import {V,group,instances,palette,seasons,homes,sin,cos} from './model.js'
import {terrain,rim,walkable,groundY} from './terrain.js'
import {garden} from './garden.js'
import {houses as cottages} from './houses.js'
import {atmosphere} from './air.js'
import {waters} from './water.js'

const sites=[
  [-8,4,0x3284c2],[-6.8,-2.1,0xe76536],[2.55,-6.5,0x7064c5],
  [-2.55,-6.5,0x279a82],[6.8,-2.1,0xd44b50],[8,4,0xe59e25]
]
export function createIsland({world,folks,renderer}){
  // The prototype used tuples. The live roster supplies named records.
  folks=folks.map((f,i)=>Array.isArray(f)?f:[f.name,f.role,f.home,...sites[i]])
  const root=group(world);root.name='风铃岛'
  const raw=new T.Group(),wind=new T.Group()
  const state={night:false,season:'summer',weather:'clear',decor:'mint'}
  const center=V(0,0,1.2),hubs=[],obstacles=[],paths=[]
  for(let [i,[,,,x,z]] of folks.entries()){
    const a=Math.atan2(-x,1.2-z),d=i===2||i===3?2.63:3.16
    hubs.push(V(x+sin(a)*d,.055,z+cos(a)*d))
    paths.push([x,z]);obstacles.push([x,z,1.86])
  }
  paths.push([0,10.92])
  const {houses,pickHouse,homeAnchor,homeDoor}=cottages(raw,root,folks)
  const dock=V(0,.17,14.9)
  obstacles.push([houses[6].x,houses[6].z,1.298])
  garden(raw,wind,paths,obstacles)
  const paint=terrain(root,paths,obstacles)
  const air=atmosphere(root,renderer,houses)
  const water=waters(root)
  const player={value:new T.Vector4(0,0,0,0)}
  const buildings=instances(raw,group(root),{focus:player})
  const waving=instances(wind,group(root),{wind:{value:air.wind},focus:player})
  function refresh(repaint){
    const pal=palette(state)
    if(repaint)paint(pal)
    buildings(pal);waving(pal)
    air.update(state);water.update(state)
  }
  refresh(true)
  function night(on){
    if(state.night===!!on)return
    state.night=!!on;refresh(false)
  }
  function season(key){
    if(!seasons.includes(key)||key===state.season)return
    state.season=key;refresh(true)
  }
  function weather(key){
    if(!['clear','cloudy','rain','snow'].includes(key)||key===state.weather)return
    state.weather=key;refresh(false)
  }
  function decor(key){
    if(!Object.hasOwn(homes,key)||key===state.decor)return
    state.decor=key;buildings(palette(state))
  }
  function focus(p){
    if(p)player.value.set(p.x,p.y+1,p.z,1)
    else player.value.set(0,0,0,0)
  }
  function free(p){
    if(!walkable(p))return false
    for(const [x,z,r] of obstacles)if((p.x-x)**2+(p.z-z)**2<r*r)return false
    for(const house of houses){
      const dx=p.x-house.x,dz=p.z-house.z
      const s=sin(house.yaw),c=cos(house.yaw)
      const scale=house.i===6?.746:1
      if(Math.abs(dx*c-dz*s)<1.74*scale&&Math.abs(dx*s+dz*c)<1.46*scale)return false
    }
    return true
  }
  function tick(t,dt){
    water.tick(t);air.tick(t,state)
  }
  function dispose(){
    root.removeFromParent()
    const resources=new Set()
    root.traverse(o=>{
      if(o.geometry)resources.add(o.geometry)
      if(o.material){resources.add(o.material);if(o.material.map)resources.add(o.material.map)}
      if(o.isInstancedMesh)resources.add(o)
      if(o.shadow)resources.add(o.shadow)
    })
    resources.forEach(r=>r.dispose())
  }
  return {
    root,hubs,center,obstacles,walkable,free,rim,groundY,pickHouse,houses,state,
    homeAnchor,homeDoor,dock,boatAnchor:water.boatAnchor,pickBoat:water.pickBoat,
    night,season,weather,decor,focus,tick,dispose
  }
}
