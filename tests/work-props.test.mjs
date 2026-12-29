import test from 'node:test'
import assert from 'node:assert/strict'
import {Scene,Vector3,Raycaster,Box3} from 'three'
import {roster} from '../src/runtime/roster.js'
import {bot} from '../src/world/town-bot.js'
import {responsibility} from '../src/world/routines.js'
import {isWorkJob,workProps} from '../src/world/work-props.js'

const names=['版本对照卡','设计画板','电路扳手','记忆索引盒','摊开的书','样本放大镜']
const marker='不应出现在模型里的委托'
function record(id,status='running',extra={}){
  return {owner:id,team:[id],type:'task',status,title:marker,versions:[{actor:id,steps:[],text:marker}],...extra}
}
const duty=(id,...jobs)=>responsibility({jobs:jobs.filter(isWorkJob)},id)
function setup(t,i=0){
  const parent=new Scene(),id=roster[i].id,resident=bot(parent,[0,1,2,3,5,6][i])
  const props=workProps(resident,id)
  t.after(()=>{
    props.dispose()
    resident.traverse(m=>m.geometry?.dispose())
  })
  function frame(time=0,scale=32,hidden=false,still=false){
    const held=props.hold(time,scale,hidden,still)
    resident.userData.tick(still?0:time,0,props.kind===names[i],0,held)
    parent.updateMatrixWorld(true)
    return held
  }
  return {resident,id,props,frame}
}
const meshes=o=>{const items=[];o.traverse(m=>{if(m.isMesh)items.push(m)});return items}
const signature=o=>meshes(o).map(m=>m.matrixWorld.toArray())
const vec=(...args)=>new Vector3(...args)

test('只显示真实岗位的当前工作，排队、候场、交接、演练和闲置均不假忙',t=>{
  const {id,frame,props}=setup(t)
  assert.equal(frame(),null)
  const colleague=roster[1].id
  function expect(job,kind){
    props.set(duty(id,job))
    assert.equal(frame()?.name??'',kind)
  }
  for(const status of ['queued','accepted','cancelled','changes','rejected','tested'])expect(record(id,status),'')
  expect(record(id,'running',{type:'chat'}),'')
  for(const key of ['demo','test','simulated','trial','pair']){
    const practice=record(id,'running',{[key]:true})
    assert.ok(!isWorkJob(practice))
    expect(practice,'')
    const actual=duty(id,practice,record(id,'ready'))
    assert.equal(actual.badge,'交付')
    props.set(actual)
    assert.equal(frame().name,'交付信笺')
    props.set(responsibility({jobs:[practice]},id))
    assert.equal(frame(),null)
  }
  const job=record(colleague,'running',{type:'round',team:[colleague,id]})
  expect(job,'')
  job.versions[0].steps.push({actor:id})
  expect(job,'')
  job.versions[0].actor=id
  expect(job,names[0])
  job.status='blocked'
  expect(job,'遇阻提示牌')
  job.status='ready'
  expect(job,'')
  expect(record(id,'running',{skill:'test'}),names[0])
  props.set(duty(id))
  assert.equal(frame(),null)
})

test('六种工作实物有不同的手部动作，限制绘制成本、遮挡和可点击范围，不抄录文字',t=>{
  for(const [i] of roster.entries()){
    const {id,props,frame,resident}=setup(t,i)
    props.set(duty(id,record(id)))
    const prop=frame()
    assert.equal(prop.name,names[i])
    assert.equal(prop.parent,resident)
    assert.ok(!JSON.stringify(prop.toJSON()).includes(marker))
    const parts=meshes(prop)
    assert.equal(parts.length,2)
    assert.ok(parts.every(m=>!m.material.transparent&&m.material.depthWrite&&m.geometry.attributes.color))
    assert.ok(parts.reduce((n,m)=>n+m.geometry.attributes.position.count/3,0)<=1100)
    const motion=new Set()
    for(let k=0;k<61;k++){
      assert.equal(frame(k/10),prop)
      motion.add(parts[1].matrix.elements.join(','))
      const bounds=new Box3().setFromObject(prop,true)
      assert.ok(bounds.min.y>.2&&bounds.max.y<.91,prop.name+' 高度越界')
      assert.ok(bounds.min.x>-.53&&bounds.max.x<.53&&bounds.min.z>.21&&bounds.max.z<.78,prop.name+' 未在手边')
    }
    assert.ok(motion.size>8)
    const center=new Box3().setFromObject(parts[0],true).getCenter(vec())
    const ray=new Raycaster(center.clone().add(vec(0,.36,1)),vec(0,-.36,-1).normalize())
    const hit=ray.intersectObject(resident,true)[0]
    assert.ok(parts.includes(hit.object),prop.name+' 没有点到实物')
    let root=hit.object
    while(root.parent!==resident.parent)root=root.parent
    assert.equal(root,resident)
    frame(0,30,true)
    assert.ok(!ray.intersectObject(resident,true).some(h=>parts.includes(h.object)))
  }
})

test('停步、静止和远景不闪烁，状态切换与离开只释放自有资源',t=>{
  const {id,props,frame,resident}=setup(t,4)
  let suitReleases=0
  const count=()=>suitReleases++
  const suit=new Set(meshes(resident).map(m=>m.material))
  for(const m of suit)m.addEventListener('dispose',count)
  t.after(()=>{for(const m of suit)m.removeEventListener('dispose',count)})
  const releases=new Map()
  for(const [status,name] of [['running',names[4]],['ready','交付信笺'],['blocked','遇阻提示牌']]){
    props.set(duty(id,record(id,status)))
    const held=frame()
    assert.equal(held.name,name)
    for(const m of meshes(held)){
      for(const r of [m.geometry,m.material]){
        if(releases.has(r))continue
        releases.set(r,0)
        r.addEventListener('dispose',()=>releases.set(r,releases.get(r)+1))
      }
    }
    props.set(duty(id,record(id,status)))
    assert.equal(frame(2),held)
    assert.equal(frame(2,13),held)
    assert.equal(frame(2,8),null)
    assert.equal(frame(2,13),null)
    assert.equal(frame(2,30,true),null)
    assert.equal(held.parent,null)
    assert.equal(frame(2,30,false,true),held)
    const stationary=signature(resident)
    frame(18,30,false,true)
    assert.deepEqual(signature(resident),stationary)
  }
  props.dispose();props.dispose()
  assert.ok([...releases.values()].every(n=>n===1))
  assert.equal(frame(),null)
  assert.equal(suitReleases,0)
})

test('翻起的书页、索引卡和工具在低头时也与头盔留有间距',t=>{
  const up=vec(0,1,0),ray=new Raycaster(),v=vec(),tip=vec()
  for(const [i] of roster.entries()){
    const {id,props,frame,resident}=setup(t,i)
    const head=resident.children[0].children[0]
    props.set(duty(id,record(id)))
    for(let n=0;n<24;n++){
      const held=frame(n*.31)
      for(const mesh of meshes(held)){
        const attr=mesh.geometry.attributes.position
        tip.y=-Infinity
        for(let j=0;j<attr.count;j++){
          v.fromBufferAttribute(attr,j).applyMatrix4(mesh.matrixWorld)
          if(v.y>tip.y)tip.copy(v)
        }
        ray.set(v.set(tip.x,.43,tip.z),up)
        const underside=ray.intersectObject(head,true)[0]
        if(underside)assert.ok(underside.point.y>tip.y,held.name+' 碰到头盔')
      }
    }
  }
})
