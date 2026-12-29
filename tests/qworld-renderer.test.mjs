// Real Three geometries, picking, projected labels, skeletal residents and paths.
// A tiny canvas stand-in keeps these tests independent of WebGL and user data.
import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {Raycaster,Vector3} from 'three'
import {kit} from '../src/rooms/kit.js'
import {createVoyage} from '../src/voyage/voyage.js'
import {createVoyage as createVisitor} from '../src/voyage/sailing.js'
import {welcomeHosts} from '../src/world/harbour-hosts.js'
import {navigation} from '../src/world/navigation.js'
import {buildVenues} from '../src/voyage/venues.js'
import {survey as view} from '../src/voyage/frontier-land.js'
import {shape as bayShape} from '../src/voyage/shore.js'
import {biomes,kinds,stackable} from '../Qworld/schema.js'
import {survey,venueSpec,shape} from '../Qworld/terrain.js'
import {projectRegion,regions,slots} from '../Qworld/regions.js'

const V=(...v)=>new Vector3(...v)
const trio=['fande','claude','kimi-code']
function sample(biome='blossom',seed=1937){
  return {id:'qworld-lab',name:'试航',biome,seed,
    details:['flowers','lights','bunting','fireflies'],
    plots:slots.map((slot,i)=>({
      slot,name:'试航'+i,venueId:'v'+i,kind:kinds[i],action:'library',
      color:['coral','blue','honey'][i%3],host:trio[i%3],
      ...(stackable.includes(kinds[i])?{levels:3}:{})
    }))}
}
function canvas(t){
  const before=globalThis.document,gradient={addColorStop(){}}
  const ctx=new Proxy({createRadialGradient:()=>gradient,createLinearGradient:()=>gradient,
    measureText:()=>({width:12})},{get:(o,k)=>o[k]??(()=>{})})
  globalThis.document={createElement:()=>({getContext:()=>ctx})}
  t.after(()=>{
    if(before===undefined)delete globalThis.document
    else globalThis.document=before
  })
}
function rig(t){
  canvas(t)
  const viewport={clientWidth:1280,clientHeight:720},events=[]
  let scene,camera,hero,now=0,args
  const renderer={render(s,c){
    scene=s;camera=c;hero=s.getObjectByName('风铃岛来客');s.updateMatrixWorld(true)
  }}
  const sea=createVoyage({canvas:viewport,renderer,onAction:id=>events.push(id)})
  t.after(()=>sea.dispose())
  const enter=island=>sea.enter('frontier',{island,preview:true,welcomeHosts:input=>{
    args=input
    return welcomeHosts(input)
  }})
  function project(x,y,z){
    const p=V(x,y,z).project(camera)
    return [(1+p.x)*viewport.clientWidth/2,(1-p.y)*viewport.clientHeight/2]
  }
  const tick=(dt=1/60)=>sea.tick(now+=dt,dt)
  const resize=(w,h)=>{viewport.clientWidth=w;viewport.clientHeight=h;sea.resize();tick(0)}
  return {sea,events,enter,tick,resize,project,get scene(){return scene},get hero(){return hero},get args(){return args}}
}
const meshes=object=>{
  const result=[]
  object.traverse(m=>{if(m.isMesh)result.push(m)})
  return result
}

test('Q07 · 离线样岛换区复用角色材质，销毁时仅释放自己的一份',async t=>{
  canvas(t)
  const before=globalThis.window
  globalThis.window={devicePixelRatio:1}
  t.after(()=>{
    if(before===undefined)delete globalThis.window
    else globalThis.window=before
  })
  // Stub only the adapter's WebGL context. Each captured scene contains the
  // real travelling character and real Three materials with dispose events.
  const url=new URL('../src/guide/qworld-viewer.js',import.meta.url).href
  const hook=registerHooks({resolve(specifier,context,next){
    if(context.parentURL===url&&specifier==='three')return {shortCircuit:true,
      url:'data:text/javascript,export class WebGLRenderer { constructor({canvas}){return canvas.renderer} }'}
    return next(specifier,context)
  }})
  const {createViewer}=await import(url).finally(()=>hook.deregister())
  const main=projectRegion(sample()),north=projectRegion(sample(),'north')
  function screen(){
    const renderer={setSize(){},setPixelRatio(){},disposed:0,dispose(){this.disposed++},
      render(scene){this.materials=new Set(meshes(scene.getObjectByName('风铃岛来客')).map(m=>m.material))}}
    return {clientWidth:980,clientHeight:610,renderer}
  }
  function monitor(materials){
    assert.ok(materials.size>1)
    const events=[]
    const listen=e=>events.push(e.target)
    for(const m of materials)m.addEventListener('dispose',listen)
    t.after(()=>{for(const m of materials)m.removeEventListener('dispose',listen)})
    return events
  }
  const shared=screen()
  const owner=createVoyage({canvas:shared,renderer:shared.renderer})
  const visitor=createVisitor({canvas:shared,renderer:shared.renderer})
  t.after(()=>{owner.dispose();visitor.dispose()})
  owner.enter('frontier',{island:main,preview:true});owner.tick()
  const common=shared.renderer.materials,sharedEvents=monitor(common)
  visitor.enter('reading',{motion:false});visitor.tick()
  assert.deepEqual(shared.renderer.materials,common)
  const open=()=>{
    const viewport=screen(),view=createViewer(viewport)
    t.after(()=>view.dispose())
    view.show(main)
    const {renderer}=viewport,materials=renderer.materials
    return {view,renderer,materials,events:monitor(materials)}
  }
  const a=open(),b=open()
  for(const m of a.materials)assert.ok(!b.materials.has(m)&&!common.has(m))
  for(const m of b.materials)assert.ok(!common.has(m))
  for(const district of [north,main,north]){
    a.view.show(district)
    assert.deepEqual(a.renderer.materials,a.materials)
    assert.equal(a.events.length,0)
  }
  function close(instance){
    const {view,renderer,events,materials}=instance
    view.dispose();view.dispose()
    assert.equal(renderer.disposed,1)
    assert.equal(events.length,materials.size)
    assert.deepEqual(new Set(events),materials)
  }
  close(a)
  b.view.show(north)
  assert.equal(b.events.length,0)
  close(b)
  close(open())
  owner.dispose();visitor.dispose()
  assert.equal(sharedEvents.length,0)
})

