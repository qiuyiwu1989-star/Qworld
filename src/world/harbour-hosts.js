import * as T from 'three'
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import {roster} from '../runtime/roster.js'
import {bot} from './town-bot.js'
import {turn} from './navigation.js'

// Match the main town's six residents. Suit 4 is reserved for other visitors.
const suits=[0,1,2,3,5,6]
const {sin,cos,hypot,atan2}=Math
const V=(...a)=>new T.Vector3(...a)
const slots=['left','center','right']
const clearance=.973

// kit.bake() leaves flowers and bushes in a shared, world-space mesh. They
// have no collision circles. Prefer a clear spot but never let daisies veto a
// host. An empty patch beside the door is worth more than a shorter walk.
function foliage(scene){
  const cells=new Map(),key=(x,z)=>Math.round(x*5)*1024+Math.round(z*5)
  for(const m of scene.children){
    if(!m.isMesh||m.userData.action||!m.material.isMeshStandardMaterial||!m.material.vertexColors)continue
    const p=m.geometry.attributes.position
    for(let i=0;i<p.count;i++){
      const y=p.getY(i)
      if(y<=.149||y>1.53)continue
      const id=key(p.getX(i),p.getZ(i))
      if(y>(cells.get(id)||0))cells.set(id,y)
    }
  }
  return (x,z)=>{
    let penalty=0
    for(let i=-2;i<=2;i++)for(let j=-2;j<=4;j++){
      const h=cells.get(key(x+i*.2,z+j*.2))
      if(!h)continue
      // A plant ahead of the feet can also cover them in the elevated camera.
      const dz=j>0?Math.max(0,j-h*5.9):j
      penalty+=h*h/(1+i*i+dz*dz)
    }
    return penalty
  }
}

function doorstep(lot,coast,obstacles,planted,player){
  const hub=coast.center||{x:0,z:1.31}
  const dx=hub.x-lot.x,dz=hub.z-lot.z,len=hypot(dx,dz)
  const side=lot.plot.slot==='right'?-1:1,center=lot.plot.slot==='center'
  const yaw=lot.yaw||0
  // The island camera looks from +Z. Search both front corners in camera
  // coordinates, keeping the actual (yawed) door and the plaza route clear.
  let best=Infinity,position
  for(const sign of [side,-side]){
    for(const u of [1.76,1.63,1.89,1.48,1.34,1.98])for(const v of [1.54,1.41,1.67,1.79,1.29,1.92]){
      const x=lot.x+u*sign,z=lot.z+v,r=hypot(u,v)
      if(r<2.19||r>2.59||!Number.isFinite(x+z))continue
      if(Math.abs(u*sign*cos(yaw)-v*sin(yaw))<1.042)continue
      if(len&&Math.abs(v*dx-u*sign*dz)<len*1.093)continue
      if(Math.abs(x-hub.x)<1.23&&z>=hub.z||hypot(x-hub.x,z-hub.z)<1.929)continue
      if(player&&hypot(player.x-x,player.z-z)<clearance+.15)continue
      if(obstacles.some(([a,b,r])=>hypot(x-a,z-b)<r+.33))continue
      if(!coast.inside({x,z}))continue
      const score=(center||sign===side?0:3.7)+(u-(center?1.48:1.76))**2+(v-1.54)**2+planted(x,z)
      if(score>=best)continue
      const y=coast.height({x,z})
      if(!Number.isFinite(y))continue
      best=score
      position=V(x,y,z)
    }
  }
  return position
}

