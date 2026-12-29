// Only owner-selected scenery is sent to the local design model. Its output
// cannot choose a file, execute code, delete anything, or change a second island.
import {randomInt} from 'node:crypto'
import {isDeepStrictEqual} from 'node:util'
import {ticket,must} from '../runtime/store.js'
import {checkAtlas,sameBuild} from '../runtime/atlas.js'
import {role} from '../shared/catalog.js'
import {islandLimit,slots,stackable} from '../shared/atlas.js'
import {localSlots,localSlot,slotFor,regionOf,regionNames,regions} from '../../Qworld/regions.js'
import {moveVenue,reserveLots} from '../../Qworld/blueprint.js'
import {coastlines,landscape,buildings,position,purpose,preset,ornaments,buildExample,floorName} from '../shared/place-names.js'
import {areaIn,areaOf,areaHelp,otherArea,capacityHelp,centerFirst,hasLevel,asksHeight,heightSubject,heightOf,allowedHeight,setHeight,levelHelp} from './spatial.js'
import {parseSketch,sketchRequest} from './architect.js'
import {hasVenue,positive,additional,newLand,editTerms,removeTerms,islandSubject,wishes,where,backdrop,tone,activity,resident,directed,bare,mentionsSign,here} from './site-words.js'
import {safetyIntent} from './tools.js'
import {removalTarget,retracts,earlierSketch} from './retract.js'
import {decorate,ornamentWishes,placeOrnaments} from './ornaments.js'

const normalized=s=>s.normalize('NFKC').toLowerCase()
const landWords=/岛|海湾|天地|世界|场景/
const desiredPlace=/想(?:要|有|拥有|住进|弄|开)|想.{0,10}有(?:个|间|一)|有没有一个|希望(?:有|能有)|能不能有|如果有|要一|给我(?:一|个|座|间)|来一|来个|生成|打造|留一|多一|开一|开个|做一|造一|弄一|建一/
const creation=/建(?!议)|造|生成|盖|搭(?!配|档)|(?<!参)加(?!入)|扩建|拓展|扩展|设计(?!师|展|感|图)|规划|打造|创造|长出|开辟|构建/
const instructionOnly=/写(?:一|个|篇|段|份|首|出|封|成|稿|下)|稿子|大纲|给我拟|帮我拟|拟条|私信|分工|搭档|怎么看|讨论一下|我想听|新项目|立个|备课|文案|起草|标题|脚本|代码|接口|文章|作文|故事|小说|童话|短诗|诗歌|演讲稿|通知|翻译|造句|改写|润色|方案书|策划案|(?:立|新建|建|开|创建|启动|搞|设立|组织|申请|增加)(?:个|一个|新的?|一项|项|一个新|个新|一)?项目|项目夹|项目组|立项|试岗|招聘|招一|找出处|查原文|举例|打个比方|比如说|假设|如果要|评估|分析一下|教程|电影|宣传片|图片|插画|画一|画个|摄影|海报/
const suggestion=/是不是|怎么|如何|能否|可不可以|可以.{0,24}吗|能.{0,12}吗|支持|有哪些|能做什么|是什么|教教|你觉得|能不能通过|能不能用/
const query=/去|带我|坐船|逛|出海|前往|回到|在哪|有什么|看看|上岛|登岛|参观|怎么走|怎么到|好想看|找一下/
const atlasLink={kind:'page',key:'atlas',label:'看我的群岛'}
const plain=(output,site,offer=null)=>({output,site,offer})
const map=(output,site)=>plain(output,site,atlasLink)
const suggest=(output,site)=>plain(output,site,{kind:'example',label:'试着说一句'})
const freshGuide='说说想去的地方和想做的事，我会先搭出一座可以走动的小岛。你可以接着改位置、配色或接待人，满意再落成。比如“'+buildExample+'”'
const full='主岸、北岸和东湾各有左、中、右三个位置。一次指定每个片区最多三处，例如“主岸三间小屋，北岸加一间书屋”。'
const whereEdit='你想改哪一处？可以点它的招牌，也可以把位置或名字告诉我。'
const cap='群岛已有 '+islandLimit+' 座岛。可以选一座接着改建。'
const badName='名字限 1 到 12 个字，支持中文、英文和数字。可以用引号把名字圈起来。'
const odd='这个造型我还搭不出来。目前能搭小屋、书屋、咖啡馆、画室、风车工坊、灯塔、花园、舞台和天文台。要不要先按用途挑一种？'
const notHere='风铃岛和原来的三座邻岛保留原貌。我可以从码头开一条新航线，在你自己的岛上建。'
const unique=items=>items.length===1?items[0]:null
const targetName=(message,islands)=>islands.filter(i=>mentionsSign(message,i.name)).sort((a,b)=>b.name.length-a.name.length)
const realSite=(island,version,slot='')=>({island,version,slot,region:slot?regionOf(slot):'main',proposed:false})
const specific=s=>/灯塔|书屋|工作室|咖啡|花园|天文|画室|工坊|房间|舞台|观星|场所|地方|空间|建筑|小屋|新办公室|屋顶|小楼|树屋|场地|会客/.test(s)
const unbuilt=/游戏厅|游乐园|游泳池|水上乐园|动物园|别墅群|过山车|城堡|列车|地铁|机场|摩天|游艇|滑雪场|博物馆|医院|篮球场|赛车场|商场|商店|酒店|高楼|直升机|电影院|金字塔|喷泉|瀑布|停车场|吊桥|大桥|木桥|小桥|山洞|餐厅|教堂|学校|小学|大学|隧道|海底|火山|城墙|宫殿|城镇|大厦|太空站|空间站|摩天轮|泳池|别墅|足球场|菜市场|操场|过街天桥/
const secret=/执行命令|执行代码|读取文件|脚本|替我发送|订阅|写文件|公布|自动发布|外发|转账|上传|账户|登录|替我发|发邮件|部署|发给|删库|调接口|API\s*Key|https?:\/\/|<script/i
const demands=/不要(?:再|给我|帮我)?(?:建|造|加|盖|生成|放|修改|改|移|拆)|别(?:再|去)?(?:建|造|盖|加|改|移|拆)|暂时不(?:要|想)?(?:建|造|改|拆)|不想(?:再|要)?(?:改|建|造|拆)|只(?:想|是)?[聊问]|不用(?:动|改|建|造)|别动|不做改动|先不改|先不动/
const keepEmpty=/(?<!星)空岛|空白岛|空的岛|空荡荡|空无一物|空地|不(?:要|用|需要)?(?:建|放|加|盖|搭|造|带|有)?(?:任何)?(?:建筑|房子|场所|东西|房屋|小屋)|只要(?:风景|地形|小岛)|先空着/
const current=s=>/(这|那)(座|个|片|栋|间)?(?:岛|地|房|楼|屋|店|里)|在这|把它|原来|刚才|上次|接着|继续|这里/.test(s)
const reroll=s=>/换个(?:样子|布局|造型|地形|风景|模样)|再来一版|重新设计|重画|换一版|换个感觉|重新生成|换个风格/.test(s)

