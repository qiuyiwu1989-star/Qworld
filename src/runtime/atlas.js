import {isDeepStrictEqual} from 'node:util'
import {roster} from '../shared/catalog.js'
import {actions,biomes,colors,details,islandLimit,kinds,slots,validName} from '../shared/atlas.js'

export const emptyAtlas=()=>({version:0,islands:[],undo:null})
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
const exact=(v,keys)=>v!==null&&typeof v==='object'&&Object.getPrototypeOf(v)===Object.prototype&&
 Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k))
const list=(v,max)=>Array.isArray(v)&&v.length<=max&&Object.keys(v).length===v.length
const sameNames=items=>new Set(items.map(a=>a.name.normalize('NFKC').toLowerCase())).size!==items.length
const version=n=>Number.isSafeInteger(n)&&n>=0
const label=(before,after)=>!after?'移除'+before.name:(before?'改建':'建成')+after.name
const hostIds=roster.map(r=>r.id)

function checkIsland(a,must){
 const decor=a&&Object.hasOwn(a,'details')
 must(exact(a,['id','name','seed','biome','plots',...(decor?['details']:[])])&&typeof a.id==='string'&&uuid.test(a.id),'岛屿编号或字段无效')
 must(validName(a.name),'岛名须为 1 至 12 字，可使用中英文、数字和内部间隔符')
 must(Number.isInteger(a.seed)&&a.seed>0&&a.seed<=2147483647&&biomes.includes(a.biome),'岛屿地形或主题无效')
 if(decor)must(list(a.details,details.length)&&new Set(a.details).size===a.details.length&&a.details.every(k=>details.includes(k)),'岛屿点缀无效或重复')
 must(list(a.plots,slots.length),'每座岛最多三个场所')
 for(const p of a.plots){
  must(exact(p,['slot','kind','name','color','action','host']),'场所字段不完整或多余')
  must(validName(p.name),'场所名须为 1 至 12 字，可使用中英文、数字和内部间隔符')
  must(slots.includes(p.slot)&&kinds.includes(p.kind)&&colors.includes(p.color),'场所位置、类型或颜色无效')
  must(actions.includes(p.action)&&hostIds.includes(p.host),'请选择有效的互动和常住伙伴')
 }
 must(new Set(a.plots.map(p=>p.slot)).size===a.plots.length,'每块地只能安排一个场所')
 must(!sameNames(a.plots),'同一座岛的场所不能重名')
}
function checkIslands(islands,must){
 must(list(islands,islandLimit),'最多可建 '+islandLimit+' 座岛')
 for(const a of islands)checkIsland(a,must)
 must(new Set(islands.map(a=>a.id)).size===islands.length,'岛屿编号重复')
 must(!sameNames(islands),'岛屿重名，请换个名字')
}

// Retain just the last affected island and its position. Reconstruct and
// validate the previous list on import too, before it can ever be restored.
function previousIslands(atlas,must){
 const {islands,undo}=atlas
 const error='群岛撤销记录无效，请核对备份'
 must(exact(undo,['id','index','before','label'])&&atlas.version>0,error)
 const {id,index,before}=undo
 must(Number.isInteger(index)&&index>=0&&index<=islands.length,error)
 const current=islands.find(a=>a.id===id)
 must(!current||islands[index]===current,error)
 const prior=islands.slice()
 if(before===null){
  must(current&&index===islands.length-1,error)
  prior.pop()
 }else{
  checkIsland(before,must)
  must(before.id===id&&!isDeepStrictEqual(before,current),error)
  prior.splice(index,current?1:0,before)
 }
 must(undo.label===label(before,current),error)
 checkIslands(prior,must)
 return prior
}
export function checkAtlas(atlas,must){
 must(exact(atlas,['version','islands','undo'])&&version(atlas.version),'群岛存档字段或版本无效')
 checkIslands(atlas.islands,must)
 if(atlas.undo!==null)previousIslands(atlas,must)
}
function advance(n,must){
 must(version(n+1),'群岛版本超出范围，请核对存档')
 return n+1
}
export function restoreAtlas(next,previous,must){
 if(!next.atlas&&!previous.atlas)return
 const atlas=next.atlas??=emptyAtlas()
 atlas.version=advance(Math.max(atlas.version,previous.atlas?.version??0),must)
}

// Called inside store.edit. Only the server supplies an island. The owner
// can undo by version alone, never by supplying a replacement snapshot.
export function editAtlas(s,b,undo,must){
 must(exact(b,undo?['version']:['version','island','remove'])&&version(b.version),'请核对本次建造请求和群岛版本')
 const atlas=s.atlas??=emptyAtlas()
 must(b.version===atlas.version,'群岛已经变化，请重新查看后再确认',409)
 const next=advance(atlas.version,must)
 let id,removed
 if(undo){
  must(atlas.undo,'暂时没有可以撤销的建造',409)
  id=atlas.undo.id
  removed=atlas.undo.before===null
  atlas.islands=previousIslands(atlas,must)
  atlas.undo=null
 }else{
  must(typeof b.remove==='boolean','请明确本次建造操作')
  checkIsland(b.island,must)
  id=b.island.id
  removed=b.remove
  const islands=atlas.islands
  const found=islands.findIndex(a=>a.id===id)
  const index=found<0?islands.length:found
  const before=islands[index]??null
  const after=removed?null:structuredClone(b.island)
  if(removed)must(before&&isDeepStrictEqual(before,b.island),'待移除的岛屿与当前记录不一致，请重新核对',409)
  else must(!isDeepStrictEqual(before,after),'岛屿没有变化，无需重复建造',409)
  islands.splice(index,before?1:0,...(after?[after]:[]))
  checkIslands(islands,must)
  atlas.undo={id,index,before,label:label(before,after)}
 }
 atlas.version=next
 return {id,version:next,removed}
}
