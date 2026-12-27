// Navigation, lifecycle and picking require no GPU. Each test constructs the
// same Three.js island used in a browser; there is no separate collision map.
import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {createIsland} from '../src/landscape/island.js'
import {roster} from '../src/runtime/roster.js'

const point=(x,z,y=.055)=>new T.Vector3(x,y,z)
function setup(t){
  const world=new T.Scene()
  const island=createIsland({world,folks:roster})
  t.after(()=>island.dispose())
  return island
}

test('广场以步行路径连接六位居民、七个门口与码头', t=>{
  const island=setup(t)
  assert.equal(island.hubs.length,6)
  assert.deepEqual(island.houses.map(h=>h.house),[...roster.map(r=>r.home),'我的家'])
  assert.equal(island.homeDoor,island.houses[6].door)
  assert.ok(island.free(island.center))
  // Four directions suffice. A diagonal shortcut between two touching
  // obstacles must not count as the only available path to a destination.
  const grid=.38,start=[Math.round(island.center.x/grid),Math.round(island.center.z/grid)]
  const queue=[start],seen=new Set([start.join(',')])
  for(let j=0;j<queue.length;j++){
    const [x,z]=queue[j]
    for(const [a,b] of [[1,0],[-1,0],[0,1],[0,-1]]){
      const i=x+a,k=z+b,key=i+','+k
      if(seen.has(key))continue
      seen.add(key)
      if(island.free(point(i*grid,k*grid)))queue.push([i,k])
    }
    assert.ok(j<9000,'地形边界丢失')
  }
  const reachable=queue.map(([i,j])=>point(i*grid,j*grid))
  for(const p of [...island.hubs,...island.houses.map(h=>h.door),island.dock]){
    assert.ok(island.free(p),'站位存在遮挡 '+p.toArray())
    assert.ok(reachable.some(q=>q.distanceTo(p)<.29),'路径阻塞 '+p.toArray())
  }
  for(let n=1;n<=6;n++)for(let j=0;j<n;j++){
    const a=(j+.5)*Math.PI*2/n
    assert.ok(island.free(point(2.66*Math.sin(a),1.2+2.66*Math.cos(a))))
  }
})

test('溪面与海水不可步行，木桥和栈桥连续可达', t=>{
  const island=setup(t)
  assert.equal(island.free(point(2.35,6.8)),false)
  assert.equal(island.free(point(-2.35,6.8)),false)
  assert.equal(island.free(point(1.37,13.5)),false)
  assert.equal(island.free(point(0,16)),false)
  assert.equal(island.free(point(0,-14)),false)
  let maxHeight=0
  for(let i=0;i<=150;i++){
    const p=point(0,i*.1)
    assert.ok(island.free(p))
    const h=island.groundY(p)
    assert.ok(h>=.05&&h<.32)
    if(i>=50&&i<=86)maxHeight=Math.max(maxHeight,h)
  }
  assert.ok(maxHeight>.25)
  assert.equal(island.groundY(island.dock),island.dock.y)
})

test('建筑和帆船分别命中，船身浮动不抢栈桥点击', t=>{
  const island=setup(t),ray=new T.Raycaster(),down=point(0,0,-1)
  for(const h of island.houses){
    ray.set(point(h.x,h.z,16),down)
    assert.equal(island.pickHouse(ray),h.i)
    assert.equal(island.pickBoat(ray),false)
    assert.equal(island.free(h),false)
  }
  for(let i=0;i<20;i++){
    island.tick(i/4,.025)
    ray.set(point(island.boatAnchor.x,island.boatAnchor.z,16),down)
    assert.equal(island.pickHouse(ray),-1)
    assert.equal(island.pickBoat(ray),true)
    ray.set(point(island.dock.x,island.dock.z,16),down)
    assert.equal(island.pickBoat(ray),false)
    assert.equal(island.pickHouse(ray),-1)
  }
  const camera=new T.OrthographicCamera(-16,16,10.9,-10.9,.1,162)
  for(let i=0;i<8;i++){
    const a=i*Math.PI/4
    camera.position.set(30*Math.sin(a),27,1.2+30*Math.cos(a))
    camera.lookAt(island.center)
    camera.updateMatrixWorld()
    for(const h of island.houses){
      const q=point(h.x,h.z,1.52).project(camera)
      ray.setFromCamera(q,camera)
      assert.equal(island.pickHouse(ray),h.i)
    }
  }
})

test('天气、家装、季节与遮挡切换无需重建场景，移除后释放资源', ()=>{
  const world=new T.Scene(),other=new T.Group()
  world.add(other)
  const island=createIsland({world,folks:roster})
  const resources=new Set(),released=new Set()
  island.root.traverse(o=>{
    if(o.geometry)resources.add(o.geometry)
    if(o.material)resources.add(o.material)
    if(o.material?.map)resources.add(o.material.map)
    if(o.isInstancedMesh)resources.add(o)
    if(o.castShadow)assert.ok(o.layers.isEnabled(2)||o.isLight)
  })
  for(const r of resources)r.addEventListener('dispose',()=>released.add(r))
  const nodes=()=>island.root.getObjectsByProperty('isObject3D',true)
  const initial=nodes()
  assert.ok(initial.length>25)
  for(const season of ['autumn','winter','spring','summer']){
    island.season(season)
    for(const weather of ['cloudy','rain','snow','clear']){
      island.weather(weather)
      island.focus(island.homeDoor)
      island.night(true)
      island.tick(1,.016)
      island.focus(null)
      island.night(false)
      island.tick(2,.016)
      assert.equal(island.state.season,season)
      assert.equal(island.state.weather,weather)
    }
  }
  for(const key of ['sunset','ocean','mint']){
    island.decor(key)
    assert.equal(island.state.decor,key)
  }
  island.decor('__proto__')
  island.weather('typo')
  island.season('typo')
  assert.deepEqual(island.state,{decor:'mint',season:'summer',weather:'clear',night:false})
  assert.deepEqual(nodes(),initial)
  assert.equal(released.size,0)
  island.dispose()
  assert.equal(world.children.length,1)
  assert.equal(world.children[0],other)
  assert.equal(released.size,resources.size)
})
