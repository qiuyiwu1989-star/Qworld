import * as T from 'three'
import {group,tau,gold,chalk,cream,walnut,navy} from '../rooms/kit.js'
import {rigid} from './batches.js'
import {shape} from '../../Qworld/terrain.js'
import {stream} from './frontier-land.js'

const {sin,cos}=Math
const sides=[-1,1]

// Independent seeds let the owner hang a garland without replanting a flower.
function meadow(k,parent,plan,coast){
  const rand=stream(plan.seed+571)
  const petals=[chalk,0xff665f,0xffcb35,0xb39bff,0xff9cc6]
  for(const d of sides)for(let j=0;j<4;j++){
    const x0=1.944+j*1.02+rand()*.25,z0=3.95+rand()*.57-j*.102
    if(coast.tidal(d*x0,z0)<-.082)k.shade(parent,d*x0,.01,z0,1.42,1.04,.223,0x174333)
    for(let i=0;i<6;i++){
      const a=i*2.4,r=.229*Math.sqrt(i)
      const x=d*(x0+sin(a)*r),z=z0+cos(a)*r
      if(z<3.37||coast.tidal(x,z)>-.082||Math.hypot(x-1.398*d,z-4.923)<.438)continue
      const stem=group(parent,x,0,z,rand()*.5-.25)
      const h=.262+.151*rand()
      k.tube(stem,0x257657,0,h*.5,0,.021,h,.029,5)
      for(const s of sides)
        k.oval(stem,s>0?0x67b854:0x23895f,s*.091,.128,0,.146,.064,.101,5).rotation.z=s*.551
      const head=group(stem,0,h,0),color=petals[(j+(i%3===0?1:i===1?2:0))%petals.length]
      head.rotation.x=-.41-rand()*.446
      head.rotation.z=rand()*tau
      head.scale.setScalar(.755+rand()*.404)
      for(let m=0;m<5;m++){
        const b=m*tau/5
        k.oval(head,color,.121*sin(b),.121*cos(b),0,.071,.104,.041,5).rotation.z=-b
      }
      k.oval(head,color===0xffcb35?0xaf5534:gold,0,0,.027,.086,.086,.057,6)
    }
  }
}

// Two short spans per side follow the actual sand shelf, outside the walking
// polygon. A single cord carries both kinds of ornament when both are chosen.
function garland(k,parent,plan,lights,bunting){
  const bulbs=[],colors=[0xff6657,0xffce4e,0x43d8bb,0x62baff,0xff91bc]
  const cloth=bunting&&colors.map(c=>new T.MeshStandardMaterial({color:new T.Color(c).multiplyScalar(k.night?2.73:1.14)}))
  for(const d of sides){
    let prev
    for(let i=0;i<3;i++){
      const a=d*(.181+i*.281),r=shape(a,plan.phase,plan.edge)+.063
      const x=8.46*r*sin(a),z=6.67*r*cos(a),y=i===1?1.21:1.06
      k.tube(parent,walnut,x,(y-.336)/2,z,.048,y+.336,.068,7)
      k.tube(parent,navy,x,-.113,z,.085,.342,.121,7)
      k.tube(parent,cream,x,y,z,.068,.102,.068,7)
      k.oval(parent,gold,x,y+.101,z,.091,.098,.091,7)
      if(prev){
        const at=t=>[prev.x+(x-prev.x)*t,prev.y+(y-prev.y)*t-1.262*t*(1-t),prev.z+(z-prev.z)*t]
        k.bend(parent,walnut,.018,at(0),at(.25),at(.5),at(.75),at(1))
        const n=Math.max(3,Math.round(Math.abs(prev.x-x)/.536))
        if(bunting)for(let j=0;j<n;j++){
          const t=(j+.5)/n,[u,v,w]=at(t)
          const vertices=[...at(t-d*.351/n),u+.024,v-.407,w+.137,...at(t+d*.351/n)]
          const pennant=new T.BufferGeometry()
          pennant.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
          pennant.setAttribute('uv',new T.Float32BufferAttribute([0,1,.5,0,1,1],2))
          pennant.computeVertexNormals()
          k.mesh(parent,cloth[(j+i*3+(d<0?0:2))%cloth.length],pennant,0,0,0)
        }
        if(lights)for(let j=1;j<n;j++){
          const [u,v,w]=at(j/n)
          k.tube(parent,navy,u,v-.041,w,.029,.106,.038,6)
          bulbs.push([u,v-.176,w,.459])
        }
      }
      prev={x,y,z}
    }
  }
  if(lights)glow(k,parent,bulbs,false)
}