// Keep town-bot's real joints and idle/wave animation. Assign every vertex to
// exactly one joint so the enamel pieces stay rigid. One draw for the chassis,
// one for the LEDs, independent of the number of accessories.
function suit(index,action,materials){
  const root=bot(new T.Group(),index)
  root.removeFromParent()
  const joints=new Map(),parts=[],buckets=[[],[]]
  root.traverse(mesh=>{if(mesh.isMesh)parts.push(mesh)})
  for(const m of parts)if(!joints.has(m.parent)){
    const bone=new T.Bone()
    joints.set(m.parent,{bone,index:joints.size})
    m.parent.add(bone)
  }
  root.updateMatrixWorld(true)
  const skeleton=new T.Skeleton([...joints.values()].map(j=>j.bone))
  for(const m of parts){
    // town-bot bakes fresh, non-indexed geometries per character. Its material
    // cache is shared with residents still on the main island and stays intact.
    const g=m.geometry,j=joints.get(m.parent).index,n=g.attributes.position.count
    g.applyMatrix4(m.matrixWorld)
    const color=new Float32Array(3*n),id=new Uint8Array(4*n),weight=new Uint8Array(4*n)
    for(let i=0;i<n;i++){
      m.material.color.toArray(color,3*i)
      id[4*i]=j
      weight[4*i]=255
    }
    g.setAttribute('color',new T.BufferAttribute(color,3))
    g.setAttribute('skinIndex',new T.BufferAttribute(id,4))
    g.setAttribute('skinWeight',new T.BufferAttribute(weight,4,true))
    buckets[m.material.isMeshBasicMaterial?1:0].push(g)
    m.removeFromParent()
  }
  const skins=buckets.map((parts,i)=>{
    const skin=new T.SkinnedMesh(mergeGeometries(parts),materials[i])
    for(const geo of parts)geo.dispose()
    skin.bind(skeleton,new T.Matrix4())
    skin.boundingSphere=new T.Sphere(V(0,.787,0),1.042)
    skin.userData.action=action
    root.add(skin)
    return skin
  })
  return {root,skeleton,skins}
}

export function welcomeHosts({scene,layout,coast,obstacles,hero,motion=true}){
  const people=[],seen=new Set(),player=hero?.position??hero
  let planted,materials,shade
  for(const lot of layout){
    const {slot,host}=lot.plot
    const index=roster.findIndex(person=>person.id===host)
    if(!slots.includes(slot)||suits[index]===undefined||seen.has(host))continue
    planted??=foliage(scene)
    const position=doorstep(lot,coast,obstacles,planted,player)
    if(!position)continue
    seen.add(host)
    materials??=[
      new T.MeshPhysicalMaterial({vertexColors:true,roughness:.291,metalness:.063,clearcoat:.55,clearcoatRoughness:.24}),
      new T.MeshBasicMaterial({vertexColors:true,toneMapped:false}),
      new T.MeshBasicMaterial({color:0x3c2e36,opacity:.231,transparent:true,depthWrite:false})
    ]
    shade??=new T.CircleGeometry(.463,22)
    const action='host:'+slot
    const {root,skins,skeleton}=suit(suits[index],action,materials)
    const shadow=new T.Mesh(shade,materials[2])
    shadow.rotation.x=-Math.PI/2
    shadow.position.y=.006
    shadow.userData.action=action
    root.add(shadow)
    root.name=roster[index].name
    root.userData.host=host
    root.userData.action=action
    root.scale.setScalar(.833)
    root.position.copy(position)
    const home=(lot.yaw||0)*.58-position.x*.052
    root.rotation.y=home
    scene.add(root)
    root.updateMatrixWorld(true)
    const circle=[position.x,position.z,clearance]
    obstacles.push(circle)
    people.push({root,skins,skeleton,circle,home,near:false,elapsed:0,greeting:0})
  }

  function tick(t,dt=1/60){
    if(!motion||!Number.isFinite(t))return
    const step=Math.max(0,Math.min(.1,Number.isFinite(dt)?dt:0))
    for(const person of people){
      const {root,home}=person
      const dx=player?.x-root.position.x,dz=player?.z-root.position.z,d=hypot(dx,dz)
      const near=d<(person.near?3.435:2.789)
      if(near&&!person.near)person.elapsed=0
      person.near=near
      person.elapsed+=step
      const facing=near&&d>.05?atan2(dx,dz):home
      root.rotation.y=turn(root.rotation.y,facing,step)
      // One greeting per arrival. Give the traveller room when standing close.
      const wave=near?Math.min(1,person.elapsed/.37,(2.08-person.elapsed)/.59,(d-.99)/.45):0
      person.greeting=Math.max(0,wave,person.greeting-step*4.5)
      root.userData.tick(t,false,false,person.greeting)
    }
  }
  function dispose(){
    for(const {root,skins,skeleton,circle} of people){
      root.removeFromParent()
      const i=obstacles.indexOf(circle)
      if(i>=0)obstacles.splice(i,1)
      skeleton.dispose()
      for(const m of skins)m.geometry.dispose()
    }
    people.length=0
    shade?.dispose()
    for(const m of materials||[])m.dispose()
    shade=materials=null
  }
  return {tick,dispose}
}
