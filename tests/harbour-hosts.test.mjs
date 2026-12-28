import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {welcomeHosts} from '../src/world/harbour-hosts.js'
import {bot,colors} from '../src/world/town-bot.js'
import {roster} from '../src/runtime/roster.js'
import {navigation} from '../src/world/navigation.js'
import {survey} from '../src/voyage/frontier-land.js'
import {createVoyage} from '../src/voyage/voyage.js'

const slots=['left','center','right']
const trio=['fande','kimi-code','codex-iMacm5']
const forms=['library','lighthouse','cafe','cottage','workshop','stage','studio','garden','observatory']
const V=(...v)=>new T.Vector3(...v)
function island(hosts=trio,seed=5513,biome='blossom',offset=0){
  return {biome,seed,plots:hosts.map((host,i)=>({
    slot:slots[i],kind:forms[offset+i],color:'blue',name:'海风',host
  }))}
}
function rig(hosts=trio,motion=true){
  const {layout}=survey(island(hosts))
  const scene=new T.Scene(),hero=new T.Group()
  hero.position.set(0,.15,7.47)
  const coast={center:V(0,0,1.31),inside:()=>true,height:()=>.048}
  const obstacles=layout.map(({x,z})=>[x,z,1.85])
  const welcome=welcomeHosts({scene,layout,coast,obstacles,hero,motion})
  return {layout,scene,hero,coast,obstacles,welcome,roots:scene.children.slice()}
}
function shape(root){
  root.updateMatrixWorld(true)
  const result=[]
  root.traverse(o=>{if(o.isBone)result.push(...o.matrixWorld.elements)})
  return result
}

test('只接待正式成员，同一个人多个地点只有一份实体，未知身份或空地不增加障碍',()=>{
  for(const hosts of [[],[undefined,'codex','__proto__'],['fande','fande','visitor']]){
    const {welcome,roots,obstacles}=rig(hosts)
    const n=hosts[0]==='fande'?1:0
    assert.equal(roots.length,n)
    assert.equal(obstacles.length,hosts.length+n)
    if(n)assert.equal(roots[0].userData.action,'host:left')
    welcome.dispose()
  }
  const {layout}=survey(island(['fande','fande']))
  const scene=new T.Scene(),obstacles=[]
  const coast={inside:({z})=>z<0,height:()=>0,center:V(0,0,1.31)}
  const hosts=welcomeHosts({scene,obstacles,layout,coast,hero:V(0,0,7)})
  assert.deepEqual(scene.children.map(p=>p.userData.action),['host:center'])
  hosts.dispose()
})

test('六位接待人的颜色与主岛一致，实体与发光灯各合并一次，低动态完全静止',()=>{
  for(const [i,{id,name}] of roster.entries()){
    const {roots,welcome,hero,scene}=rig([id],false)
    const [root]=roots
    assert.equal(root.name,name)
    assert.equal(root.userData.host,id)
    const meshes=[]
    root.traverse(o=>{if(o.isMesh)meshes.push(o)})
    assert.equal(meshes.length,3)
    assert.ok(meshes.every(o=>o.userData.action==='host:left'))
    const skins=meshes.filter(m=>m.isSkinnedMesh)
    assert.equal(skins.length,2)
    assert.equal(skins[0].skeleton,skins[1].skeleton)
    const coat=skins.find(m=>!m.material.isMeshBasicMaterial).geometry.attributes.color
    const color=new T.Color(colors[[0,1,2,3,5,6][i]])
    let found=false
    for(let j=0;j<coat.count&&!found;j++){
      const c=new T.Color().fromBufferAttribute(coat,j)
      found=c.getHex()===color.getHex()
    }
    assert.ok(found,name+' 外壳颜色不符')
    const initial=shape(root)
    hero.position.copy(root.position).add(V(-1.25,0,1.26))
    for(let n=0;n<20;n++)welcome.tick(391+n*.1,.1)
    assert.deepEqual(shape(root),initial)
    welcome.dispose()
    assert.equal(scene.children.length,0)
  }
})

test('靠近转身并且只招手一次，离开后能再次打招呼，不调行走与工作动作',()=>{
  const {roots:[root],hero,welcome}=rig(['claude'])
  const initial=shape(root),idle=root.rotation.y,poses=[]
  const animate=root.userData.tick
  root.userData.tick=(t,walking,working,wave)=>{
    assert.equal(walking,false)
    assert.equal(working,false)
    assert.ok(wave>=0&&wave<=1)
    poses.push(wave)
    animate(t,walking,working,wave)
  }
  let time=0
  function advance(count){
    for(let i=0;i<count;i++)welcome.tick(time+=.05,.05)
  }
  advance(3)
  assert.deepEqual(poses,[0,0,0])
  hero.position.copy(root.position).add(V(-1.46,0,1.67))
  advance(17)
  assert.equal(poses.at(-1),1)
  assert.ok(Math.abs(root.rotation.y-Math.atan2(-1.46,1.67))<.025)
  assert.notDeepEqual(shape(root),initial)
  advance(36)
  assert.equal(poses.at(-1),0)
  for(const d of [3.1,2.4,3.05,2.02]){
    hero.position.copy(root.position).add(V(0,0,d))
    advance(10)
    assert.equal(poses.at(-1),0)
  }
  hero.position.set(0,0,8)
  advance(30)
  assert.ok(Math.abs(root.rotation.y-idle)<.001)
  hero.position.copy(root.position).add(V(.2,0,1.83))
  advance(16)
  assert.equal(poses.at(-1),1)
  welcome.dispose()
})