function fireflies(k,parent,plan){
  const rand=stream(plan.seed+731),swarm=[]
  for(const d of sides)for(let i=0;i<12;i++){
    const near=i<8
    const x=d*(near?1.792+i*.718+rand()*.331:4.655+rand()*2.831)
    const z=near?3.995+rand()*1.196:-2.96+rand()*2.375
    swarm.push([x,near?.739+rand()*.577:2.273+rand()*1.152,z,.326+rand()*.197,rand()*tau])
  }
  glow(k,parent,swarm,true)
}

// A single transparent quad batch per light field. Keep a bright centre and
// amber falloff even in daylight, with no extra point lights or shadow passes.
function glow(k,parent,samples,flying){
  const map=k.texture(96,96,g=>{
    const fill=g.createRadialGradient(48,48,0,48,48,48)
    fill.addColorStop(0,'#ffffff')
    fill.addColorStop(flying?.083:.167,'#fffac2')
    fill.addColorStop(flying?.136:.214,flying?'#fff34b':'#ffbe38')
    fill.addColorStop(flying?.156:.236,'rgba(255,171,23,.62)')
    fill.addColorStop(.482,'rgba(255,191,44,.26)')
    fill.addColorStop(1,'rgba(255,191,44,0)')
    g.fillStyle=fill;g.fillRect(0,0,96,96)
  })
  const geo=new T.BufferGeometry(),pos=new T.BufferAttribute(new Float32Array(samples.length*12),3)
  const uv=[],idx=[]
  for(let i=0;i<samples.length*4;i+=4){
    idx.push(i,i+1,i+2,i,i+2,i+3)
    uv.push(0,0,1,0,1,1,0,1)
  }
  geo.setAttribute('position',pos);geo.setIndex(idx)
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  const mat=new T.MeshBasicMaterial({map,transparent:true,depthWrite:false})
  const mesh=k.mesh(parent,mat,geo,0,0,0)
  mesh.name=flying?'萤火虫':'暖色串灯'
  mesh.frustumCulled=false
  function pose(t){
    for(let i=0;i<samples.length;i++){
      let [x,y,z,s,a]=samples[i]
      if(flying){
        x+=.206*sin(t*.738+a)
        y+=.184*cos(t*.982+2*a)
        z+=.127*sin(t*.526+a)
        s*=.885+.198*cos(t*1.803+a)
      }
      // Billboard axes of the fixed island camera.
      const h=s*.784,w=s*.621
      pos.setXYZ(4*i,x-s,y-h,z+w)
      pos.setXYZ(4*i+1,x+s,y-h,z+w)
      pos.setXYZ(4*i+2,x+s,y+h,z-w)
      pos.setXYZ(4*i+3,x-s,y+h,z-w)
    }
    pos.needsUpdate=true
  }
  pose(0)
  if(flying&&k.opts.motion!==false)k.animate(mesh,pose)
}

export function frontierDetails(k,plan,coast){
  if(!Array.isArray(k.island.details))return
  const details=new Set(k.island.details)
  const flowers=details.has('flowers'),flies=details.has('fireflies')
  const lamps=details.has('lights'),flags=details.has('bunting')
  if(!flowers&&!flies&&!lamps&&!flags)return
  const parent=group(k.scene)
  parent.name='海湾点缀'
  // Keep these ornaments in their own batch, outside the hosts' survey of
  // solid plants, and give them no pick targets or collision circles.
  parent.userData.moves=true
  if(flowers)meadow(k,parent,plan,coast)
  if(lamps||flags)garland(k,parent,plan,lamps,flags)
  if(flowers||lamps||flags)rigid(parent)
  if(flies)fireflies(k,parent,plan)
}