// No broad new model command. Keep ordinary writing, agent handoffs, island
// directions, permissions, and memory requests on their existing routes.
export function constructionIntent({message,prior},atlas){
 if(secret.test(message)||prior?.selected||instructionOnly.test(message))return null
 const previous=prior?.site
 // Record exclusions before removing negative wording from the design prompt.
 const protect=/(?:别|不(?:要|许|准|用)?)(?:再)?(?:更?改|挪|动|移|搬|变)|保持原(?:样|位|状)|保留(?:原来的|.{0,16}原(?:位|状|样))|留在原地/.test(bare(message))
 message=message.replace(/(?:其他|其它|其余|剩下|别的)(?:部分|东西|的|地方)?(?:都|请)?(?:(?:别|不要|不)(?:动|改|变|挪|移|搬)|保持原样)/g,'')
 const islands=atlas?.islands||[]
 const names=targetName(message,islands)
 const source=message.split(/(?:改名|命名|取名|叫做|叫|换成|改成|改为|变成|改建成)/)[0]
 const located=islands.flatMap(i=>i.plots.filter(p=>mentionsSign(source,p.name)&&
  (!previous||!here(source)||i.id===previous.island.id)).map(plot=>({i,plot})))
 const focus=names[0]||unique(located)?.i
 const safe=safetyIntent(message)
 if(previous?.proposed&&earlierSketch(message)){
  if(previous.remove)return {discard:previous.island.id,reply:plain('好，这座岛会留下。',realSite(previous.island,atlas.version))}
  return {previousDraft:true,site:previous,atlas}
 }
 const undo=/撤销|找回|恢复|还原|撤回/.test(message)&&(/造岛|建造|建设|改建|收起|岛|刚才的改动/.test(message)||focus||previous)
 if(undo&&(!safe||safe==='许可'&&/删掉.{0,8}岛/.test(message)))return {reply:map(atlas?.undo?'在「我的群岛」可以撤销上一次建设。上次是「'+atlas.undo.label+'」。':'现在没有可撤销的建设。')}
 const decor=ornamentWishes(message)
 const removal=removeTerms(message)&&!decor.removesOnly
 if(safe&&!(safe==='许可'&&removal&&(focus||previous)&&/删除|删掉/.test(message)))return null
 const ambiguous=names.length>1&&!normalized(names[0].name).includes(normalized(names[1].name))
 if((previous||focus)&&retracts(message)){
  const saved=previous&&islands.find(x=>x.id===previous.island.id)
  return {discard:previous?.island.id,reply:plain('好，先不动。存档没有变化。',saved?realSite(saved,atlas.version):undefined)}
 }
 if(removal&&(focus||previous||islandSubject(message)||hasVenue(message))){
  if(ambiguous||!focus&&located.length>1)return {reply:map('我不确定指的是哪一座。请在群岛里选中一座岛，再告诉我要收起什么。')}
  if(/如果|假如|万一|怎么|为何|为什么|是不是|能不能|会怎样|[?？吗]|不要|别|不能|不想|仅仅|是否|不是|假设|没打算|并非|要不要/.test(message))return {reply:plain('还没有收起任何地方。只有明确指定目标、看过预览并亲自确认，群岛才会变。',previous)}
  const site=focus&&previous?.island.id!==focus.id?realSite(focus,atlas.version):previous
  if(!site||site.version!==atlas.version)return {reply:map('请先从群岛选中一座自己建的岛。')}
  const target=removalTarget(message,site)
  if(!target)return {reply:plain('没找到唯一匹配的目标。可以直接说“拆掉左边的书屋”，要收起整座岛则说“收起这座岛”。',site)}
  return {site,atlas,message,removal:target}
 }
 if(removal)return null
 const s=positive(message)
 const atmospheric=!!previous||!!focus
 if((atmospheric||hasVenue(s))&&asksHeight(s)&&(!hasLevel(s)||suggestion.test(s))){
  return {reply:plain(levelHelp+' 可以说“把书屋改成二层”或“给这间书屋加一层”。',previous)}
 }
 const openingShop=/(?:想|想要|再|多|帮我|给我|想再|隔壁|旁边|来|开张|^)(?:开|弄|搭|造)(?:间|家|座|个)/.test(s)&&hasVenue(s)
 const dreaming=openingShop||!/(?:带我|领我|转一圈|想先去|想去|哪里|在哪|最喜欢|你喜欢)/.test(s)&&/想|希望|以后|如果|要是|可以有|能有|有没有|每天|期待|多好|要个|有一个|实现/.test(s)&&/(?:地方|去处|角落|小房子|小屋|我自己的岛|属于我的岛|自己的岛|小天地|工作间|落脚处|空间|场所|有间|有一间|有自己的|有我自己的)/.test(s)&&!!(backdrop(s)||activity(s)||resident(s)||hasVenue(s)||/沉下心|静静|发呆/.test(s))
 const decoration=atmospheric&&(decor.canAct||decorate(s))
 const weather=atmospheric&&!!backdrop(s)&&/飘|春天|夜色|秋日|变得|星空|要是|整个岛|多好|多美|落下|覆盖/.test(s)
 const forcingNew=/(?:造|建|生成|创造|开辟|做|拓展|扩展)(?:一|个|一片|一个|一个新|新的|一座){1,2}(?:天地|世界)/.test(s)||/(?:另外|另|再|新)?(?:新建|造|创建|建造|建|生成|开辟|做)(?:出)?(?:一座|一个|一片|个|座)(?:全新|新的|新|叫|名叫|名字叫|名为|小岛|海岛|岛)[^，。,；]{0,24}岛?(?!上|内)/.test(s)&&/岛(?!上|内)/.test(s)
 if(!focus&&/建议|参加|加入|介绍一下|找.{0,3}资料|规划书|建设计划|怎么走|在哪里|在哪边|往哪|怎么回|路线|分工|什么工作|要做什么/.test(s)&&!/(?:新建|加一|造一|建个|加座|造个|再建|生成|扩展|拓展)/.test(s))return null
 const world=landWords.test(s),place=hasVenue(s)
 const buildingOrder=/(?:生成|拓展|扩展|盖|建筑|新建|造岛|造一|建一|搭一|做一|有一|建个|一个|多一|弄一|想要|建座|加一|希望有|再来|添一|搭个|座岛|造个|创建|建造|设计一|扩建|规划一)/.test(s)
 if(!previous&&!focus&&!dreaming&&!buildingOrder&&!/加|建|盖|造|想要|搭|拆|改|移|扩|搬|收起|拿走|我的群岛|我有几座岛|我有哪些岛|生成|放|来个|要一|开个|来一|做个|留给|设计|规划|海边|世界|撤销/.test(s))return null
 const asking=(world||/造岛|建岛|造景|创世|生成场景/.test(s))&&(creation.test(s)||/对话|说话/.test(s))
 if((asking||place&&creation.test(s))&&suggestion.test(s)&&!/(?:帮我|给我|替我|现在|咱们|一起|我想|我要).{0,9}(?:建|造|搭|加|生成|扩建|来一|盖|弄一)/.test(s))return {reply:suggest(freshGuide,previous)}
 if(!focus&&/我的群岛|我建的岛|我造的岛|我有几座岛|我有哪些岛|我的小岛|自己建的岛/.test(s)&&!additional(s)&&!editTerms(s)||/撤销(?:上一次|刚才|上次)?.{0,4}(?:造岛|建造|建设|改建|造的岛)/.test(s)){
  return {reply:map(islands.length?'码头有 '+islands.length+' 条你开的航线。选好目的地就能出发，也能在群岛里撤销上次建设。':'还没有自己建的岛。'+freshGuide)}
 }
 const mods=editTerms(s)||reroll(s)||removeTerms(message)||atmospheric&&(heightSubject(s)!==undefined||/对调/.test(s))
 const explicit=place||world||specific(s)||!!focus||unbuilt.test(s)
 const flexible=/(?:地方|空间|角落|小天地|场所|场景|一片.{1,5}林|落脚处|去处|据点|基地|俱乐部|聚会点|工作间)/.test(s)
 const requested=dreaming||additional(s)||buildingOrder&&(/留给|我要一|想要一|希望有|如果有|想有|多一|我想有/.test(s))||desiredPlace.test(s)&&(place||flexible||unbuilt.test(s))||/(?:来|要|想拥有|整|建|弄|开|变|给我|画|设计|做)(?:个|一个|座|一座).{0,18}(?:小岛|海岛|岛屿|岛吧|岛$)/.test(s)
 const contextual=decoration||weather||atmospheric&&(mods||!!tone(s)||/^(?:请|再|就|往|放在|靠|去|挪|摆|放|要|想要|加|更|让|右|左|中间|中央|变|换|刷|改|颜色|屋顶|名字|交给|叫|由|给)/.test(s)&&
  (where(s)||backdrop(s)||resident(s)||place||/叫|取名|换成/.test(s))||/^.{0,8}(?:要|想要|换|改|变|有|来|种满).{0,10}(?:春天|樱花|雪|森林|海岸|秋天|星空|夜色|松林|枫|星夜)/.test(s))
 if(focus&&query.test(s)&&!mods&&!additional(s)&&!/(?:设计|造岛|加一)/.test(s)){
  if(names.length>1&&!normalized(names[0].name).includes(normalized(names[1].name)))return {reply:map('这几座岛都在你的群岛里。选一条航线出发吧。')}
  const match=located.find(p=>p.i.id===focus.id)?.plot
  return {reply:plain('从南岸码头坐船去「'+focus.name+'」。'+(match?'靠岸后，点'+position[match.slot]+'的「'+match.name+'」。':focus.plots.length?'岛上有'+focus.plots.map(p=>'「'+p.name+'」').join('、')+'。':''),realSite(focus,atlas.version,match?.slot),{kind:'sail',key:focus.id,label:'去'+focus.name})}
 }
 if(previous&&!previous.remove&&/^(?:好|好的|可以|就这样|就这个|确认|确定|同意|行|落成|动工|建吧|帮我建好|按这个来|去看看|看一下|预览|好的建吧)+[！!。吧啊， ]*$/.test(s)&&previous.proposed)return {revisit:true,site:previous,atlas}
 if((previous||explicit)&&demands.test(message)&&!keepEmpty.test(message)&&!requested)return {reply:plain('好，先不改。只有你看过预览并确认，群岛才会变化。',previous)}
 if(!contextual&&!(requested&&(explicit||flexible||previous&&/加一|再加|新建|再来|新添/.test(s)))&&!(mods&&(focus||place||islandSubject(s)||/岛名/.test(s))))return null
 if(!dreaming&&!contextual&&!mods&&!desiredPlace.test(s)&&!creation.test(s)&&!additional(s))return null
 if(!dreaming&&!contextual&&!mods&&/(?:去|想去|找|逛|拜访|出发|看一看|参观|见见)/.test(s)&&!creation.test(s)&&!/(?:想要|新增|摆个|种一|来一|开一个|给我一)/.test(s))return null
 if(/新话题|发起委托|开始圆桌|召集圆桌|帮我查|帮我找|新项目|项目夹|我的家.{0,6}布置|我的房子.{0,4}布置/.test(s)&&!creation.test(s))return null
 if(demands.test(message)&&!keepEmpty.test(message)&&!/(?:而是|改成|只要|换成|换个|再来|[，,。]请)/.test(message))return {reply:plain('先不动，群岛会保留原样。',previous)}
 if(coastlines.some(n=>s.includes(n))||/(?:主岛|广场上|原来.{0,3}岛上|风铃岛里|我的家里|我家门口)/.test(s))return {reply:map(notHere,previous)}
 if(unbuilt.test(s)||/(?:加|造|建|做|盖|再来).{0,8}(?:楼层|楼房|楼梯|室内|摩天|公路|公寓)/.test(s))return {reply:plain(odd,previous)}
 if(/四|五|六|七|八|九|十|[4-9]|\d{2}/.test(s)&&/(?:[四五六七八九十4-9]|\d{2,})(?:座|处|间|个|栋)(?:不同的)?(?:小屋|房子|岛|建筑|场所|书屋|灯塔|咖啡馆|小岛)/.test(s))return {reply:plain(full,previous)}
 if(ambiguous&&!forcingNew)return {reply:map('一次只改一座岛。请先选中你要改建的那座。')}
 const fresh=forcingNew||/(?:新建|新造|再造|另造|另外建|创建)一(?:座|个)[^。；]{1,90}的(?:小|海)?岛(?:[。！!，、,]|$)/.test(s)||(!focus&&newLand(s)&&!/^.{0,7}(?:把|将|让|在|去|帮我把|给|为)(?:这|那|我的|这个|这座|整座)?(?:小|海)?岛/.test(s)&&!/(?:给|帮|把|为|让)(?:这|整个|这座|我的|这个)?(?:座)?(?:小|海)?岛(?:改|取|命名|起)/.test(s))||
    /(?:另|再)(?:来|开|造|建|添|做|给我|换|加)(?:一|一座|一个|个|座)?(?:新的?|不一样的?)?(?:小|海)?岛/.test(s)
 let site=!fresh?previous:undefined
 if(site?.remove)site=realSite(site.island,site.version)
 if(!fresh&&focus&&focus.id!==site?.island?.id)site=realSite(focus,atlas.version,located.find(o=>o.i.id===focus.id)?.plot.slot)
 if(site?.version!==undefined&&site.version!==atlas?.version)return {reply:map('群岛刚有变化。请先从码头选最新的岛，原来那张草图不会覆盖它。')}
 if(!site&&!fresh&&islands.length&&areaIn(s))return {reply:map('要扩建哪一座岛？可以点选一座，或把岛名也告诉我。')}
 if(!site&&(!fresh&&(mods&&!requested||current(s)&&!place)||removeTerms(message)))return {reply:map('我还不知道要改哪座岛。选一座岛，或直接把岛名告诉我。')}
 if(!site&&islands.length>=islandLimit)return {reply:map(cap)}
 return {site,message,atlas:atlas||{islands:[],version:0},protect}
}

