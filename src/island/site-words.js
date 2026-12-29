import {roster} from '../runtime/roster.js'
import {validName} from '../shared/atlas.js'
import {areaIn,heightOf} from './spatial.js'
import {regions,regionNames} from '../../Qworld/regions.js'

// Names, quoted examples and negations should never turn into extra buildings.
const kinds={
 library:'读书小屋|阅读小屋|藏书阁|图书馆|图书室|图书屋|图书角|读书角|读书馆|阅览室|读书室|书屋|书店|书房|书吧|书舍|阅读室|阅读馆',
 cafe:'咖啡(?:屋|馆|店|厅|吧|小屋|角|空间)|茶室|茶屋|茶馆|茶舍',
 studio:'美术馆|美术室|美术工作室|展览馆|展览室|展厅|展馆|画室|画廊|艺术馆|工作室|设计室|艺术空间',
 workshop:'风车工坊|风车|工坊|工房|工场|实验室|创客空间|制造所|研究所',
 lighthouse:'灯塔|灯台|导航塔',
 garden:'花园|花圃|庭院|植物园|果园|小公园|菜园|花田',
 stage:'露天剧场|剧院|剧场|舞台|音乐厅|演讲厅|讲堂|广场|圆桌厅|会议室|议事厅',
 observatory:'天文台|观景台|观星台|观测站|观星塔|瞭望台|望星台|星象馆|天文馆',
 cottage:'木屋|屋子|小房间|小房舍|居所|住宅|房子|房屋|小屋|房间|小房子|小房|小木房|别墅|办公室|会客厅|度假屋|民宿|小楼|树屋|小院|(?<=[个间座栋的])家(?!人|庭|长|具)'
}
const types=Object.entries(kinds).map(([key,source])=>[key,new RegExp('^(?:'+source+')$')])
export const venueKind=text=>text==='家'?'cottage':types.find(([,regex])=>regex.test(text))?.[0]
const venues=new RegExp(Object.values(kinds).join('|'),'gu')
export const hasVenue=s=>s.search(venues)>=0
const environments={
 night:/星空|夜空|星夜|夜里|满天星|繁星|夜晚|夜色|夜景|黑夜|银河|星光|夜间|月夜/,
 snow:/雪景|雪地|积雪|冰雪|下雪|白雪|雪山|冬天|冬季|飘雪|冬日|飘起.{0,3}雪|雪岛/,
 blossom:/樱花|樱树|樱岛|粉樱|春天|春日|春季|如春|早春|花海|樱林|落樱/,
 autumn:/秋天|秋季|秋色|秋日|深秋|枫树|枫叶|枫林|红枫|金秋|红叶/,
 forest:/松林|森林|绿林|树林|密林|林间|丛林|树木|林中|松树|林地|竹林|绿树/,
 coast:/海滨|海边|海风|沙滩|海滩|海湾|海岸|海景|沙洲|晴天|白天|夏天|夏日|海畔|临海/
}
const tones={
 blue:/天蓝|蓝色|蔚蓝|海蓝|深蓝|浅蓝|湛蓝|蓝顶|蓝瓦|蓝屋|蓝的|蓝$/u,
 mint:/薄荷|青绿|青色|绿(?:色|屋|瓦|顶|的|$)|翠绿|墨绿|浅绿|松绿/u,
 coral:/朱红|橘红|赤红|珊瑚|砖红|火红|大红|橙色|橘色|红(?:色|顶|瓦|屋|的|$)/u,
 honey:/明黄|蜂蜜|金色|金黄|米黄|暖黄|黄色|黄顶|黄屋|黄瓦|黄的|黄$/u,
 violet:/薰衣草|紫罗兰|深紫|浅紫|紫色|紫顶|紫屋|紫瓦|紫的|紫$/u,
 rose:/玫瑰粉|粉红|粉色|桃粉|粉顶|粉屋|粉瓦|粉的|粉$/u
}
const use={
 meet:/开会|开个会|读书会|一起读书|一起看书|读书交流|创意会|共读会|讨论|议事|沙龙|圆桌|头脑风暴|研讨|聚会|开碰头会|碰头|茶话会|会客|共创会|分享会|会议/,
 library:/书架|翻书|读书|看书|共读|查书|阅读|查资料|找资料|找书|查文献|查原文|查出处|查馆藏/,
 diary:/写作|写点东西|写笔记|日记|日誌|随笔|写手记|写日誌|写日志|记录心情|记心情/,
 exhibits:/成果|展出|展览|展示作品|看作品|作品展|作品集/,
 progress:/里程碑|看进度|成长进度|进展|进度表/,
 skills:/工具|技能|试验工具/,
 compose:/委托|派工|派活|派单|派任务|发布任务|布置任务/,
 memory:/记忆|整理回忆|查回忆/,
 timeline:/时间轴|相册|照片|旅行回顾/,
 talk:/聊天|聊聊|对话|谈心|说话|说句话|聊一聊/
}
const compass={left:/左|西边|西侧/,center:/中间|中部|正中|中心|中央|当中|居中/,right:/右|东边|东侧/}
const splitOn=/[、，。！？,;；\n]|以及|并且|和|或者|还有|再来|再放|再建|再加|再添/g
const quoted=/[《「『“"'‘]([^》」』”"'’\n]*)[》」』”"'’]/g
export const bare=s=>s.replace(quoted,' ')
const normalized=s=>s.normalize('NFKC').toLowerCase()
// A building can have "书屋" as its actual sign. Without quotes that word
// names a type on the current shore, never a remote building with that sign.
export const quotesSign=(s,name)=>[...s.matchAll(quoted)].some(m=>normalized(m[1])===normalized(name))
export const mentionsSign=(s,name)=>quotesSign(s,name)||!venueKind(name)&&
 !/^(?:主岸|北岸|东湾|左边|右边|中间|这里|这边|这间|中央)$/.test(name)&&normalized(bare(s)).includes(normalized(name))
