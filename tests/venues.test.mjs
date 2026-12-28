import test, {after,before} from 'node:test'
import assert from 'node:assert/strict'
import {Raycaster,Vector3} from 'three'
import {kit} from '../src/rooms/kit.js'
import {buildVenues} from '../src/voyage/venues.js'

const kinds=['cottage','library','cafe','studio','workshop','lighthouse','garden','stage','observatory']
const colors=['blue','mint','coral','honey','violet','rose']
const placements={left:[-4.25,.6,.38],center:[0,-2.9,0],right:[4.25,.6,-.38]}
const original=globalThis.document
before(()=>{
  // The kit paints its background onto a canvas. No mock meshes or animations.
  globalThis.document={createElement:tag=>{
    assert.equal(tag,'canvas')
    return {getContext:()=>({createRadialGradient:()=>({addColorStop(){}}),beginPath(){},fill(){},arc(){},fillRect(){}})}
  }}
})
after(()=>{
  if(original===undefined)delete globalThis.document
  else globalThis.document=original
})

function lot(kind,slot='left',color='blue'){
  const [x,z,yaw]=placements[slot]
  return {id:'plot:'+slot,x,z,yaw,plot:{slot,name:'海风和书 · '+kind,kind,color}}
}
function scene(layout,{seed=468953,biome='coast'}={}){
  const k=kit({night:biome==='night'})
  k.island={biome,seed,plots:layout.map(x=>x.plot)}
  const obstacles=[]
  buildVenues(k,layout,obstacles)
  k.bake()
  const meshes=[]
  k.scene.traverse(m=>{if(m.isMesh)meshes.push(m)})
  return {k,obstacles,meshes}
}
function frame(k,t){
  for(const f of k.frames)f(t)
  k.scene.updateMatrixWorld(true)
}

test('空地不产生地点，三个同类同名建筑也能单独点选',()=>{
  const blank=scene([])
  assert.deepEqual(blank.k.anchors,[])
  assert.deepEqual(blank.obstacles,[])
  assert.deepEqual(blank.meshes,[])
  blank.k.dispose()
  const sites=Object.keys(placements).map(slot=>lot('workshop',slot))
  const {k,obstacles,meshes}=scene(sites)
  assert.equal(k.anchors.length,3)
  assert.equal(obstacles.length,3)
  for(const t of [0,1.17,8.75]){
    frame(k,t)
    for(const [i,{id,x,z,yaw,plot}] of sites.entries()){
      const a=k.anchors[i]
      assert.equal(a.title,plot.name)
      assert.equal(a.id,id)
      assert.equal(a.group.rotation.y,yaw)
      assert.deepEqual([a.position.x,a.position.z],[x,z])
      assert.deepEqual(obstacles[i].slice(0,2),[x,z])
      const view=new Vector3(0,-33.488,-42.2556).normalize()
      const start=new Vector3(x,1.35,z).addScaledVector(view,-21)
      const hit=new Raycaster(start,view).intersectObjects(meshes,false)[0]
      assert.equal(hit?.object.userData.action,id)
      const rotor=meshes.find(m=>m.parent.userData.moves&&m.userData.action===id)
      assert.ok(rotor)
      const hub=rotor.localToWorld(new Vector3(0,0,.16))
      const towards=new Vector3(-Math.sin(yaw),0,-Math.cos(yaw))
      const ray=new Raycaster(hub.clone().addScaledVector(towards,-1),towards)
      assert.equal(ray.intersectObjects(meshes,false)[0]?.object,rotor)
    }
  }
  k.dispose()
})

function measure(mesh,m){
  const v=new Vector3(),positions=mesh.geometry.attributes.position
  for(let i=0;i<positions.count;i++){
    v.fromBufferAttribute(positions,i).applyMatrix4(mesh.matrixWorld)
    const r=Math.hypot(v.x-m.x,v.z-m.z)
    m.reach=Math.max(m.reach,r)
    if(v.y<=1.8)m.solid=Math.max(m.solid,r)
    m.peak=Math.max(m.peak,v.y)
    m.min=Math.min(m.min,v.y)
  }
}