test('Q03 · 平面数据和三维相机使用同一片海，所有道路和地基的位置不漂移',()=>{
  for(const biome of biomes)for(const region of regions){
    const data=projectRegion(sample(biome),region)
    const a=survey(data),b=view(data)
    assert.ok(b.paths);assert.deepEqual({...b,edge:{...b.edge}},a)
    for(let j=0;j<160;j++){
      const angle=Math.PI*j/80
      assert.equal(shape(angle,a.phase,a.edge),bayShape(angle,b.phase,b.edge))
    }
  }
})

test('Q02 · 每层独立加窗和墙体，保留原有地基、屋顶轮廓、接待人脚下的净空及点击范围',t=>{
  canvas(t)
  for(const kind of stackable)for(const biome of ['coast','snow','night']){
    const data=projectRegion(sample(biome))
    let low
    for(let levels=1;levels<=3;levels++){
      const plot={slot:'center',name:'新馆',kind,color:'mint',...(levels===1?{}:{levels})}
      const k=kit({night:biome==='night'},{part:true})
      k.island=data
      try{
        const spec=venueSpec(kind,levels)
        const item=survey({...data,plots:[plot]}).layout[0]
        const obstacles=[]
        buildVenues(k,[item],obstacles)
        k.bake()
        for(const fn of k.frames)fn(.83)
        k.scene.updateMatrixWorld(true)
        assert.ok(!k.scene.background)
        assert.ok(!k.scene.children.some(o=>o.isLight))
        const parts=meshes(k.scene)
        assert.ok(parts.length>0&&parts.length<=3,kind+' 绘制批次超额')
        const {x,z,id,yaw}=item
        assert.equal(k.anchors[0].position.y,spec.anchor)
        assert.deepEqual(obstacles,[[x,z,spec.radius]])
        let triangles=0,top=0,solid=0
        const point=V()
        for(const m of parts){
          const a=m.geometry.attributes.position
          triangles+=(m.geometry.index??a).count/3
          assert.equal(m.userData.action,id)
          for(let i=0;i<a.count;i++){
            point.fromBufferAttribute(a,i).applyMatrix4(m.matrixWorld)
            const radius=Math.hypot(point.x-x,point.z-z)
            assert.ok(radius<2)
            if(point.y<=1.8)solid=Math.max(solid,radius)
            top=Math.max(top,point.y)
          }
        }
        assert.ok(solid<=spec.radius,kind+' 的门廊挡住脚步')
        assert.ok(top<spec.anchor,kind+' 的屋顶遮住招牌')
        if(levels===1)low={top,triangles}
        else{
          assert.ok(Math.abs(top-low.top-spec.rise)<.0001)
          assert.ok(triangles>low.triangles,kind+' 缺少加盖的门窗')
          assert.ok(triangles<=low.triangles+1200*(levels-1),kind+' 额外楼层过于复杂 '+(triangles-low.triangles))
        }
        const front=V(Math.sin(yaw),0,Math.cos(yaw))
        for(const {base,height} of spec.tiers){
          const src=V(x,base+height/2,z).addScaledVector(front,2.4)
          const hit=new Raycaster(src,front.clone().negate(),0,2.4).intersectObjects(parts,false)[0]
          assert.equal(hit?.object.userData.action,id)
        }
      }finally{k.dispose()}
    }
  }
})