const nameOf=(names,preferred,kind)=>{
 const ok=label=>label&&!names.some(n=>normalized(n)===normalized(label))
 if(ok(preferred))return preferred
 for(const prefix of ['海风','新月','晨光','晚晴','松间','静水','雾谷','纸鸢','听雨','风信','白帆','鹿鸣','晴岚','薄荷','沙洲','青苔','晚潮','小满','栖云']){
  const value=prefix+(kind?buildings[kind]:'岛')
  if(ok(value))return value
 }
 return ''
}
function proposal(site,atlas,revisit=false){
 const {version,slot,remove=false}=site
 let {island}=site
 const before=atlas.islands.find(i=>i.id===island.id)
 if(site.version!==atlas.version)return map('存档已经变化，请从码头重新选岛。')
 if(!remove&&sameBuild(before,island))return plain('这一版和已建好的岛一样，先不动。',realSite(before,version,slot))
 if(!remove){
  const rest=atlas.islands.filter(i=>i.id!==island.id)
  if(coastlines.includes(island.name)||rest.some(i=>normalized(i.name)===normalized(island.name)))return plain('「'+island.name+'」已经有一条航线了。想给新岛取个什么名字？',site)
  if(new Set(island.plots.map(p=>normalized(p.name))).size!==island.plots.length)return plain('岛上有两块招牌重名了。请告诉我哪一块要换个名字。',site)
  // Allocate only in the server's proposal, never in a legacy ledger or a
  // backup while checking its digest. Further edits reuse this exact identity.
  if(island.plots.some(p=>!p.venueId))island={...island,plots:island.plots.map(p=>p.venueId?p:{...p,venueId:ticket()})}
  checkAtlas({islands:[...rest,island],version,undo:null},must)
 }
 const wanted=areaOf(site)
 const region=island.plots.some(p=>regionOf(p.slot)===wanted)?wanted:'main'
 const mode=remove?'remove':!before?'new':'edit'
 const lost=before?.plots.filter(p=>p.venueId?!island.plots.some(j=>j.venueId===p.venueId):
  !island.plots.some(j=>j.name===p.name||j.slot===p.slot)&&before.plots.length>island.plots.length)||[]
 const changes=[]
 if(remove)changes.push('收起整座岛和岛上的 '+island.plots.length+' 处场所，手帐里的内容都保留')
 else{
  if(before?.name!==island.name&&before)changes.push('「'+before.name+'」改名为「'+island.name+'」')
  if(before?.biome!==island.biome)changes.push(landscape[island.biome]+(before?'景色':'新岛'))
  if(before&&before.seed!==island.seed)changes.push('重绘海岸和林木')
  const extra=island.details?.filter(k=>!before?.details?.includes(k))
  const gone=before?.details?.filter(k=>!island.details?.includes(k))
  if(extra?.length)changes.push('添上'+extra.map(k=>ornaments[k]).join('、'))
  if(gone?.length)changes.push('收起'+gone.map(k=>ornaments[k]).join('、'))
  for(const p of lost)changes.push('收起「'+p.name+'」')
  for(const p of island.plots){
   const same=before?.plots.find(x=>x.venueId?x.venueId===p.venueId:x.slot===p.slot)
   if(same&&isDeepStrictEqual({...same,venueId:p.venueId},p))continue
   const height=p.levels?floorName(p.levels):same?.levels&&stackable.includes(p.kind)?'一层':''
   const main=regionOf(p.slot)==='main'&&island.plots.some(q=>regionOf(q.slot)!=='main')?'主岸':''
   changes.push(main+position[p.slot]+'的「'+p.name+'」'+(height?'为'+height+buildings[p.kind]+'，':'')+'由 '+role(p.host).name+' 接待，可以'+purpose[p.action])
   if((same?.levels||site.lowered===p.slot)&&!stackable.includes(p.kind))changes.push(buildings[p.kind]+'使用独立造型，改建后不保留原有楼层')
  }
 }
 const output=remove?'这是准备收起的「'+island.name+'」。'+changes.join('。')+'。':
  (revisit?'再看看「':mode==='new'?'我画了一座「':'这是「')+island.name+'」'+(mode==='edit'?'的新样子':'')+'。'+
  (changes.length?changes.join('。')+'。':'')+
  (!island.plots.length?'小岛还空着，想好第一间屋子了就告诉我。':'')
 const hint='还没写入存档。'+(remove?'确认收起后，可以在群岛里撤销上次建设。':'可以再说一句改动，或在预览里确认。')
 return {site:{...site,island,region,proposed:true},output,hint,offer:{kind:'build',label:'去看实景',mode,changes,island:structuredClone(island),slot,region,version,remove},
  invite:{kind:'build',fields:{version,island:structuredClone(island),remove}}}
}

