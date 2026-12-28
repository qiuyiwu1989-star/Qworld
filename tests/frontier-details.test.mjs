import assert from 'node:assert/strict'
import test from 'node:test'
import {kit} from '../src/rooms/kit.js'
import {shadows} from '../src/voyage/batches.js'
import {frontierDetails} from '../src/voyage/frontier-details.js'
import {survey,terrain} from '../src/voyage/frontier-land.js'
import {createVoyage} from '../src/voyage/voyage.js'
import {welcomeHosts} from '../src/world/harbour-hosts.js'

const all=['flowers','lights','bunting','fireflies']
const biomes=['coast','forest','blossom','autumn','snow','night']
const island=(details,biome='forest',seed=317)=>({id:'meadow',seed,biome,details,plots:[]})

// Exercise the real scene, buffers, camera and host selection with only 2D
// canvas paint calls stubbed. No app server, accounts or saved islands.
function canvas(t){
  const previous=globalThis.document,gradient={addColorStop(){}}
  const ctx=new Proxy({createRadialGradient:()=>gradient,createLinearGradient:()=>gradient,
    measureText:()=>({width:12})},{get:(o,k)=>o[k]??(()=>{})})
  globalThis.document={createElement:()=>({getContext:()=>ctx})}
  t.after(()=>{
    if(previous===undefined)delete globalThis.document
    else globalThis.document=previous
  })
}
function decorate(data,motion=true){
  const k=kit({island:data,motion,night:data.biome==='night'})
  const plan=survey(data),coast=terrain(k,plan)
  k.island=data
  frontierDetails(k,plan,coast)
  shadows(k.scene);k.bake()
  const group=k.scene.getObjectByName('海湾点缀')
  const parts=[]
  group?.traverse(m=>{if(m.isMesh)parts.push(m)})
  return {k,parts}
}
const positions=m=>m.geometry.attributes.position.array

test('旧岛和空选项不额外绘制。野花、串灯、彩旗、萤火虫分别可见，可在六种岸线上一起出现',t=>{
  canvas(t)
  for(const value of [undefined,[],null,'lights',['unknown'],...all.map(d=>[d])]){
    const {parts,k}=decorate(island(value))
    const key=Array.isArray(value)&&value[0]
    assert.equal(parts.length>0,all.includes(key))
    assert.equal(parts.some(m=>m.name==='暖色串灯'),key==='lights')
    assert.equal(parts.some(m=>m.name==='萤火虫'),key==='fireflies')
    k.dispose()
  }
  for(const [i,biome] of biomes.entries()){
    const {k,parts}=decorate(island(all,biome,i*7907-27))
    assert.equal(parts.length,3,'所有点缀合计三次绘制')
    assert.equal(k.anchors.length,0)
    for(const m of parts){
      assert.ok(!m.userData.action)
      const p=positions(m)
      assert.ok(p.length>0&&p.every(Number.isFinite))
      if(!m.material.transparent)for(let j=0;j<p.length;j+=3){
        assert.ok(Math.abs(p[j])>1.04&&p[j+2]>2.975,'花丛、旗子和灯架避开建筑及栈桥')
      }
    }
    k.dispose()
  }
})

test('点缀顺序与重复选择不改变结果。萤火虫只在允许动态时缓慢移动，其他装饰静止',t=>{
  canvas(t)
  const data=island([...all].reverse().concat('flowers','fireflies'))
  const copy=structuredClone(data)
  const a=decorate(island(all)),b=decorate(data,false),c=decorate(island(['fireflies']))
  try{
    assert.deepEqual(data,copy)
    assert.deepEqual(a.parts.map(positions),b.parts.map(positions))
    const flies=a.parts.find(m=>m.name==='萤火虫')
    assert.deepEqual(positions(flies),positions(c.parts[0]))
    const before=b.parts.map(m=>positions(m).slice())
    for(const {k} of [a,b,c])for(const tick of k.frames)tick(7.52,1/60)
    assert.deepEqual(b.parts.map(positions),before)
    assert.deepEqual(positions(flies),positions(c.parts[0]))
    for(const [i,m] of a.parts.entries()){
      if(m===flies)assert.notDeepEqual(positions(m),before[i])
      else assert.deepEqual(positions(m),before[i])
    }
  }finally{for(const {k} of [a,b,c])k.dispose()}
})

test('途中增删点缀保留三位接待人、碰撞圈、建筑入口和岛主原来的目的地，移除后释放灯光纹理',t=>{
  canvas(t)
  const data={...island(undefined),plots:['left','center','right'].map((slot,i)=>({
    slot,host:['fande','codex-m5','claude'][i],kind:['library','cafe','studio'][i],color:'mint',name:slot
  }))}
  const events=[],snapshots=[]
  let scene
  const sea=createVoyage({canvas:{clientWidth:320,clientHeight:568},onAction:id=>events.push(id),
    renderer:{render(s){scene=s}}})
  t.after(()=>sea.dispose())
  const hosts=options=>{
    const result=welcomeHosts(options)
    const people=options.scene.children.filter(o=>o.userData.host)
    assert.equal(people.length,3)
    snapshots.push([structuredClone(options.obstacles),people.map(p=>[p.userData.host,...p.position.toArray()])])
    return result
  }
  assert.ok(sea.enter('frontier',{island:data,welcomeHosts:hosts,preview:true,motion:false}))
  sea.tick()
  const spots=sea.spots()
  assert.ok(sea.pick(160,284))
  sea.tick(.22,.22)
  const hero=()=>scene.getObjectByName('风铃岛来客').position.z
  const z=hero()
  assert.ok(z<7.487)
  assert.ok(sea.update({island:{...data,details:all}}))
  sea.tick(.22,0)
  assert.equal(hero(),z)
  assert.deepEqual(sea.spots(),spots)
  for(const {x,y} of spots)assert.ok(sea.pick(x,y))
  assert.deepEqual(events,['plot:left','plot:center','plot:right'])
  let released=0
  for(const name of ['萤火虫','暖色串灯']){
    scene.getObjectByName(name).material.map.addEventListener('dispose',()=>released++)
  }
  assert.ok(sea.update({island:data}))
  sea.tick(.32,.1)
  assert.equal(released,2)
  assert.equal(scene.getObjectByName('海湾点缀'),undefined)
  assert.ok(hero()<z)
  assert.equal(snapshots.length,3)
  assert.deepEqual(snapshots[0],snapshots[1])
  assert.deepEqual(snapshots[1],snapshots[2])
})