test('离岛释放自有皮肤、骨骼纹理和障碍圈，保留原始 town-bot 材质和外部物件',()=>{
  const source=bot(new T.Group(),5)
  const shared=new Set(),owned=new Set(),freed=[]
  source.traverse(m=>{if(m.isMesh)shared.add(m.material)})
  const {roots,welcome,scene,obstacles}=rig()
  const foreign=new T.Group(),circle=[8,-3,.82]
  scene.add(foreign);obstacles.push(circle)
  for(const root of roots)root.traverse(m=>{
    if(!m.isMesh)return
    owned.add(m.geometry);owned.add(m.material)
    if(m.isSkinnedMesh){
      if(!m.skeleton.boneTexture)m.skeleton.computeBoneTexture()
      owned.add(m.skeleton.boneTexture)
    }
  })
  const release=e=>freed.push(e.target)
  for(const r of [...shared,...owned])r.addEventListener('dispose',release)
  try{
    welcome.dispose()
    welcome.tick(10,.05)
    welcome.dispose()
    assert.equal(freed.length,owned.size)
    assert.equal(new Set(freed).size,owned.size)
    assert.ok(freed.every(resource=>owned.has(resource)&&!shared.has(resource)))
    assert.equal(scene.children.length,1)
    assert.equal(scene.children[0],foreign)
    assert.equal(obstacles.length,4)
    assert.equal(obstacles.at(-1),circle)
  }finally{
    for(const r of [...shared,...owned])r.removeEventListener('dispose',release)
    source.traverse(m=>m.geometry?.dispose())
  }
})

test('六类真实地形和九种门面。花丛密集地块可见、可点、可到达，未注入的访客窗口没有接待人',t=>{
  // The renderer only records the live Three scene/camera. All construction,
  // ray intersections, joints, collision checks and navigation are real.
  const previous=globalThis.document
  const gradient={addColorStop(){}}
  const context=new Proxy({createRadialGradient:()=>gradient,createLinearGradient:()=>gradient,
    measureText:()=>({width:12})},{get:(obj,key)=>obj[key]??(()=>{})})
  globalThis.document={createElement:()=>({getContext:()=>context})}
  let scene,camera,coast,obstacles,layout,hit
  const canvas={clientWidth:1180,clientHeight:720}
  const renderer={render(s,c){scene=s;camera=c;s.updateMatrixWorld(true)}}
  const sea=createVoyage({canvas,renderer,onAction:id=>hit=id})
  function inject(args){
    ;({coast,layout,obstacles}=args)
    return welcomeHosts(args)
  }
  t.after(()=>{
    sea.dispose()
    if(previous===undefined)delete globalThis.document
    else globalThis.document=previous
  })
  // The old all-or-nothing foliage test dropped greeters on these islands.
  const seeds=[['coast',2199114855],['blossom',2513274120],['night',942477795],
    ['snow',1256637060],['forest',51394261],['autumn',-851]]
  for(const [j,[biome,seed]] of seeds.entries()){
    const data=island(trio,seed,biome,(j%3)*3)
    assert.ok(sea.enter('frontier',{island:data,preview:true,welcomeHosts:inject}))
    sea.tick(1,1/60)
    const people=scene.children.filter(m=>m.userData.host)
    assert.equal(people.length,3,biome+' 出现空门')
    const clear=({x,z})=>coast.inside({x,z})&&!obstacles.some(([a,b,r])=>Math.hypot(x-a,z-b)<r)
    const route=navigation(clear,.274)
    assert.ok(route(V(0,.15,7.487),coast.center).length)
    const decor=scene.children.filter(m=>m.isMesh&&!m.userData.action&&m.material.isMeshStandardMaterial)
    for(const lot of layout){
      const root=people.find(p=>p.userData.host===lot.plot.host),p=root.position
      assert.ok(p.z>lot.z+1.24)
      assert.ok(Math.abs(p.x-lot.x)>1.26)
      const entrance=V(lot.x+2.01*Math.sin(lot.yaw),0,lot.z+2.01*Math.cos(lot.yaw))
      assert.ok(clear(entrance))
      assert.ok(route(coast.center,entrance).length)
      const target=p.clone().add(V(0,.84,0))
      const direction=camera.getWorldDirection(V())
      const ray=new T.Raycaster(target.clone().addScaledVector(direction,-16),direction,0,15.61)
      assert.equal(ray.intersectObjects(decor,false).length,0)
      for(const [w,h] of [[1180,720],[320,568]]){
        canvas.clientWidth=w;canvas.clientHeight=h;sea.resize();sea.tick(1.3,1/60)
        const q=target.clone().project(camera)
        hit=null
        assert.ok(sea.pick((1+q.x)*w/2,(1-q.y)*h/2))
        assert.equal(hit,'host:'+lot.plot.slot)
      }
    }
    const old=scene
    sea.leave()
    assert.equal(old.children.length,0)
  }
  assert.ok(sea.enter('frontier',{island:island(),preview:true}))
  sea.tick(1)
  assert.equal(scene.children.some(m=>m.userData.host),false)
})
