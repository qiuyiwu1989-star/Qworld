// Pure data contract. Host identities come from the owner of the world.
// No rendering, model access, data migration or persistence runs in a validator.
import {slots,localSlots} from './regions.js'
export {slots}

export const islandLimit=12
export const biomes=Object.freeze(['coast','forest','blossom','autumn','snow','night'])
export const details=Object.freeze(['flowers','fireflies','lights','bunting'])
export const kinds=Object.freeze(['cottage','library','cafe','studio','workshop','lighthouse','garden','stage','observatory'])
export const stackable=Object.freeze(['cottage','library','studio','cafe'])
export const colors=Object.freeze(['blue','mint','coral','honey','violet','rose'])
export const actions=Object.freeze(['meet','library','diary','exhibits','progress','skills','compose','memory','timeline','talk'])

// Count characters, not UTF-16 units. A separator only belongs between words.
const label=/^[\p{Unified_Ideograph}〇a-zA-Z0-9]+(?:[ ·・—-][\p{Unified_Ideograph}〇a-zA-Z0-9]+)*$/u
export const validName=name=>typeof name==='string'&&name.length<=24&&[...name].length<=12&&label.test(name)
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
const validId=id=>typeof id==='string'&&uuid.test(id)
const exact=(v,keys)=>v!==null&&typeof v==='object'&&Object.getPrototypeOf(v)===Object.prototype&&
 Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k))
const list=(v,max)=>Array.isArray(v)&&v.length<=max&&Object.keys(v).length===v.length&&Array.from(v.keys()).every(i=>Object.hasOwn(v,i))
const sameNames=items=>new Set(items.map(a=>a.name.normalize('NFKC').toLowerCase())).size!==items.length
const unique=items=>new Set(items).size===items.length
const venueKeys=['slot','kind','name','color','action','host']

export function checkIsland(a,must,hostIds){
 const decor=a&&Object.hasOwn(a,'details')
 must(exact(a,['id','name','seed','biome','plots',...(decor?['details']:[])])&&validId(a.id),'岛屿编号或字段无效')
 must(validName(a.name),'岛名须为 1 至 12 字，可使用中英文、数字和内部间隔符')
 must(Number.isInteger(a.seed)&&a.seed>0&&a.seed<=2147483647&&biomes.includes(a.biome),'岛屿地形或主题无效')
 if(decor)must(list(a.details,details.length)&&unique(a.details)&&a.details.every(k=>details.includes(k)),'岛屿点缀无效或重复')
 must(list(a.plots,slots.length),'每座岛最多九个场所')
 // An untouched legacy island has only main-shore, single-level structures.
 // A new or edited island has a stable identity for every occupied lot.
 const hasIds=a.plots.some(p=>p&&Object.hasOwn(p,'venueId'))
 for(const p of a.plots){
  const tall=p&&Object.hasOwn(p,'levels')
  must(exact(p,[...venueKeys,...(hasIds?['venueId']:[]),...(tall?['levels']:[])]),'场所字段不完整或多余')
  must(hasIds?validId(p.venueId):localSlots.includes(p.slot)&&!tall,'请核对场所编号')
  must(validName(p.name),'场所名须为 1 至 12 字，可使用中英文、数字和内部间隔符')
  must(slots.includes(p.slot)&&kinds.includes(p.kind)&&colors.includes(p.color),'场所位置、类型或颜色无效')
  if(tall)must(stackable.includes(p.kind)&&(p.levels===2||p.levels===3),'只有小屋、书屋、画室和咖啡馆可加到二层或三层')
  const allowed=typeof p.host==='string'&&(Array.isArray(hostIds)?hostIds.includes(p.host):hostIds instanceof Set&&hostIds.has(p.host))
  must(actions.includes(p.action)&&allowed,'请选择有效的互动和常住伙伴')
 }
 if(hasIds)must(unique([a.id,...a.plots.map(p=>p.venueId)]),'场所编号重复')
 must(unique(a.plots.map(p=>p.slot)),'每块地只能安排一个场所')
 must(!sameNames(a.plots),'同一座岛的场所不能重名')
}

export function checkIslands(islands,must,hostIds){
 must(list(islands,islandLimit),'最多可建 '+islandLimit+' 座岛')
 for(const a of islands)checkIsland(a,must,hostIds)
 const ids=islands.map(a=>a.id)
 must(unique(ids),'岛屿编号重复')
 must(unique([...ids,...islands.flatMap(a=>a.plots.map(p=>p.venueId).filter(Boolean))]),'场所编号重复')
 must(!sameNames(islands),'岛屿重名，请换个名字')
}
