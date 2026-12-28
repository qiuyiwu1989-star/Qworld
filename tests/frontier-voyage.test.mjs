import assert from 'node:assert/strict'
import test from 'node:test'
import {Vector3} from 'three'
import {shape} from '../src/voyage/shore.js'
import {survey} from '../src/voyage/frontier-land.js'
import {createVoyage} from '../src/voyage/voyage.js'

const biomes=['coast','forest','blossom','autumn','snow','night']
const all=['cottage','library','cafe','studio','workshop','lighthouse','garden','stage','observatory']
const labels=['一起听雨写信的海边小木屋','岛民茶会','岛民茶会']
const slots=['left','center','right']
const plots=(offset=0,n=3)=>slots.slice(0,n).map((slot,i)=>({
  slot,kind:all[(i+offset)%all.length],name:labels[i],action:'diary',host:'hermes',color:['mint','blue','coral'][i]
}))
const island=(biome='coast',n=3,offset=0,seed=179)=>({
  id:'sample-island',name:'模拟试航',biome,seed,plots:plots(offset,n)
})

// A real Three scene, camera and raycaster. Skip only WebGL drawing and paint
// calls on the canvas textures. No live application, renderer or storage.
function rig(t){
  const previous=globalThis.document
  const gradient={addColorStop(){}}
  const context=new Proxy({createRadialGradient:()=>gradient,createLinearGradient:()=>gradient,
    measureText:()=>({width:12})},{get:(obj,key)=>obj[key]??(()=>{})})
  globalThis.document={createElement(tag){
    assert.equal(tag,'canvas')
    return {getContext:()=>context}
  }}
  const canvas={clientWidth:1180,clientHeight:720},events=[]
  let scene,camera,now=0,hero
  const renderer={render(s,c){
    if(s!==scene){scene=s;hero=s.getObjectByName('风铃岛来客')}
    camera=c
  }}
  const sea=createVoyage({renderer,canvas,onAction:id=>events.push(id)})
  t.after(()=>{
    sea.dispose()
    if(previous===undefined)delete globalThis.document
    else globalThis.document=previous
  })
  function tick(dt=1/60){
    now+=dt;sea.tick(now,dt)
  }
  function walk(n){
    for(let j=0;j<n;j++)tick()
  }
  function screen(x,y,z){
    scene.updateMatrixWorld(true)
    const v=new Vector3(x,y,z).project(camera)
    return [(1+v.x)*canvas.clientWidth/2,(1-v.y)*canvas.clientHeight/2]
  }
  const at=(x,z)=>Math.hypot(hero.position.x-x,hero.position.z-z)
  return {sea,events,tick,walk,screen,at,canvas,get scene(){return scene},get p(){return hero.position}}
}

test('六种岛形由种子决定。增建、删除、调整地块顺序时保留每处地基，南岸留出栈桥和船道',()=>{
  const profiles=new Set()
  for(const key of biomes){
    const data=island(key),base=survey(data)
    profiles.add(base.edge.toArray().join())
    assert.deepEqual(base.lots,survey({...data,plots:[]}).lots)
    assert.notDeepEqual(base.lots,survey({...data,seed:180}).lots)
    const swapped=survey({...data,plots:[data.plots[2],data.plots[0]]})
    assert.deepEqual(swapped.layout,[base.layout[2],base.layout[0]])
    assert.deepEqual(swapped.vacant,[base.lots[1]])
    for(let seed=-8;seed<88;seed++){
      const {lots,edge,phase}=survey({...data,seed})
      const water=(x,z)=>Math.hypot(x/8.46,z/6.67)-shape(Math.atan2(x/8.46,z/6.67),phase,edge)
      for(let x=-.8;x<=.8;x+=.2)assert.ok(water(x,5.71)<-.051)
      for(let x=-6;x<=4.6;x+=.2)assert.ok(water(x,8.172)>.161)
      for(const {x,z} of lots)for(let i=0;i<16;i++){
        const a=i*Math.PI/8
        assert.ok(water(x+1.94*Math.cos(a),z+1.94*Math.sin(a))<-.042)
      }
    }
  }
  assert.equal(profiles.size,6)
})

test('无建筑也有完整小岛。无效请求不撤掉当前场景，切换或关闭后清理原场景',t=>{
  const {sea,tick,events,screen}=rig(t)
  assert.equal(sea.enter('frontier'),false)
  const data=island('blossom',0)
  assert.ok(sea.enter('frontier',{island:data,preview:true}))
  tick()
  assert.deepEqual(sea.places(),[])
  assert.ok(sea.pick(...screen(0,0,1.31)))
  assert.deepEqual(events,[])
  const p=plots()
  for(const patch of [{seed:NaN},{biome:'unknown'},{plots:[p[0],p[0]]},
    {plots:[{...p[0],slot:'north'}]},{plots:[{...p[1],kind:'other'}]}]){
    assert.equal(sea.enter('frontier',{island:{...data,...patch}}),false)
    assert.equal(sea.update({island:{...data,...patch}}),false)
  }
  assert.ok(sea.steer(1,0))
  sea.leave()
  assert.equal(sea.steer(1,0),false)
  assert.equal(sea.pick(15,20),false)
  assert.equal(sea.update({night:true}),false)
})

