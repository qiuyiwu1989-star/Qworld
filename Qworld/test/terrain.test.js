import assert from 'node:assert/strict'
import test from 'node:test'
import {survey,validIsland,venueSpec,tidal,shorePoint} from '../terrain.js'
import {localSlots,projectRegion,regions,slots} from '../regions.js'
import {biomes,kinds,stackable} from '../schema.js'

const one=(slot='center',changes={})=>({slot,name:'潮声书屋',kind:'library',color:'blue',...changes})
const legacy={seed:179,biome:'forest',plots:[one()]}
const near=(a,b,tolerance=1e-11)=>assert.ok(Math.abs(a-b)<tolerance,a+' ≠ '+b)

test('Q03 · 主岸保留旧种子的地块、道路和海岸，地块与片区彼此独立',()=>{
  const base=survey(legacy)
  assert.equal(base.phase,2.5009627537887527)
  assert.deepEqual(base.edge,{x:.052,y:.088,z:3,w:.1829091389912476})
  assert.deepEqual(base.lots,[
    {slot:'left',x:-4.550759503473527,z:.8722033886122517,yaw:.33579607157595454},
    {slot:'center',x:.19046659661689772,z:-2.61820676632924,yaw:.02611592103540897},
    {slot:'right',x:4.1900571379926985,z:.6271216430747881,yaw:-.3484115559756756}
  ])
  const island={...legacy,plots:slots.map((s,i)=>one(s,{name:'楼'+i,venueId:'v'+i,levels:2}))}
  const copy=structuredClone(island),plans=regions.map(id=>survey(projectRegion(island,id)))
  assert.deepEqual(plans[0].lots,base.lots)
  assert.deepEqual(plans[0].paths,base.paths)
  assert.equal(new Set(plans.map(p=>JSON.stringify(p.lots))).size,regions.length)
  for(const [i,plan] of plans.entries()){
    assert.equal(plan.layout.length,3)
    assert.deepEqual(plan.layout.map(l=>l.slot),localSlots)
    assert.deepEqual(plan.layout.map(l=>l.plot.venueId),island.plots.slice(i*3,i*3+3).map(p=>p.venueId))
    assert.deepEqual(plan.vacant,[])
    const {lots,paths}=survey({...projectRegion(island,regions[i]),plots:[]})
    assert.deepEqual(plan.lots,lots)
    assert.deepEqual(plan.paths,paths)
    assert.deepEqual(plan,JSON.parse(JSON.stringify(plan)))
  }
  plans[0].layout[0].plot.name='另一个名字'
  plans[0].land[0]=0
  assert.deepEqual(copy,island)
  assert.deepEqual(base,survey(legacy))
})

test('Q02 · 九种造型共用地基与名签参数，只有四类能插入二、三楼',()=>{
  assert.equal(kinds.length,9)
  for(const kind of kinds){
    const base=venueSpec(kind)
    assert.equal(base.levels,1)
    assert.equal(base.rise,0)
    assert.equal(base.tiers.length,0)
    assert.ok(base.footing>0&&base.footing<base.radius&&base.radius<=2)
    if(!stackable.includes(kind)){
      assert.throws(()=>venueSpec(kind,2),RangeError)
      continue
    }
    for(const levels of [2,3]){
      const spec=venueSpec(kind,levels)
      assert.equal(spec.radius,base.radius)
      assert.equal(spec.footing,base.footing)
      assert.ok(spec.anchor>base.anchor)
      assert.equal(spec.tiers.length,levels-1)
      near(spec.anchor,base.anchor+spec.rise)
      near(spec.rise,spec.tiers.reduce((sum,t)=>sum+t.height,0))
      assert.deepEqual(spec,survey({...legacy,plots:[one('left',{kind,levels})]}).layout[0].spec)
    }
  }
  for(const x of ['__proto__','prototype','toString','office',undefined])assert.throws(()=>venueSpec(x),RangeError)
  for(const x of [0,4,2.1,null,'3',Infinity])assert.throws(()=>venueSpec('library',x),RangeError)
})

test('Q03 · 非单区、越界、缺漏、重复和无效楼层的数据在绘制前拒绝',()=>{
  assert.equal(validIsland(legacy),true)
  for(const raw of [
    null,{}, {...legacy,plots:Array(2)}, {...legacy,biome:'__proto__'}, {...legacy,seed:Infinity},
    ...[[one('north-left')],[one('left'),one('left')],[one(),undefined],
      [one('center',{kind:'toString'})],[one('right',{name:' '})],
      [one('left',{kind:'stage',levels:2})],[one('left',{levels:1})],
      [one('left',{levels:'3'})],[one('left',{levels:4})]].map(plots=>({...legacy,plots}))
  ]){
    assert.equal(validIsland(raw),false)
    assert.throws(()=>survey(raw),RangeError)
  }
})

test('Q03 · 六种地形全区都留有栈桥、广场、地基和可步行的入户道路',()=>{
  const plots=slots.map((s,i)=>one(s,{kind:kinds[i]}))
  for(const biome of biomes)for(const region of regions)for(let seed=1;seed<=48;seed++){
    const plan=survey(projectRegion({biome,seed,plots},region))
    assert.equal(plan.paths.length,4)
    for(let i=0;i<32;i++){
      const a=i*Math.PI/16
      const p=shorePoint(plan,a)
      near(tidal(plan,p.x,p.z),0)
      for(const {x,z,spec} of plan.layout){
        const r=Math.max(spec.radius,1.94)
        assert.ok(tidal(plan,x+r*Math.sin(a),z+r*Math.cos(a))<-.042)
      }
    }
    for(const path of plan.paths){
      const end=path.slot==='dock'?{x:0,z:6.22}:plan.lots.find(p=>p.slot===path.slot)
      assert.ok(path.points.length>=10)
      const last=path.points.at(-1)
      near(path.points[0].x,plan.center.x)
      near(path.points[0].z,plan.center.z)
      near(last.x,end.x)
      near(last.z,end.z)
      for(const p of path.points){
        assert.ok(p.width>0&&tidal(plan,p.x,p.z)<-.051)
        for(const {slot,x,z,spec} of plan.layout)if(slot!==path.slot)
          assert.ok(Math.hypot(p.x-x,p.z-z)>spec.radius+p.width/2)
      }
    }
  }
})