export const here=s=>/(?:这里|这边|这片|这(?:一)?(?:间|栋|家|处)|这个区|当前(?:片区|选中))/.test(bare(s))
export const positive=s=>s.replace(/(?:不需要|不想要?|不加|不要|不用|(?<![分特个区类])别|无需|不必|去掉|不再|先不)(?!叫|是)[^，、。；,;！\n]*?(?=换成|换为|改成|改为|而是|就要|只要|[，、。；,;！\n]|$)/g,' ')
const find=(text,book)=>{
 const matches=Object.entries(book).map(([key,r])=>[key,r.exec(text)]).filter(([,m])=>m)
 return matches.sort((a,b)=>a[1].index-b[1].index||b[1][0].length-a[1][0].length)[0]?.[0]
}
export const where=s=>find(s,compass)
export const backdrop=s=>find(s,environments)
export const tone=s=>find(s,tones)
export const activity=s=>find(s,use)
export const resident=s=>roster.filter(r=>s.toLowerCase().includes(r.name.toLowerCase())).sort((a,b)=>s.toLowerCase().indexOf(a.name.toLowerCase())-s.toLowerCase().indexOf(b.name.toLowerCase()))[0]?.id
export const directed=s=>where(s.match(/(?:往|向|放|搬|移|挪|挪动|移动|放置|摆|换|建)(?:到|在|去)?(?:最|正)?(左|右|中间|中央|中心|当中|西边|东边|正中|西侧|东侧)/)?.[1]||s)
export const newLand=s=>/(?:另|新)(?:造|来|开|建|做|增|创|添|加|生成|设计|给我|要|想要)?(?:一|个|座|一座|一个|的|一片){0,2}(?:小|海)?岛(?!上|的)|(?:建|造|开|做|要|想|设计|生成|给我|来|添|增加|新建|创建|想有|拥有|希望有|想有个)(?![造立]?(?:个|一个|一座)?(?:岛上|岛内|岛边))[^。；，,]{0,23}岛(?!上|内|边|主|民|外)/.test(s)
export const additional=s=>/(?:再|还|多|新|另)?(?:加[个一座间栋上处]|多加|添|增加|新增|增设|再来|加建|加盖|建(?!议|立项目|立团队)|盖|造|搭(?!档|配)|留给|(?<!参)加(?!入|油)|修一|摆|放[一在到个座上]|开一|开个|开间|开家|立一|来一|来个|种上|创造|创建|设计(?!师|展|感|图)|规划|想要|想有|想开|想住|弄[个一]|给我[一个座间]|生成|做一|做个|长出|拓展|扩展|开辟|打造)/.test(s)
export const editTerms=s=>/改成|改到|改作|改为|改名|命名|叫做|就叫|叫它|把.{0,14}叫|取名|取个|名字|改造|换|变|改建|搬|移|迁到|迁往|迁去|迁至|挪|左[一边移挪]|右[一边移挪]|居中|重新|装修|调整|接待|负责|当店长|做店长|主理|屋顶|屋檐|配色|涂成|颜色|拆|移除|拿走|收起|撤下|搬走|不要了|去掉|撤掉|取消|推倒|换个样子|刷成/.test(s)
export const removeTerms=s=>/(?:拆除?|移除|拿走|收起|撤下|搬走|去掉|撤掉|推倒|不要了|拆掉|拆了|收走|移走|删掉|删除)/.test(s)
export const islandSubject=s=>/岛名|改岛|岛的名字|岛屿|这座岛|整个岛|整座岛|这个岛|小岛|此岛|把岛|给岛|海岛/.test(s)