const movement=/(?:往|向|移动|移到|移去|移至|迁移|迁到|迁往|迁去|迁至|搬|挪|移一|移[左右]|放左|放右|放中|放到|摆到|放在|摆在|换到|改到(?=主岸|东湾|北岸|左|右|中间|中央)|搁在|靠|居中|置中|中间去|右一点|左一点)/
const moving=/(?:挪|搬|移(?:到|去|至|一|左|右|动)|迁|放(?:在|到|左|右|中)|往[左右]|换到)/
const originalLot=/^(?:在|往)?(?:主岸|北岸|东湾)?原(?:地|处|位|来的位置|来的地方|先的位置)/
const stepByStep='我还没分清每一处的去向。请分两步说，先告诉我要移动哪一间，再在预览里说第二处。'
function preferredPlot(base,site,s,raw){
 // A location after "搬到" is a destination and cannot identify the source.
 const src=s.split(movement)[0].split(/(?:换成|改成|变成|改为|刷成|换为|变为|转成|改[造建][为成]|改名|叫做|取名)/)[0]
 const address=raw.split(movement)[0].split(/(?:改名|叫做|取名|换成|改成|改为|改[造建][为成]|命名)/)[0]
 const byName=base.plots.filter(p=>mentionsSign(address,p.name))
 const area=areaIn(src)
 const old=where(src)
 if(here(src)&&area&&area!==areaOf(site))return
 if(byName.length===1){
  const p=byName[0]
  if(here(src)&&regionOf(p.slot)!==areaOf(site)||old&&localSlot(p.slot)!==old&&where(p.name)!==old)return
  if(!area||regionOf(p.slot)===area||areaIn(p.name)===area)return p
  return
 }
 if(byName.length>1||bare(address)!==address&&!address.includes('这座岛'))return
 const local=base.plots.filter(p=>regionOf(p.slot)===(area||areaOf(site)))
 const namedKind=wishes(src).parts[0]?.kind
 const specific=local.filter(p=>(!namedKind||p.kind===namedKind)&&(!old||localSlot(p.slot)===old))
 if(!specific.length)return
 return specific.find(p=>p.slot===site.slot)||unique(specific)
}
function wantedSlot(s,old,plots){
 const offset=s.search(movement)
 if(offset<0&&!/^.{0,2}(?:左边|右边|中间|正中|正中央)[吧啊。！!]*$/.test(s))return old
 // A neighbour mentioned after the move ("主岸保持原状") is not its destination.
 const destination=offset<0?s:s.slice(offset).split(/[，,。；;、]|然后|接着|并且/)[0]
 const area=areaIn(destination)||regionOf(old)
 const target=directed(destination)
 const previous=localSlot(old)
 if(!target){
  if(area===regionOf(old))return old
  // A move naming only a new shore never evicts a neighbour.
  return [slotFor(area,previous),...centerFirst(area)].find(slot=>!plots.some(p=>p.slot===slot))
 }
 if(target!=='center'&&/(?:一(?:点|步|格|下)|挪挪|移移|一点点)/.test(destination)&&!/最|到|在/.test(destination)){
  const next=localSlots.indexOf(previous)+(target==='left'?-1:1)
  return slotFor(area,localSlots[Math.max(0,Math.min(localSlots.length-1,next))])
 }
 return slotFor(area,target)
}
function heightChange(s){
 const subject=heightSubject(s)
 // “给书屋加一层” edits a place. “北岸加一间二层书屋” adds a place.
 return subject!==undefined&&(!hasVenue(s)||hasVenue(subject)&&!hasVenue(s.slice(subject.length)))
}
function switchLots(text,site,atlas,protect){
 const request=text.match(/^([^，,。；;]+?)(?:和|与|跟|、)([^，,。；;]+?)(?:(?:的)?位置)?(?:互换|交换|对调|换一下位置|换个位置|换位置)(?:一下|位置|一下位置|吧|了|。|！|!)*$/)
 const help=()=>plain('要对调哪两处？可以说“把主岸左边的书屋和北岸中间的画室交换位置”。',site)
 if(!request||protect||additional(request[1])||additional(request[2]))return help()
 const island=structuredClone(site.island)
 const [a,b]=request.slice(1).map(s=>{
  // Do not let the only house on a shore stand in for an unrecognised object.
  const known=hasVenue(s)||island.plots.some(p=>mentionsSign(s,p.name))
  const side=/^(?:请|请帮我|把|将|让)*(?:主岸|北岸|东湾)?(?:的)?(?:左边|左侧|中间|中央|右边|右侧)(?:的|那间|这间|那栋|建筑)*$/.test(s)
  return (known||side)&&preferredPlot(island,{region:areaOf(site)},s,s)
 })
 if(!a||!b||a===b)return help()
 const moved=moveVenue(island,a.slot,b.slot,{swap:true})
 return proposal({island:moved,slot:b.slot,version:atlas.version},atlas)
}
const namedChange=s=>/换个.{0,6}名|换(?:一)?个招牌|起.{0,5}名字|帮.{0,4}取名|换.{0,5}名字|帮.{0,6}命名/.test(s)
const like=s=>/换个(?:感觉|样子|颜色|风格)|重新设计|搭配|活泼|温暖|暖色|冷色|清冷|梦幻|清新|浪漫|可爱|柔和|沉稳|亮一点|清爽|复古|换一版|文艺|童话|安静|温馨|更有趣/.test(s)
const listNames=base=>base.plots.map(p=>p.name)
const oldKindTarget=s=>s.split(/(?:换成|改成|变成|改为|换为|变为|转成|改[造建][为成])/).slice(1).join(' ')
const sceneEdit=s=>/(?:风景|景色|季节|环境|天气|整座岛|地形|这座岛|岛上|景观)/.test(s)
function revisePlot(island,current,want,model,s,to,height){
 if(current.slot!==to){
  island.plots=moveVenue(island,current.slot,to,{swap:true}).plots
  current=island.plots.find(p=>p.slot===to)
 }
 const nextKind=wishes(oldKindTarget(s)).parts[0]?.kind
 const redesign=like(s)
 const sign=want.sign||(namedChange(s)?model?.name:'')
 if(nextKind&&nextKind!==current.kind){
  current.kind=nextKind
  current.name=sign||nameOf(listNames(island),model?.kind===nextKind?model.name:'',nextKind)
  ;[current.action,current.host]=preset[nextKind]
 }
 if(!stackable.includes(current.kind))delete current.levels
 else if(height.levels)setHeight(current,height.levels)
 const tint=tone(s)
 if(tint)current.color=tint
 else if(redesign||/换.{0,5}(?:色|屋顶)|新配色/.test(s))current.color=model?.color||current.color
 if(sign)current.name=sign
 const act=activity(s)
 if(act&&(/用来|能在|功能|用途|用作|改成|改为|换成|希望|想要|能让|可以|支持|要能|用它|改做|点它|点开|点击|一起|举办|用这里/.test(s)||/开会|讨论|读书会|圆桌|日记|相册|里程碑/.test(s)))current.action=act
 const host=resident(s)
 if(host)current.host=host
 return current.slot
}
function addPlots(island,want,sketch,area){
 const requests=want.parts.length?want.parts:sketch.plots.map(p=>({kind:p.kind,region:area,height:heightOf(want.content)}))
 if(!requests.length)return {issue:'想在这座岛上先建什么？比如“中间放一座能查资料的书屋”。'}
 const models=[...sketch.plots]
 const matches=[],lots=[]
 const single=requests.length===1
 for(const request of requests){
  const kind=request.kind
  const zone=request.region||area
  const issue=allowedHeight(kind,request.height)
  if(issue)return {issue}
  const match=models.find(p=>p.kind===kind&&p.slot===request.slot)||models.find(p=>p.kind===kind)||models.find(p=>p.slot===request.slot)||models[0]
  if(!match)return {issue:'有一处没画完整。请再说一遍用途，我再试一次。'}
  models.splice(models.indexOf(match),1)
  const prefer=single&&!island.plots.some(p=>regionOf(p.slot)===zone)?'center':match.slot
  matches.push(match)
  lots.push({region:zone,local:request.slot||undefined,prefer})
 }
 const plan=reserveLots(lots,island.plots.map(p=>p.slot))
 if(!plan.ok){
  const help=capacityHelp(plan.region,island.plots)
  if(plan.reason!=='occupied')return {issue:help}
  const alt=plan.available.map(s=>position[s])
  return {issue:position[plan.slot]+'已经有安排了。'+(alt.length?'还可以放在'+alt.join('或')+'，或者说要把哪一处移开。':help)}
 }
 for(const [i,request] of requests.entries()){
  const kind=request.kind,match=matches[i],slot=plan.slots[i]
  const candidates=[island.name,...listNames(island)]
  const name=request.name||(single&&want.sign)||nameOf(candidates,match.kind===kind?match.name:'',kind)
  const [use,person]=preset[kind]
  const implied=single&&activity(want.content.replace(/读书小屋|阅读小屋|读书室|阅读馆|读书角/g,''))
  const action=request.action||implied||(match.kind===kind?match.action:use)
  const host=request.host||single&&resident(want.content)||(match.kind===kind?match.host:person)
  const color=request.color||single&&tone(want.content)||match.color
  if(!name||listNames(island).some(n=>normalized(n)===normalized(name)))return {issue:'「'+name+'」这块招牌已经用过了，换个名字好吗？'}
  const addition={slot,kind,name,color,action,host}
  setHeight(addition,request.height.levels)
  island.plots.push(addition)
 }
 return {slot:single?plan.slots[0]:'',region:regionOf(plan.slots[0])}
}
export async function planConstruction(task,call){
 if(task.reply)return task.reply
 const {site,atlas,message}=task
 if(task.previousDraft){
  if(site.version!==atlas?.version)return map('存档已有变化，先从码头看看现在的岛。')
  const back=task.back
  if(!back?.proposed||back.remove||back.version!==site.version||back.island.id!==site.island.id)
   return plain('这里没有更早的草图了。可以接着说想怎么改。',site,{kind:'sketch',label:'接着看这版'})
  return proposal(back,atlas,true)
 }
 if(task.revisit)return proposal(site,atlas,true)
 const initial=!site
 const base=site?.island
 const saved=base&&atlas.islands.find(i=>i.id===base.id)
 if(task.removal){
  if(task.removal.whole){
   if(!saved)return plain('这座岛仍是草图，没有写进存档。直接退出预览就可以放下它。',site)
   if(site.proposed&&!isDeepStrictEqual(base,saved))return map('现在看的是草图。要收起已建的整座岛，请先从码头打开原岛。')
   return proposal({...realSite(saved,atlas.version),remove:true},atlas)
  }
  const island=structuredClone(base)
  island.plots=island.plots.filter(p=>p.slot!==task.removal.slot)
  return proposal({island,version:atlas.version,slot:'',region:regionOf(task.removal.slot)},atlas)
 }
 // One utterance can move an existing venue and add another. Stage the two
 // sketches in memory and expose only the final, complete result for review.
 if(base&&!task.single){
  const request=positive(bare(message))
  const clauses=request.split(/[，,。；;、]|然后|接着|并且|再/).filter(s=>s.trim())
  const moves=clauses.filter(s=>moving.test(s))
  // Speech input often omits punctuation between two independent moves.
  if(clauses.some(s=>s.match(/迁移|移动|搬|移|挪|迁|换到/g)?.length>1))return plain(stepByStep,site)
  const pair=message.match(/^(.+?)(?:[，,。；;]\s*|然后|接着|并且|再|(?=在原))(?:然后|接着|顺便|再)?((?:在|往)?(?:主岸|北岸|东湾)?(?:左边|右边|中间|中央|旁边|这里|那里|原地|原处|原位|原来的位置|原来的地方|原先的位置)?(?:再|新|多)?(?:把|将|给|加|放|建|增建|增加|增设|添|造|盖|搭|摆|来一|种)(?!到|在|去|左|右).+)$/)
  if(moves.length&&/原(?:地|处|位|来的位置|来的地方|先的位置).{0,5}(?:加|建|放|造|盖|搭|摆|添)/.test(request)&&!originalLot.test(pair?.[2]||''))return plain(stepByStep,site)
  if(moves.length>1&&(!pair||moves.length>2||!moving.test(pair[1])||!moving.test(pair[2])))return plain(stepByStep,site)
  if(pair&&(/(?:改成|改为|挪|搬|移到|迁|放在|放左|放右|放中|换成|改名|改作|移一|往[左右]|变成|变为|接待|负责|屋顶换)/.test(pair[1])||heightChange(pair[1]))&&wishes(pair[2]).parts.length){
   let secondRequest=pair[2]
   const first=await planConstruction({...task,single:true,message:pair[1]},call)
   if(!first.invite)return first
   if(originalLot.test(secondRequest)){
    // The original lot is on the source shore. The first draft's selection
    // now points to the destination, so never infer this address from it.
    const from=preferredPlot(base,site,wishes(pair[1]).content,pair[1])
    const to=first.site.island.plots.find(p=>p.slot===first.site.slot)
    const requests=wishes(secondRequest).parts
    if(!from||!to||from.slot===to.slot||(from.venueId?to.venueId!==from.venueId:to.name!==from.name)||
     first.site.island.plots.some(p=>p.slot===from.slot)||requests.length!==1||requests[0].slot||
     requests[0].region&&requests[0].region!==regionOf(from.slot))return plain(stepByStep,site)
    const address=(regionOf(from.slot)==='main'?'主岸':'')+position[from.slot]
    secondRequest=secondRequest.replace(originalLot,'在'+address)
   }
   const second=await planConstruction({...task,single:true,site:first.site,message:secondRequest},call)
   if(!second.invite)return plain('两处还没一起画好。'+second.output,site)
   return second
  }
  if(moves.length>1||moves.length&&clauses.some(s=>!moving.test(s)&&(hasVenue(s)||areaIn(s))&&
   (additional(s)||editTerms(s)||hasLevel(s)||tone(s)||resident(s))))return plain(stepByStep,site)
 }
 let text=base?message.replace(base.name,'这座岛'):message
 let area=areaOf(site)
 if(base){
  if(/互换|交换位置|对调|换(?:个|一下)?位置/.test(text))return switchLots(text,site,atlas,task.protect)
  // “在书屋旁边再加花园” refers to the existing bookshop. Keep it
  // out of the list of new structures, also for a named shop or tower.
  const rel=text.match(/^(?:请|麻烦|我想|帮我|在|给|就|为|让|这座岛上|这座岛的)*([^，,。；;、]{0,14}?)(?:的)?(旁边|隔壁|边上|左边|右边|旁|左侧|右侧)(.*)$/)
  if(rel&&rel[1]&&additional(rel[3])&&!additional(rel[1])&&!editTerms(rel[1])&&
   base.plots.some(p=>mentionsSign(rel[1],p.name)||wishes(rel[1]).parts[0]?.kind===p.kind)){
   const ref=preferredPlot(base,site,rel[1],rel[1])
   if(!ref)return plain(whereEdit,site)
   area=regionOf(ref.slot)
   text=rel[2]+rel[3]
  }
 }
 if(/(?:白色|纯白|米白|黑色|纯黑|棕色|咖啡色|灰色|银色|彩虹色|白顶|黑顶)/.test(text)&&/(?:颜色|换成|换为|改成|屋顶|房顶|涂成|顶|墙面|外墙)/.test(text)){
  return plain('现在能用海蓝、薄荷绿、珊瑚红、蜂蜜黄、紫罗兰和玫瑰粉。想试哪种颜色？',site)
 }
 const islandEdit=!initial&&(islandSubject(text)||/^(?:给岛|把岛|岛名|岛叫|岛的|整岛)/.test(text))&&!hasVenue(text.split(/(?:改名|叫|取名|命名)/)[0])
 const decor=ornamentWishes(text)
 const dressing=decorate(text)
 const want=wishes(text,islandEdit&&/改名|名字|取名|命名|叫/.test(text)&&!hasVenue(text))
 if(want.bad)return plain(badName,site)
 const s=want.content
 if(otherArea(s))return plain(areaHelp,site)
 if(!want.parts.length)area=areaIn(s)||area
 const empty=initial&&!want.parts.length&&keepEmpty.test(message)
 const replacement=oldKindTarget(s)
 const heightEdit=heightChange(s)
 const addInstead=!initial&&!heightEdit&&!hasVenue(replacement)&&(
  /(?:加上|(?:新|再|多)?加(?:建|盖|一|个|间|座|栋|处|两|俩)|(?:新|再|多)?添|再来|新增|增加|增设|新放|搭一|建一|造一|盖一|放一|种一|留给|摆一|另一个|新建|再建|再造|开一|再多一|来一|多一)/.test(s)||
  want.parts.length>0&&additional(s)&&!/(?:重新|改建|改造|搬|挪|移|放到|摆到|屋顶换|换成|变成|改成|换到|改名|换个|转成|换为|改变)/.test(s)||
  want.parts.length>0&&!editTerms(s)&&!base.plots.length)
 const mode=initial?'new':addInstead&&!(decor.canAct&&!want.parts.length)?'add':'edit'
 const island=base?structuredClone(base):null
 const all=!initial&&/(?:全都|所有|全部|都换|都改|都刷|全岛|一起换|每栋)/.test(s)
 const plot=!initial&&mode==='edit'&&!all?preferredPlot(island,site,s,text):null
 const scenery=backdrop(s)
 if(!initial&&areaIn(s)&&!islandSubject(s)&&(decor.canAct||dressing||mode==='edit'&&(scenery||reroll(s)))){
  return plain('主岸、北岸和东湾共用风景和点缀。想一起改的话，可以说“把整座岛换成樱花，挂上串灯”。',site)
 }
 const editLook=!initial&&mode==='edit'&&(reroll(s)||scenery||sceneEdit(s)||want.islandName||islandEdit||decor.canAct||dressing)
 if(mode==='add'&&want.islandName&&!want.sign){want.sign=want.islandName;delete want.islandName}
 if(mode==='edit'&&!plot&&!all&&!editLook)return plain(whereEdit,site)
 let dest,height={},lowered
 const scopes=all?regions.filter(r=>s.includes(regionNames[r])):[]
 if(all&&!scopes.length&&/(?:这里|这边|这片|这个区)/.test(s))scopes.push(area)
 const targets=all?island.plots.filter(p=>(!scopes.length||scopes.includes(regionOf(p.slot)))&&
  (!want.parts.length||want.parts.some(r=>r.kind===p.kind&&(!r.slot||r.slot===localSlot(p.slot))))):[]
 if(mode==='edit'&&all&&hasLevel(s)){
  if(!targets.length)return plain(whereEdit,site)
  for(const p of targets){
   const issue=allowedHeight(p.kind,heightOf(s,p.levels||1))
   if(issue)return plain(issue,site)
  }
 }
 if(mode==='edit'&&plot){
  dest=wantedSlot(s,plot.slot,island.plots)
  if(!dest)return plain('目标片区的三个位置都有安排了。请先指定要互换的位置。',site)
  const occupied=base.plots.find(p=>p.slot===dest)
  if(task.protect&&dest!==plot.slot&&occupied)return plain(position[dest]+'的「'+occupied.name+'」会被挪动。要让它留在原地，请另选一个空位。',site)
  const nextKind=wishes(replacement).parts[0]?.kind
  height=heightOf(nextKind?replacement:s,plot.levels||1)
  const issue=allowedHeight(nextKind||plot.kind,height)
  if(issue)return plain(issue,site)
  if(plot.levels&&nextKind&&!stackable.includes(nextKind))lowered=dest
 }
 if(mode==='edit'&&!heightEdit&&/再(?:加|建|放|造|添)|同时(?:加|建|放|造|添)/.test(s)&&/(?:挪|搬|移|改名|换成)/.test(s))return plain('为了不把两处弄混，先说要移动或改名的那一处。预览里再说想加什么。',site)
 if(mode!=='edit'&&!empty){
  const existing=base?.plots||[]
  for(const r of want.parts){
   const issue=allowedHeight(r.kind,r.height)
   if(issue)return plain(issue,site)
  }
  if(!want.parts.length&&hasLevel(s))return plain(levelHelp,site)
  for(const r of regions){
   const n=want.parts.length?want.parts.filter(p=>(p.region||area)===r).length:Number(r===area)
   if(n+existing.filter(p=>regionOf(p.slot)===r).length>localSlots.length)return plain(capacityHelp(r,existing),site)
  }
 }
 if(!initial&&/重新开始|从头来|重做一座/.test(s))return map('想换一座全新的岛，可以说“另外造一座岛”，原来的岛会保留。',site)
 const count=empty?0:mode==='edit'?(plot?1:0):want.parts.length||(mode==='add'?1:undefined)
 const req=sketchRequest({message,base,mode,slot:plot?.slot,count,decorate:dressing})
 const sketch=parseSketch(await call(req.prompt,req.options),count)
 must(sketch,'没能把这张草图画完整。试着用一两句话描述想要的场景。',422)
 const seed=()=>randomInt(1,2147483648)
 let next=island,slot=site?.slot||''
 if(initial){
  const names=[...coastlines,...atlas.islands.map(i=>i.name)]
  const name=want.islandName||nameOf(names,sketch.name)
  next={id:ticket(),name,seed:seed(),biome:scenery||sketch.biome,plots:[]}
 }else{
  if(mode==='edit'&&want.islandName)next.name=want.islandName
  else if(mode==='edit'&&islandEdit&&namedChange(text))next.name=sketch.name
  if(mode==='edit'&&scenery)next.biome=scenery
  if(mode==='edit'&&reroll(s)){
   next.seed=seed()
   if(!scenery&&/风景|风格|感觉/.test(s))next.biome=sketch.biome
  }
 }
 placeOrnaments(next,decor,sketch.ornament,dressing)
 if(mode==='edit'){
  if(all){
   if(!tone(s)&&!scenery&&!resident(s)&&!decor.canAct&&!dressing&&!hasLevel(s))return plain('可以一起调整整座岛的景色、所有屋顶的配色或接待人。别的变化请指定一间屋子。',site)
   for(const p of targets){
    if(tone(s))p.color=tone(s)
    if(resident(s))p.host=resident(s)
    if(hasLevel(s))setHeight(p,heightOf(s,p.levels||1).levels)
   }
   if(scopes.length){area=scopes[0];slot=''}
  }else if(plot&&(!islandEdit||!!tone(s)||resident(s)||where(s)||hasLevel(s)||replacement&&hasVenue(replacement))){
   slot=revisePlot(next,plot,want,sketch.plots[0],s,dest,height)
  }
  if(isDeepStrictEqual(next,base))return plain('草图和刚才一样。说说想动哪一处，或者试试“把中间的屋顶换成红色”。',site,site.proposed?{kind:'sketch',label:'接着看上一版'}:null)
 }else if(!empty){
  const built=addPlots(next,want,sketch,area)
  if(built.issue)return plain(built.issue,site)
  slot=built.slot
  area=built.region
 }
 next.plots.sort((a,b)=>slots.indexOf(a.slot)-slots.indexOf(b.slot))
 return proposal({island:next,version:atlas.version,slot,region:area,lowered},atlas)
}