// Track resources a real renderer would upload. Traveller materials are shared
// across scenes. All its geometries and the dedicated hosts' resources are owned.
function audit(root,hero){
  const owned=new Set(),shared=new Set(meshes(hero).map(m=>m.material)),released=new Set()
  if(root.background?.isTexture)owned.add(root.background)
  root.traverse(m=>{
    if(m.geometry&&!m.isSprite)owned.add(m.geometry)
    if(m.material&&!shared.has(m.material)){
      owned.add(m.material)
      if(m.material.map)owned.add(m.material.map)
    }
    if(m.isSkinnedMesh){
      if(!m.skeleton.boneTexture)m.skeleton.computeBoneTexture()
      owned.add(m.skeleton.boneTexture)
    }
  })
  for(const o of owned)o.addEventListener('dispose',()=>{
    assert.ok(!released.has(o),'重复释放资源 '+o.type)
    released.add(o)
  })
  return {get count(){return owned.size},get used(){return owned.size-released.size}}
}

test('Q07 · 三区九处反复往返。只装载当前岸，名签、实物、伙伴均能访问，离开回收所用资源',t=>{
  const r=rig(t),{sea,events}=r
  const island=sample(),counts=new Map()
  let previous,resources
  for(let n=0;n<3;n++)for(const region of regions){
    const data=projectRegion(island,region)
    assert.ok(previous?sea.update({island:data}):r.enter(data))
    if(previous){
      assert.equal(previous.children.length,0)
      assert.equal(resources.used,0)
    }
    r.tick()
    previous=r.scene
    resources=audit(r.scene,r.hero)
    const size=[meshes(r.scene).length,resources.count]
    if(!n)counts.set(region,size)
    else assert.deepEqual(size,counts.get(region))
    const {coast,obstacles,layout}=r.args
    const clear=p=>coast.inside(p)&&obstacles.every(([x,z,rad])=>Math.hypot(p.x-x,p.z-z)>=rad)
    const route=navigation(clear,.274)
    const hosts=r.scene.children.filter(o=>o.userData.host)
    assert.equal(hosts.length,3)
    assert.ok(route(r.hero.position,coast.center).length)
    assert.deepEqual(layout.map(p=>p.plot.venueId),data.plots.map(p=>p.venueId))
    for(const {x,z,yaw} of layout){
      const entry=V(x+2.01*Math.sin(yaw),0,z+2.01*Math.cos(yaw))
      assert.ok(clear(entry))
      assert.ok(route(coast.center,entry).length)
    }
    for(const [w,h] of [[1280,720],[320,568],[568,320]]){
      r.resize(w,h)
      assert.deepEqual(sea.places(),data.plots.map(p=>({id:'plot:'+p.slot,title:p.name})))
      for(const p of sea.spots()){
        assert.ok(p.x>0&&p.x<w&&p.y>0&&p.y<h)
        assert.ok(sea.pick(p.x,p.y))
        assert.equal(events.pop(),p.id)
      }
      for(const {x,z,id,plot} of layout){
        assert.ok(sea.pick(...r.project(x,.56,z)))
        assert.equal(events.pop(),id)
        const host=hosts.find(o=>o.userData.host===plot.host)
        assert.ok(sea.pick(...r.project(host.position.x,.84,host.position.z)))
        assert.equal(events.pop(),'host:'+plot.slot)
      }
    }
  }
  sea.leave()
  assert.equal(resources.used,0)
  assert.equal(sea.pick(40,40),false)
  assert.deepEqual(events,[])
})

