import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {course,depart} from '../src/interface/sea-chart.js'
import {islandLimit,slots} from '../Qworld/schema.js'

function setup(flat=false){
 const log=[],atlas={islands:[],version:0,undo:null}
 const world={leave:()=>log.push('leave')}
 const c={state:()=>({atlas}),room:()=>'',flat:()=>flat,world:()=>flat?null:world,
  titles:{reading:'问津岛',makers:'工匠岛',memories:'拾光岛'},
  dismiss:()=>log.push('dismiss'),first:key=>log.push(['open',key]),
  roomOpen:key=>log.push(['room',key]),coast:{shore:'',region:'main',sail:(...args)=>log.push(args)}}
 return {c,log,atlas}
}
const island=(name,lots,legacy=false)=>({id:randomUUID(),name,seed:128,biome:'coast',
 plots:lots.map((slot,i)=>({slot,kind:'library',name:'书屋'+i,host:'fande',color:'blue',action:'meet',
  ...(!legacy&&{venueId:randomUUID()})}))})

test('航图 · 空手帐也有风铃岛及三座邻岛，室内按主岛定位',()=>{
 const {c,log}=setup()
 c.room=()=>'library'
 assert.equal(course(c).current.key,'wind')
 assert.deepEqual(course(c).ports.map(p=>p.name),['风铃岛','问津岛','工匠岛','拾光岛'])
 for(const key of ['reading','makers','memories'])assert.equal(depart(c,key),true)
 assert.ok(depart(c,'wind'))
 assert.deepEqual(log,[['room','reading'],['room','makers'],['room','memories'],'dismiss','leave'])
})

test('航图 · 旧图和内置同名岛按不同编号航行，满载不截断，预览和撤销快照不会成为航线',()=>{
 const {c,atlas,log}=setup()
 const old=island('风铃岛',['center'],true),same=island('问津岛',slots)
 atlas.islands=[old,same,...Array.from({length:islandLimit-2},(_,i)=>island('小岛'+i,[]))]
 atlas.undo={before:island('已收起',['center'])}
 const saved=structuredClone(atlas)
 c.room=()=>'frontier'
 c.coast.shore=same.id;c.coast.region='east'
 const {current,ports}=course(c)
 assert.equal(ports.length,4+islandLimit)
 assert.equal(current.key,same.id)
 assert.equal(current.region,'east')
 assert.deepEqual(current.areas,['main','north','east'])
 assert.deepEqual(ports[4].areas,['main'])
 assert.ok(depart(c,old.id,'main'))
 assert.ok(depart(c,same.id,'north'))
 assert.ok(depart(c,'reading'))
 assert.deepEqual(log,[[old.id,'main'],[same.id,'north'],['room','reading']])
 c.coast.previewing=true
 assert.equal(course(c).current,null)
 assert.equal(depart(c,atlas.undo.before.id),false)
 assert.deepEqual(atlas,saved)
})

test('航图 · 切换前复核已收起的片区和岛，不能按名称跳转，也不能借入口开其他页面',()=>{
 const {c,atlas,log}=setup()
 const draft=island('小岛',['east-center'])
 atlas.islands=[draft]
 const port=course(c).ports.at(-1)
 assert.equal(port.region,'east')
 draft.plots=[]
 assert.equal(depart(c,port.key,port.region),false)
 atlas.islands=[island('小岛',['east-center'])]
 for(const key of [port.key,'小岛','home','settings','visitor','constructor','__proto__'])assert.equal(depart(c,key),false)
 assert.deepEqual(log,[])
})

test('航图 · 平面手帐使用当前页的位置，失效片区重新定位，归航回到主岛地图',()=>{
 const {c,atlas,log}=setup(true)
 const record=island('晚风岛',['center','north-right'])
 atlas.islands=[record]
 assert.equal(course(c,{room:'makers'}).current.key,'makers')
 assert.equal(course(c,{id:record.id,region:'north'}).current.region,'north')
 assert.equal(course(c,{id:record.id,region:'east'}).current.region,'main')
 assert.equal(course(c,{id:randomUUID()}).current.key,'wind')
 assert.ok(depart(c,'wind'))
 assert.deepEqual(log,[['open','map']])
})