test('九种建筑在预览中立即可用。重名按地块区分，实物和名签都能点到，场景替换后没有旧事件',t=>{
  const r=rig(t),{sea,tick,screen,events,canvas}=r
  for(let offset=0;offset<9;offset+=3){
    const data=island(biomes[1+offset/3],3,offset)
    data.plots.reverse()
    assert.ok(sea.enter('frontier',{island:data,preview:true}))
    tick()
    const expected=data.plots.map(p=>({id:'plot:'+p.slot,title:p.name}))
    assert.deepEqual(sea.places(),expected)
    assert.ok(r.at(0,7.487)<.001)
    for(const [w,h] of [[1180,720],[320,568],[568,320]]){
      canvas.clientWidth=w;canvas.clientHeight=h;sea.resize();tick()
      const pins=sea.spots()
      assert.deepEqual(pins.map(({id,title})=>({id,title})),expected)
      for(const {x,y,id} of pins){
        assert.ok(x>0&&x<w&&y>0&&y<h)
        assert.ok(sea.pick(x,y));assert.equal(events.pop(),id)
      }
      for(const {x,z,id} of survey(data).layout){
        const [u,v]=screen(x,.609,z)
        assert.ok(pins.every(p=>Math.hypot(p.x-u,p.y-v)>19))
        assert.ok(sea.pick(u,v),id)
        assert.equal(events.pop(),id)
      }
    }
    assert.equal(sea.pick(NaN,100),false)
    assert.equal(sea.pick(0,0),false)
    const old=r.scene
    assert.ok(sea.update({island:{...data,plots:data.plots.slice(0,1)}}))
    tick()
    assert.equal(old.children.length,0)
    assert.deepEqual(sea.places(),expected.slice(0,1))
    assert.deepEqual(events,[])
  }
})

test('常规航行到岸前不能点楼或行走。航程中、走路中换环境不回退，手动走近每栋楼有碰撞',t=>{
  const r=rig(t),{sea,tick,walk,screen,at,events}=r
  const data=island('snow',3,3)
  assert.ok(sea.enter('frontier',{island:data,motion:true}))
  tick(.59)
  assert.equal(sea.steer(1,0),false)
  assert.deepEqual(sea.spots(),[])
  assert.equal(sea.pick(500,200),false)
  const sailing=r.p.clone()
  assert.ok(sea.update({night:true}));tick(0)
  assert.ok(r.p.distanceTo(sailing)<.001)
  assert.equal(sea.spots().length,0)
  walk(123)
  assert.equal(sea.spots().length,3)
  for(let i=0;i<45;i++){sea.steer(1,0);tick()}
  assert.ok(at(0,3.887)<.01)
  const plaza=()=>assert.ok(sea.pick(...screen(0,0,1.31)))
  plaza();walk(7)
  const passing=r.p.clone()
  assert.ok(sea.update({night:false,decor:'ocean'}));tick(0)
  assert.ok(r.p.distanceTo(passing)<.001)
  const revised={...data,biome:'blossom',name:'换了名字的小岛',plots:data.plots.slice(1)}
  assert.ok(sea.update({island:revised}));tick(0)
  assert.ok(r.p.distanceTo(passing)<.001)
  assert.equal(sea.spots().length,2)
  walk(70);assert.ok(at(0,1.31)<.13)
  assert.ok(sea.update({island:data}));tick(0)
  assert.ok(at(0,1.31)<.13)
  for(const {x,z} of survey(data).layout){
    for(let i=0;i<85;i++){
      assert.ok(sea.steer(r.p.z-z,x-r.p.x))
      tick()
      assert.ok(at(x,z)>1.65)
    }
    assert.ok(at(x,z)<2)
    plaza();walk(94)
    assert.ok(at(0,1.31)<.13)
  }
  assert.deepEqual(events,[])
  assert.ok(sea.update({island:{...data,id:'another-island'}}));tick(0)
  assert.deepEqual(sea.spots(),[])
  assert.equal(sea.steer(1,1),false)
})

test('减少动态时立即靠岸。空地与海面不演出，手动导航仍工作，季节切换不保留旧地块',t=>{
  const r=rig(t),{sea,tick,at}=r
  for(const [biome,n] of [['night',0],['autumn',1],['forest',2]]){
    assert.ok(sea.enter('frontier',{island:island(biome,n),motion:false}))
    tick()
    assert.equal(sea.spots().length,n)
    assert.ok(at(0,7.487)<.001)
    const ducks=r.scene.getObjectByName('湾里的小鸭'),point=ducks.position.clone()
    const water=r.scene.getObjectByName('海湾与礁滩')
    tick(14.6)
    assert.ok(ducks.position.equals(point))
    assert.equal(water.material.uniforms.time.value,0)
    assert.ok(sea.steer(1,0));tick();assert.ok(at(0,7.487)>.05)
    const previous=r.scene
    sea.dispose()
    assert.equal(previous.children.length,0)
    assert.deepEqual(sea.spots(),[])
  }
})

test('三条原有航线仍沿用原场景、原入口和原来的靠岸顺序',t=>{
  const {sea,tick}=rig(t)
  const routes={reading:['library','meet','diary'],makers:['skills','compose','exhibits'],memories:['timeline','memory','progress']}
  for(const [id,labels] of Object.entries(routes)){
    assert.ok(sea.enter(id,{motion:true}))
    tick()
    assert.deepEqual(sea.spots(),[])
    assert.deepEqual(sea.places().map(p=>p.id),labels)
    tick(3)
    assert.deepEqual(sea.spots().map(p=>p.id),labels)
  }
})