for(const kind of kinds)test(kind+' 地块范围、灯光、合批与动画',()=>{
  for(const biome of ['coast','snow','night']){
    const site=lot(kind,'right',biome==='snow'?'honey':'violet')
    const {k,obstacles,meshes}=scene([site],{biome,seed:biome==='snow'?0:23525})
    const [x,z,r]=obstacles[0]
    assert.ok(r>0&&r<=2)
    const m={x,z,reach:0,solid:0,peak:0,min:Infinity}
    const dynamic=meshes.filter(mesh=>mesh.parent.userData.moves)
    assert.equal(dynamic.length,['cottage','library','studio'].includes(kind)?0:1)
    assert.equal(k.frames.length,dynamic.length)
    const unlit=meshes.filter(mesh=>mesh.material.isMeshBasicMaterial)
    const alwaysLit=kind==='lighthouse'||kind==='stage'
    assert.equal(unlit.length,(alwaysLit||biome==='night'&&kind!=='garden')?1:0)
    k.anchors[0].group.traverse(m=>assert.ok(!m.isLight,kind+' 不应新增逐栋实时光源'))
    assert.ok(meshes.length>0&&meshes.length<=3,kind+' 超出单座 3 次绘制')
    let triangles=0
    for(const mesh of meshes){
      assert.equal(mesh.userData.action,site.id)
      assert.equal(mesh.material.transparent,false)
      triangles+=(mesh.geometry.index??mesh.geometry.attributes.position).count/3
    }
    assert.ok(triangles>0&&triangles<12500,kind+' '+triangles+' 三角形')
    frame(k,0)
    const still=dynamic.map(mesh=>mesh.matrixWorld.clone())
    for(const mesh of meshes)measure(mesh,m)
    for(let i=1;i<=16&&dynamic.length;i++){
      frame(k,i*.853)
      for(const mesh of dynamic)measure(mesh,m)
    }
    for(const [i,mesh] of dynamic.entries())assert.ok(!mesh.matrixWorld.equals(still[i]))
    frame(k,0)
    for(const [i,mesh] of dynamic.entries())assert.ok(mesh.matrixWorld.equals(still[i]))
    assert.ok(m.reach<2,kind+' 装饰越界 '+m.reach)
    assert.ok(m.solid<=r,kind+' 行走范围与实体相交 '+m.solid)
    assert.ok(m.min>=-.00001&&m.min<.001,kind+' 地基高度 '+m.min)
    assert.ok(m.peak<=(['lighthouse','observatory'].includes(kind)?4.55:3.6),kind+' 过高 '+m.peak)
    assert.ok(m.peak<k.anchors[0].position.y)
    k.dispose()
    assert.equal(k.frames.length,0)
    assert.equal(k.anchors.length,0)
  }
})

function signature(site,seed,...others){
  const {k,meshes}=scene([...others,site],{seed})
  frame(k,.137)
  const chunks=[]
  for(const mesh of meshes.filter(m=>m.userData.action===site.id)){
    const {position,color}=mesh.geometry.attributes
    for(const v of [position.array,color.array,new Float64Array(mesh.matrixWorld.elements)])
      chunks.push(Buffer.from(v.buffer,v.byteOffset,v.byteLength))
  }
  k.dispose()
  return Buffer.concat(chunks)
}
test('九种建筑的颜色、形态和动态相位可重现，新邻居不扰动原有地块',()=>{
  for(const kind of kinds){
    const site=lot(kind)
    const original=signature(site,314159)
    assert.ok(original.equals(signature(site,314159,lot('garden','right'))),kind)
    assert.ok(!original.equals(signature(site,718281)),kind+' 未使用岛屿种子')
    assert.ok(!original.equals(signature(lot(kind,'left','mint'),314159)),kind+' 未使用指定颜色')
  }
  const variants=colors.map(color=>signature(lot('cottage','center',color),314159))
  for(let i=0;i<variants.length;i++)
    for(let j=i+1;j<variants.length;j++)assert.ok(!variants[i].equals(variants[j]))
})
