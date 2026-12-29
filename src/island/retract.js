import {where,venueKind,mentionsSign,quotesSign,here} from './site-words.js'
import {areaIn,areaOf} from './spatial.js'
import {localSlot,regionOf,regionNames} from '../../Qworld/regions.js'

const stop=/^(?:先|这次|那|好|我|嗯|算了|还是|就|请|暂时|等一下|刚才的|刚才那版|我这次|千万)*(?:算了|不要了|先不(?:改|建|拆|动|要)了?|不弄了|放弃(?:建造|草图|预览)?|取消(?:吧|建造|删除|拆除|改建|移除|这一版|草图|预览|操作)?|撤回(?:这次|提案|草图)?|别(?:动|拆|删|移除|收起|建|改)了?|不想(?:拆|删|改|建)了?|留着吧|不建了)[。吧！!， ]*$/
// SenseVoice sometimes writes “上一版” as “上衣版”. Match only inside
// a live, anchored proposal. Never rewrite the user's transcript.
export const earlierSketch=s=>/^(?:算了|我想|我|我觉得|还是|再|请|帮我|就|更|喜欢|比较喜欢|想看|用|选|要|那|给我|[，, ]){0,10}(?:回到?|改回|退回到?|还原到?|撤回到?|恢复到?|换回|看看|看|退到|回去看)?(?:上衣版|上一板|上[一1]?(?:个版本|版本|版|个方案|张草图|个草图|个样子|次那版|张|个|一步)|前一版|刚才那[个版张]|之前那[个版张]|改回去|退一步|撤销上一步)(?:的?草图|的?样子|更好|比较好|好看|吧|好|呢|啊|了|一点|[，、。！？.!? ])*$/.test(s)
export function retracts(s){
 const spoken=s.replace(/[，,\s]/g,'')
 return stop.test(s)||stop.test(spoken)||/^(?:算了|我|想|先|就|暂时|这次|还是)*(?:不想|不要|不|别)(?:再)?(?:造|建|盖|改建|动工)(?:岛|这个|这座岛)?了?(?:(?:刚刚|刚才)的?(?:方案|草图|预览)(?:也|都)?不要了)?[。！!吧]*$/.test(spoken)||/(?:别|不要|不用|无需|不必|不想|没有要|取消|不能|禁止|暂缓|先不|不许|并不|不再|不打算).{0,18}(?:删|拆|移除|收起|撤掉|去掉|推倒|拿走|撤下|移走|搬走)/.test(s)
}
const verb=/(?:拆掉|拆除|拆了|拆|删除|删掉|移除|收起来|收起|撤掉|撤下|去掉|拿走|推倒|搬走|移走|收走)/
const compact=s=>s.normalize('NFKC').toLowerCase().replace(/[「」『』“”‘’"'《》\s]/g,'')
function target(s){
 s=compact(s).replace(/^(?:(?:现在|麻烦你|请你|请|帮我|替我|给我|我想要|我想|我要|还是|我决定|我打算|我|先|把|将|直接|再|就))+/,'').replace(/[。.!！吧了]+$/,'')
 const parts=s.split(verb)
 if(parts.length!==2||parts.every(Boolean))return null
 return (parts[0]||parts[1]).replace(/^(?:整座|整个|全岛的)(?=.{1,12}岛$)|(?:整座|整个|全部)$/g,'')
}
// A removal must name exactly one existing object. Never infer the island
// from a mention of an unsupported thing on it (e.g. “拆掉岛上的栅栏”).
export function removalTarget(message,site){
 const clauses=message.split(/[,，。；;]/).map(v=>v.trim()).filter(Boolean)
 if(clauses.length>1){
  // Repeated emphasis is safe only when all explicit objects resolve to the
  // same building. “岛留着” is a restriction, never an operation.
  const keepIsland=clauses.some(c=>/^(?:岛|小岛|整座岛)(?:留着|别动|不动|保持不变)$/.test(c))
  const clausesWithAction=clauses.filter(c=>!/^(?:岛|小岛|整座岛)(?:留着|别动|不动|保持不变)$/.test(c))
  const candidates=clausesWithAction.map(c=>removalTarget(c.replace(/^只(?:要)?/,''),site))
  const first=candidates[0]
  return first&&!(keepIsland&&first.whole)&&candidates.every(a=>a&&a.whole===first.whole&&a.slot===first.slot)?first:null
 }
 const object=target(message)
 if(!object||!site)return null
 const {island,slot}=site
 const name=compact(island.name)
 const literal=island.plots.filter(p=>compact(p.name)===object&&mentionsSign(message,p.name))
 const exact=object===name&&mentionsSign(message,island.name)||/^(?:这座|这个|那个|那座|整座|整个|本|此)(?:小|海)?岛(?:屿)?$/.test(object)
 if(exact)return island.plots.some(p=>compact(p.name)===object)?null:{whole:true}
 if(literal.length)return literal.length===1?{slot:literal[0].slot}:null
 let rest=object
 if(rest.startsWith(name)&&mentionsSign(message,island.name))rest=rest.slice(name.length)
 else rest=rest.replace(/^(?:这座|这个|那座|那个|本|此)(?:小|海)?岛/,'')
 rest=rest.replace(/^(?:上面|上|里面|里|中(?!间))?的?/,'')
 const local=here(message)
 if(local)rest=rest.replace(/^(?:这里|这边|这间|这栋|这家|这一间|这一栋)的?(?=.+)/,'')
 const region=areaIn(rest)
 if(local&&region&&region!==areaOf(site))return null
 if(region&&rest.startsWith(regionNames[region]))rest=rest.slice(regionNames[region].length).replace(/^的?/,'')
 const side=rest.match(/^(?:左侧|左边|左面|右侧|右边|右面|中间|正中|中心|中央|东边|西边)的?/)?.[0]
 if(side)rest=rest.slice(side.length)
 const deictic=/^(?:这个|这栋|这间|那个|那间|那一栋|那座|那个建筑|这处|这里的建筑)$/.test(rest)
 if(!rest&&!side)return null
 let candidates=island.plots
 // An unqualified exact sign remains valid across the whole island. Relative
 // language ("中间的书屋") may only target the shore the owner is visiting.
 if(!local&&!region&&!side&&!deictic){
  const named=candidates.filter(p=>compact(p.name)===rest&&mentionsSign(message,p.name))
  if(named.length===1)return {slot:named[0].slot}
 }
 candidates=candidates.filter(p=>regionOf(p.slot)===(region||areaOf(site)))
 if(side)candidates=candidates.filter(p=>localSlot(p.slot)===where(side))
 if(!side&&deictic)candidates=candidates.filter(p=>p.slot===slot)
 if(!side&&slot&&/^这(?:一)?(?:栋|间|家)/.test(object))candidates=candidates.filter(p=>p.slot===slot)
 if(rest&&!deictic){
  const literal=candidates.filter(p=>compact(p.name)===rest&&mentionsSign(message,p.name))
  const kind=venueKind(rest)
  candidates=literal.length||quotesSign(message,rest)?literal:candidates.filter(p=>kind&&p.kind===kind)
 }
 return candidates.length===1?{slot:candidates[0].slot}:null
}
