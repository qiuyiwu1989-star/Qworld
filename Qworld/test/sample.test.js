import test from 'node:test'
import {strict as assert} from 'node:assert'
import {example,generateIsland,pack,unpack} from '../sample/island.js'
import {biomes,kinds,regions,regionOf,stackable,survey,projectRegion} from '../index.js'

test('Qworld · 换一座样岛保留三个可游览的片区，固定种子和编号可复建',()=>{
 const themes=new Set(),types=new Set(),shapes=new Set()
 for(let seed=1;seed<=192;seed++){
   const make=()=>{
     let id=0
     return generateIsland(seed,()=> '43c2a01b-604f-43ae-846b-'+String(++id).padStart(12,'0'))
   }
   const island=make()
   assert.deepEqual(make(),island)
   assert.deepEqual(unpack(pack(island)),island)
   themes.add(island.biome)
   assert.ok(island.plots.length>=5&&island.plots.length<=8)
   assert.ok(stackable.includes(island.plots.find(p=>p.slot==='center').kind))
   for(const p of island.plots)types.add(p.kind)
   for(const region of regions){
     const plan=survey(projectRegion(island,region))
     assert.ok(plan.layout.length>=1&&plan.layout.length<=3)
     assert.equal(plan.layout.length,island.plots.filter(p=>regionOf(p.slot)===region).length)
   }
   shapes.add(island.plots.map(p=>p.slot+'/'+p.kind).join('|'))
 }
 assert.deepEqual(themes,new Set(biomes))
 assert.deepEqual(types,new Set(kinds))
 assert.ok(shapes.size>180)
 assert.deepEqual(unpack(pack(example())),example())
})

test('Qworld · 样岛图纸只接受一座岛与示例接待人，保留编号，不替换正式手帐',()=>{
 const world=pack(example())
 assert.throws(()=>unpack({...world,islands:[]}),/一座/)
 assert.throws(()=>unpack({...world,islands:[example(),generateIsland(11)]}),/一座/)
 const other=structuredClone(world)
 other.islands[0].plots[0].host='private'
 assert.throws(()=>unpack(other),/伙伴/)
 const noIds=generateIsland(3)
 noIds.plots=[]
 assert.deepEqual(unpack(pack(noIds)),noIds)
 assert.throws(()=>unpack({format:1,atlas:world}),/格式/)
})
