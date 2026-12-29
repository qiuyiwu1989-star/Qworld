import {dayKey} from '../shared/catalog.js'
import {ticket,now,plain,must,checkIslandMeter} from './store.js'

const keepWindow=30*60*1000
function enabled(s){
 must(!s.settings.paused,'已暂停接单，请先在设置中恢复。',409)
 must(s.settings.limit>0&&s.settings.islandLimit>0,'岛上对话已关闭，请检查每日上限。',409)
}

// The public ledger records the device's usage. The separate one-time keys
// only exist inside this server instance. No question, answer or key goes
// into a journal until its owner explicitly chooses to keep a draft.
export function createIslandTurns({store,update,save}){
 const keys=new Map()
 let closed=false
 function prune(){
  for(const [key,turn] of keys)if(turn.expires!==undefined&&
   (turn.expires<=now()||turn.epoch!==store.islandEpoch))keys.delete(key)
 }
 function beginIsland(){
  must(!closed,'服务已停止',409)
  prune()
  const token=ticket(),turn={id:ticket(),epoch:store.islandEpoch}
  update(s=>{
   enabled(s)
   const at=now(),day=dayKey(at)
   must(s.islandUsage.filter(r=>r.day===day).length<s.settings.islandLimit,'今天的岛上对话已达上限。',409)
   s.islandUsage.push({id:turn.id,day,at,usage:[],stopped:false})
  })
  keys.set(token,turn)
  return token
 }
 function finishIsland(token,result){
  const turn=keys.get(token)
  must(turn&&turn.expires===undefined,'本轮对话已结束或凭据失效。',409)
  must(plain(result)&&typeof result.stopped==='boolean','请提供本轮对话的结束状态')
  const {usage,stopped}=result
  checkIslandMeter(usage)
  must(stopped||usage.length>0,'本轮没有本机推理回执，无法收稿。')
  const ended=now(),halted=stopped||turn.epoch!==store.islandEpoch
  update(s=>{
   const row=s.islandUsage.find(r=>r.id===turn.id)
   must(row&&row.ended===undefined,'本轮对话已结束或凭据失效。',409)
   row.usage=usage.map(({input,output})=>({input,output}))
   row.stopped=halted
   row.ended=ended
  })
  if(halted)keys.delete(token)
  else turn.expires=ended+keepWindow
 }
 function keepIsland(token,draft,continuity){
  prune()
  const turn=keys.get(token)
  must(turn&&turn.expires!==undefined,'本轮尚未完成、已收稿或凭据已失效。',409)
  const id=update(s=>{
   enabled(s)
   const row=s.islandUsage.find(r=>r.id===turn.id)
   must(row&&row.ended!==undefined&&!row.stopped&&!row.job&&row.usage.length,'这份原稿已收下或已失效。',409)
   row.job=save(s,draft,continuity)
   return row.job
  })
  keys.delete(token)
  return {id}
 }
 return {beginIsland,finishIsland,keepIsland,reset(){keys.clear()},shutdown(){closed=true;keys.clear()}}
}
