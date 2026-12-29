import {roster} from '../shared/catalog.js'
import {seatPlan} from '../council/seats.js'
import {journal} from '../council/guest.js'
import {kit} from '../rooms/kit.js'
import {placeMarks} from './navigation.js'
import {responsibility} from './routines.js'

function activeGuest(s,id){
  return typeof id==='string'&&id.startsWith('guest-')&&id.length>6&&
    s.guests?.find(g=>g.id===id&&g.status==='active'&&typeof g.name==='string'&&g.name.trim())
}

// A gathering keeps the original numeric resident indices. A guest never
// borrows that index in public state, even if it shares a council chair.
export function plazaParty(ids,s,refresh=false){
  const result=[]
  for(const key of Array.isArray(ids)?ids:[]){
    const i=Number.isInteger(key)?key:roster.findIndex(r=>r.id===key)
    const member=roster[i]?i:key
    if(!roster[i]&&(!activeGuest(s,key)||refresh&&!s.settings.team.includes(key)))continue
    if(!result.includes(member))result.push(member)
    if(result.length===6)break
  }
  return result
}

export function plazaPositions(party,s){
  const visitors=[]
  for(const [order,key] of party.entries()){
    const role=activeGuest(s,key)
    if(role)visitors.push({id:key,name:role.name,order})
  }
  if(!visitors.length)return []
  return seatPlan(party.filter(Number.isInteger),visitors)
    .map((seat,order)=>({...seat,order})).filter(seat=>seat.guestId)
}

export function meetingSpot(center,order,count){
  const a=(order+.5)*Math.PI*2/count
  return center.clone().set(center.x+Math.sin(a)*2.56,.055,center.z+Math.cos(a)*2.56)
}

// A second ring of visitors can double the number of labels on the island.
// Keep the inner ring in invitation order and let its labels lean into the gaps
// between people, leaving the original outward direction for the other homes.
export function plazaMarks(items,avoid,w,h,dt,origin,party){
  const invited=[],others=[]
  let moving=false
  for(const p of items){
    const order=party.indexOf(p.item.i)
    if(order<0)others.push(p)
    else invited[order]=p
    if(!p.face)continue
    const x=p.ax-origin.x,y=(p.ay-origin.y)/.669,r=Math.max(1,Math.hypot(x,y))
    p.around=true
    if(order>=0){
      // Cap the sideways offset in screen space. A fixed angle at desktop
      // zoom can pull a name across its neighbours as the camera turns.
      const a=Math.atan2(y,x)-Math.min(Math.PI/10,10/r)
      const radius=1.2*r+62
      p.dx=radius*Math.cos(a)-x
      p.dy=.669*radius*Math.sin(a)+p.face.y-p.ay-.669*y+p.height/2
    }else{
      p.dx=44*x/r
      p.dy=45*y/r+p.height/2
    }
    if(order>=0&&p.last&&Math.hypot(p.ax-p.last.ax,p.ay-p.last.ay)>.03)moving=true
  }
  // Let the previous free slot travel with its role during a turn. At rest,
  // leave the pointer target alone unless another object actually gets in.
  placeMarks([...invited.filter(Boolean),...others],avoid,w,h,moving?dt*.03:0)
}

export function plazaGuests({world,island,labels,paths,label,tether,shadow,select}){
  const visitors=[]
  let key='',tools
  function clear(){
    for(const {m,b,line} of visitors){
      b.onclick=null;b.onpointerdown=null;b.remove();line.dispose()
      // Return each rig to its owning kit so its geometry, private materials
      // and shadow are released without touching the resident robots.
      tools.scene.add(m)
    }
    tools?.dispose()
    tools=undefined;visitors.length=0;key=''
  }
  function sync(party,s){
    const seats=plazaPositions(party,s)
    const next=seats.length?JSON.stringify([party.length,seats]):''
    if(key===next)return false
    clear()
    if(!next)return true
    key=next
    tools=kit({})
    for(const seat of seats){
      const {guestId:id,name,order,coat}=seat
      const m=journal(tools,seat)
      m.name=name;m.scale.setScalar(.85)
      m.position.copy(meetingSpot(island.center,order,party.length))
      m.position.y=island.groundY(m.position)
      shadow(m);world.add(m);m.updateMatrixWorld(true)
      const b=label(labels,name,()=>select(id),'plaza-guest')
      b.dataset.plazaGuest=id
      b.title='拜访 '+name;b.setAttribute('aria-label','拜访'+name)
      b.onpointerdown=e=>{if(e.button===0)b.setPointerCapture?.(e.pointerId)}
      const color='#'+coat.toString(16).padStart(6,'0')
      const icon=document.createElement('i'),caption=document.createElement('bdi'),status=document.createElement('span')
      icon.style.cssText='width:10px;height:12px;flex-shrink:0;border-radius:2px;clip-path:polygon(0 0,65% 0,100% 30%,100% 100%,0 100%);background:'+color
      caption.textContent=name
      caption.style.cssText='overflow:hidden;text-overflow:ellipsis;min-width:0'
      b.style.color='#402851';b.style.border='1.5px solid '+color
      b.replaceChildren(icon,caption,status)
      visitors.push({id,i:id,name,status,b,m,line:tether(paths,id,color)})
    }
    return true
  }
  // A visiting journal has its own stable identity. Its badge follows the
  // same assignment evidence as a resident, even outside the saved team.
  function updateWork(live){
    for(const guest of visitors){
      const {badge,busy}=responsibility(live,guest.id)
      guest.busy=busy
      if(guest.badge===badge)continue
      guest.badge=badge
      const label=guest.name+(badge?' · '+badge:'')
      guest.b.title='拜访 '+label
      guest.b.setAttribute('aria-label','拜访'+label)
      guest.b.classList.toggle('hasWork',!!badge)
      guest.b.classList.toggle('working',busy)
      guest.status.textContent=badge
    }
  }
  function face(camera,t,first){
    for(const {m,busy} of visitors){
      const dx=camera.position.x-m.position.x,dz=camera.position.z-m.position.z
      const toward=Math.atan2(dx,dz)
      const inward=Math.atan2(island.center.x-m.position.x,island.center.z-m.position.z)
      m.rotation.y=toward+(first?0:.43*Math.sin(inward-toward))
      m.userData.tick(t,false,!!busy)
    }
  }
  return {visitors,sync,face,clear,updateWork}
}