// Unquoted names are bounded by common phrase endings. Always validate before
// using them. The server never uses a title as a path, code, id or tool name.
function getNames(s){
 const pattern=/(?:改名字?(?:为|叫|成)|名字?(?:改成|换成|改为|改叫|就叫|换为)|命名为?|取名(?:为|叫)?|名叫|名字(?:叫|是|为)|叫做|叫作|叫它|就叫|叫|岛名(?:改为|改成|改叫|换成|换为|叫|是|为)|店名(?:改成|叫|是|为)|招牌(?:写|叫|是|为))[\s：:]*(?:[《「『“"'‘]([^》」』”"'’\n]+)[》」』”"'’]|([\p{Unified_Ideograph}〇a-zA-Z0-9・·—-]+))/gu
 const names=[]
 for(const m of s.matchAll(pattern)){
  const name=m[1]||m[2].split(/(?:然后|接着|并且|屋顶|上面|放在|用来|可以|让|旁边|再加|再建|上有|里面|要有|希望|作为|的(?:(?:樱花|森林|空|星空|木|雪|风景|枫林|海边)?小?岛|书|小|咖啡|海|工作|灯塔|花园|舞台|天文|办公室)|来一|[吧啊呀呢哦哈]$)/)[0]
  if(!name||/^(?:什么|啥|这个|一个|它|名字|人来|做什么|好听|简单|更|新的名字)/.test(name))continue
  const before=s.slice(0,m.index)
  const mentioned=before.lastIndexOf('岛')
  const place=[...before.matchAll(venues)].at(-1)
  const local=before.split(/[。；,，]/).at(-1)
  const following=s.slice(m.index+m[0].indexOf(name)+name.length).replace(/^[》」』”"'’]/,'')
  const land=/^的(?:小|海|空|森林|樱花)?小?岛/.test(following)||/(?:岛(?:名|的名字|的名称)?|整座岛|这座岛)(?:的?名字)?(?:改|就|的)?$/.test(local)||m[0].startsWith('岛名')||
   !/(?:店名|招牌|屋名|书屋|小屋|画室|工坊|室|灯塔|咖啡馆|花园|舞台|天文台)$/.test(local)&&
    (/(?:岛|洲|屿|湾)$/.test(name)&&(!place||name.endsWith('岛'))||mentioned>=0&&(!place||place.index<mentioned))
  names.push({name,land,at:m.index,end:m.index+(m[1]?m[0].length:m[0].indexOf(name)+name.length)})
 }
 return names
}
export function wishes(raw,landOnly=false){
 const cleaned=positive(raw)
 const labels=getNames(cleaned)
 let stripped=cleaned
 for(const a of labels.slice().reverse())stripped=stripped.slice(0,a.at)+' '.repeat(a.end-a.at)+stripped.slice(a.end)
 const content=bare(stripped)
 const places=[...content.matchAll(venues)].map(m=>({at:m.index,end:m.index+m[0].length,kind:venueKind(m[0])}))
 const names=labels.filter(n=>!(n.land||landOnly))
 const islandName=labels.find(n=>n.land||landOnly)?.name
 const bad=labels.some(l=>!validName(l.name))
 const cuts=[0]
 for(let i=1;i<places.length;i++){
  const prev=places[i-1].end,next=places[i].at
  const breaks=[...content.slice(prev,next).matchAll(splitOn)]
  // In "北岸建书屋，东湾再来间画室" the new address belongs to the
  // second request. Keep the words before its verb when cutting the clause.
  const b=breaks.findLast(m=>!m[0].startsWith('再'))||breaks.at(-1)
  cuts.push(b?prev+b.index+b[0].length:prev)
 }
 let region
 const parts=places.flatMap((p,i)=>{
  const left=cuts[i],right=cuts[i+1]??content.length
  const s=content.slice(left,right)
  region=areaIn(s)||region
  const height=heightOf(s)
  const named=names.find(n=>places.length===1||n.at>=left&&n.at<right)
  const count=s.slice(0,p.at-left).match(/([两俩二三四五六七八九十2-9]|\d{2,})[处间栋个座幢家所][^，。；、]{0,9}$/)?.[1]
  const row=/左.{0,3}中.{0,3}右.{0,3}各/.test(s)
  const both=/(?:左右|两侧|两边|左.{0,4}右).{0,3}各/.test(s)
  let n=!count?1:/^[两俩二2]$/.test(count)?2:/^[三3]$/.test(count)?3:4
  if(row||both)n*=row?3:2
  const spots=row?['left','center','right']:n===2&&/左右|两边|两侧|左.{0,4}右/.test(s)?['left','right']:[directed(s)]
  const across=/(?:各|分别)/.test(s)?regions.filter(r=>s.includes(regionNames[r])):[]
  return (across.length>1?across:[region]).flatMap(zone=>Array.from({length:n},(_,j)=>({
   kind:p.kind,slot:spots[j],region:zone,height,name:j?undefined:named?.name,
   color:tone(s),action:activity(s.replace(venues,'')),host:resident(s)
  })))
 })
 return {content,parts,islandName,bad,sign:names[0]?.name}
}
