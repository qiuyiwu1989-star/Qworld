import {isDeepStrictEqual} from 'node:util'
import {roster} from '../shared/catalog.js'
import {checkIsland,checkIslands} from '../../Qworld/schema.js'
import {pruneContinuity} from '../projects/continuity.js'

export const emptyAtlas=()=>({version:0,islands:[],undo:null})
const exact=(v,keys)=>v!==null&&typeof v==='object'&&Object.getPrototypeOf(v)===Object.prototype&&
 Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k))
const version=n=>Number.isSafeInteger(n)&&n>=0
const label=(before,after)=>!after?'移除'+before.name:(before?'改建':'建成')+after.name
const hostIds=roster.map(r=>r.id)

// A legacy island only acquires IDs as part of a real change. Editing a
// proposal and returning to the old appearance must not consume its undo.
export function sameBuild(before,after){
 if(before?.plots.length&&!before.plots[0].venueId&&after?.plots[0]?.venueId){
  return isDeepStrictEqual(before,{...after,plots:after.plots.map(({venueId,...p})=>p)})
 }
 return isDeepStrictEqual(before,after)
}
function checkLineage(before,after,must){
 if(before?.plots[0]?.venueId&&after?.plots.length)must(!!after.plots[0].venueId,'改建时场所编号不能丢失')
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
  checkIsland(before,must,hostIds)
  must(before.id===id&&!sameBuild(before,current),error)
  checkLineage(before,current,must)
  prior.splice(index,current?1:0,before)
 }
 must(undo.label===label(before,current),error)
 checkIslands(prior,must,hostIds)
 return prior
}
export function checkAtlas(atlas,must){
 must(exact(atlas,['version','islands','undo'])&&version(atlas.version),'群岛存档字段或版本无效')
 checkIslands(atlas.islands,must,hostIds)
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
  pruneContinuity(s,must,false)
 }else{
  must(typeof b.remove==='boolean','请明确本次建造操作')
  checkIsland(b.island,must,hostIds)
  id=b.island.id
  removed=b.remove
  const islands=atlas.islands
  const found=islands.findIndex(a=>a.id===id)
  const index=found<0?islands.length:found
  const before=islands[index]??null
  const after=removed?null:structuredClone(b.island)
  if(removed)must(before&&isDeepStrictEqual(before,b.island),'待移除的岛屿与当前记录不一致，请重新核对',409)
  else{
   checkLineage(before,after,must)
   must(!sameBuild(before,after),'岛屿没有变化，无需重复建造',409)
  }
  // Drop only the expired undo's links. A just-removed venue is still in
  // this snapshot and can recover its project with this construction's undo.
  pruneContinuity(s,must,false)
  islands.splice(index,before?1:0,...(after?[after]:[]))
  checkIslands(islands,must,hostIds)
  atlas.undo={id,index,before,label:label(before,after)}
 }
 atlas.version=next
 return {id,version:next,removed}
}