test('Q07 · 更名、用途、换接待和加层只更新必要部分，行走不被打断，动画及点击不会遗留',t=>{
  const r=rig(t),{sea}=r,base=projectRegion(sample())
  assert.ok(r.enter(base))
  r.tick()
  const original=r.scene,hero=r.hero
  const find=id=>meshes(r.scene).filter(m=>m.userData.action===id)
  const first=find('plot:left'),neighbor=find('plot:center')
  const initialHosts=r.scene.children.filter(o=>o.userData.host)
  const map=original.getObjectByName('环岛浅滩')
  const state=audit(original,hero)
  assert.ok(sea.pick(...r.project(0,0,1.31)))
  r.tick(.08)
  const draft=structuredClone(base)
  Object.assign(draft.plots[0],{name:'临风小屋',action:'diary'})
  assert.ok(sea.update({island:structuredClone(draft)}));r.tick(.08)
  assert.ok(r.scene===original)
  assert.equal(state.used,state.count)
  assert.equal(sea.spots()[0].title,'临风小屋')
  assert.ok(!r.scene.getObjectByName('试航0'))
  draft.plots[0].host='hermes'
  assert.ok(sea.update({island:structuredClone(draft)}));r.tick(.08)
  assert.ok(first.every(m=>find('plot:left').includes(m)))
  for(const host of initialHosts)assert.ok(host.parent===null)
  assert.equal(r.scene.children.filter(o=>o.userData.host).length,3)
  const host=r.scene.children.find(o=>o.userData.host==='hermes')
  assert.ok(sea.pick(...r.project(host.position.x,.84,host.position.z)))
  assert.equal(r.events.pop(),'host:left')
  const old=sea.spots()[0]
  draft.plots[0].levels=2
  assert.ok(sea.update({island:structuredClone(draft)}));r.tick(.08)
  assert.ok(r.scene===original)
  assert.ok(r.hero===hero)
  assert.ok(hero.position.z<6)
  assert.ok(original.getObjectByName('环岛浅滩')===map)
  assert.ok(neighbor.every(m=>find('plot:center').includes(m)))
  assert.ok(!first.some(m=>meshes(r.scene).includes(m)))
  assert.ok(sea.spots()[0].y>old.y)
  const cafe=find('plot:right').find(m=>m.parent.userData.moves)
  const phase=cafe.matrixWorld.clone()
  draft.plots[1].color='honey'
  assert.ok(sea.update({island:structuredClone(draft)}));r.tick(.1)
  assert.ok(!neighbor.some(m=>meshes(r.scene).includes(m)))
  assert.ok(find('plot:right').includes(cafe))
  assert.ok(!cafe.matrixWorld.equals(phase))
  const label=sea.spots()[1]
  assert.ok(sea.pick(label.x,label.y))
  assert.equal(r.events.pop(),'plot:center')
  const bad=structuredClone(draft)
  bad.plots[1].levels=8
  assert.equal(sea.update({island:bad}),false)
  assert.deepEqual(sea.spots()[1],label)
  sea.leave()
  assert.equal(state.used,0)
})

test('Q02 · 搬到另一岸仍保留同一间屋子的细节，旧地块同名新建可单独辨认',t=>{
  canvas(t)
  function print(kind,venueId,seed,slot){
    const plot={slot,name:'同一招牌',kind,color:'mint',...(venueId?{venueId}:{})}
    const k=kit({night:false},{part:true})
    try{
      k.island={seed,biome:'forest'}
      // Compare meshes in the building's local frame, removing the effects
      // of a move and the yaw of its new street.
      buildVenues(k,[{plot,x:0,z:0,yaw:0,id:'plot:'+slot}])
      k.bake()
      for(const fn of k.frames)fn(.7)
      k.scene.updateMatrixWorld(true)
      const bytes=[]
      for(const m of meshes(k.scene)){
        for(const a of [m.geometry.attributes.position.array,m.geometry.attributes.color.array,new Float64Array(m.matrixWorld.elements)])
          bytes.push(Buffer.from(a.buffer,a.byteOffset,a.byteLength))
      }
      return Buffer.concat(bytes)
    }finally{k.dispose()}
  }
  for(const kind of kinds){
    const source=print(kind,'venue-A',9811,'left')
    assert.ok(source.equals(print(kind,'venue-A',823792242,'right')),kind+' 搬家后细节改变')
    assert.ok(!source.equals(print(kind,'venue-B',9811,'left')),kind+' 同名新建筑误用了旧外观')
  }
})

test('Q07 · 同一份可编辑输入不会改写已显示的场景，新编号只换自己的构件，撤回后仍能恢复',t=>{
  const r=rig(t),{sea}=r
  const data=projectRegion(sample())
  assert.ok(r.enter(data));r.tick()
  const interior=()=>meshes(r.scene).find(m=>m.userData.action==='plot:center')
  const across=()=>meshes(r.scene).find(m=>m.userData.action==='plot:left')
  const first=interior(),other=across()
  const stable=r.scene
  data.plots[1].venueId='new-house'
  data.plots[1].host='hermes'
  assert.equal(r.args.layout[1].plot.venueId,'v1')
  assert.ok(sea.update({island:data}));r.tick()
  assert.ok(stable===r.scene)
  assert.ok(first!==interior())
  assert.ok(other===across())
  assert.equal(r.args.layout[1].plot.venueId,'new-house')
  assert.ok(r.scene.children.some(m=>m.userData.host==='hermes'))
  const copy=interior()
  data.plots[1].venueId='v0'
  assert.equal(sea.update({island:data}),false)
  assert.ok(copy===interior())
  data.plots[1].venueId='v1'
  delete data.plots[1].levels
  assert.ok(sea.update({island:data}));r.tick()
  assert.ok(copy!==interior())
  assert.equal(r.args.layout[1].spec.levels,1)
  const patch=interior()
  data.plots[1].name='新招牌'
  assert.ok(sea.update({island:data}));r.tick()
  assert.ok(patch===interior())
  assert.equal(sea.spots()[1].title,'新招牌')
})
