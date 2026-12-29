import {$,el,wrap,btn,primary,link,note,row,tag,icon,line,say,disclose} from './dom.js'
import {roster,role,dayKey} from '../shared/catalog.js'
import {islandLimit} from '../shared/atlas.js'
import {landscape,buildings,hues,position,purpose,ornaments,buildExample} from '../shared/place-names.js'
import {regionNames,regionOf,slotFor,occupiedRegions,projectRegion} from '../../Qworld/regions.js'
import {regionChanges,shelfPlan} from '../../Qworld/blueprint.js'
import {drawMap} from '../../Qworld/map.js'
import {seaChart,landing} from './sea-chart.js'
import {markedVenues} from '../shared/desks.js'

function face(id){
 const img=el('img','','portrait')
 img.src='/face-'+roster.findIndex(p=>p.id===id)+'.png';img.alt=''
 return img
}
const takeBoat=offer=>offer.mode==='remove'?'确认收起':offer.mode==='new'?'就这样建':'确认改建'
const tiers=p=>p.levels?' · '+p.levels+' 层':''
const attached=(island,plot)=>landscape[island.biome]+' · '+position[plot.slot]+' · '+hues[plot.color]+buildings[plot.kind]+tiers(plot)
const findIsland=(c,id)=>c.state().atlas.islands.find(i=>i.id===id)
const unavailable=c=>line('本机千问还没就绪','查看本机通道',()=>c.open('channels'),'next','settings')
const namedButton=(item,id)=>{item.id=id;return item}
const seaLink=(c,from)=>btn('群岛航海图',()=>c.open('seaChart',from),'secondary','compass')
function begin(c,text){
 if(c.canTalk())return c.dialogue().cue(text)
 c.open('channels')
}
function edit(c,island,slot,region,request=''){
 if(!c.canTalk())return c.open('channels')
 const current=findIsland(c,island.id)
 if(!current||JSON.stringify(current)!==JSON.stringify(island)){
  say('这座岛有变化，请重新看一眼再改建。',true)
  return c.first('atlas')
 }
 return c.dialogue().design(island.id,slot,slot?regionOf(slot):region||'main',request)
}
function routes(island,current,go,withMap=false){
 const choices=occupiedRegions(island)
 if(choices.length<=1)return null
 const lane=wrap('shoreRoute')
 lane.setAttribute('role','group')
 lane.setAttribute('aria-label','切换片区')
 for(const key of choices){
  const name=regionNames[key],item=btn('',()=>{if(key!==current)return go(key)},'shoreLeg')
  item.dataset.region=key
  item.setAttribute('aria-label',name)
  item.setAttribute('aria-pressed',String(key===current))
  if(withMap)item.append(drawMap(island,key))
  item.append(el('span',name))
  lane.append(item)
 }
 return lane
}
function atlas(c,from){
 const {islands,version,undo}=c.state().atlas
 const example=islands.length?'另外造一座星夜小岛，中间有天文台，右边有能开圆桌的咖啡馆。':buildExample
 const start=wrap('tideStart',el('span','Qworld · 懿世界','worldStamp'),el('strong','想去哪儿，就把它说出来。'),
  note('“'+example+'”'),c.canTalk()?namedButton(primary('和伙伴造岛',()=>begin(c,example),'chat'),'startIsland'):unavailable(c))
 const entries=islands.map(island=>{
  const item=btn('',()=>c.coast.sail(island.id),'sailCard')
  const areas=occupiedRegions(island)
  const info=areas.length>1?areas.map(a=>regionNames[a]).join('、')+' · '+island.plots.length+' 处场所':
   island.plots.length?island.plots.map(p=>p.name).join('、'):'还没有盖房子'
  item.setAttribute('aria-label','去'+island.name)
  item.append(drawMap(island,landing(island)),wrap('grow',el('b',island.name),el('small',landscape[island.biome]+' · '+info)),icon('boat'))
  return item
 })
 const reverse=undo&&namedButton(btn('撤销「'+undo.label+'」',()=>c.coast.undo(version),'secondary','back'),'undoBuild')
 c.render('我的群岛',
  row(seaLink(c,from)),
  !entries.length&&start,
  entries.length?row(tag('南岸码头 · '+entries.length+' 条航线'),reverse):reverse,
  ...entries,
  !!entries.length&&entries.length<islandLimit&&start,
  disclose('这片海可以怎么建？',note('从码头可以再开 '+(islandLimit-islands.length)+' 条航线。风铃岛和原来的邻岛会一直在。'),
   note('主岸、北岸、东湾各有左、中、右三个位置。一座岛最多九处。试着说“在北岸加一间书屋”，再说“把书屋改成三层”。小屋、书屋、咖啡馆和画室都能加层。'),
   note('还可以建风车工坊、灯塔、花园、舞台和天文台，挂串灯和三角彩旗，沿路种野花。'),
   note('在岛上说“让小邱在书屋接待”。想腾出地方可以说“拆掉天文台”或“收起这座岛”。确认后才改变存档。只能撤销上一次建设。'),
   note('草图会在刷新页面或半小时后失效。落成的岛保存在本机手帐里，进入备份，不出现在访客窗口。')))
}
function chartPage(c,{id,frame,region}){
 const island=frame?.offer?.island||(!frame&&findIsland(c,id))
 if(!island)return c.render('航线已变更',primary('回到群岛',()=>c.first('atlas')))
 const staging=!!frame,at=landing(island,region||frame?.offer.region)
 const saved=!staging&&markedVenues(c.state())
 const here=island.plots.filter(p=>regionOf(p.slot)===at)
 const action=plot=>c.open('seaside',{id:island.id,slot:plot.slot,frame})
 const jump=next=>c.open('chartPage',{id:island.id,frame,region:next},true)
 const detail=staging&&frame.offer.remove?'这座岛和所有场所将一起收起，已保存的工作仍然保留。':staging?frame.output:
  here.length?'点一处场所看看。':'这里还有三个空位。可以说“在主岸加一间书屋”。'
 const from={id:island.id,region:at}
 const buttons=staging?c.coast.controls(frame,'flat',at):row(btn('改建这里',()=>edit(c,island,'',at),'secondary','chat'),btn('我的群岛',()=>c.first('atlas',from),'secondary','boat'),seaLink(c,from))
 const sail=(!c.flat()&&c.world())?primary('前往'+regionNames[at],()=>frame?c.coast.preview(frame,at):c.coast.sail(island.id,at),'boat'):null
 c.render(staging?'预览 · '+island.name:island.name,
  wrap('tidePicture',drawMap(island,at)),routes(island,at,jump),
  row(tag(landscape[island.biome]),tag(regionNames[at]+' · '+here.length+' 处场所'),staging&&tag('还没写入存档','warm'),sail),
  island.details?.length&&note(island.details.map(k=>ornaments[k]).join(' · ')),
  note(detail),buttons,
  ...here.map(p=>line(position[p.slot]+' · '+p.name,(saved&&saved.has(p.venueId)?'留有项目书签 · ':'')+hues[p.color]+buildings[p.kind]+tiers(p)+' · '+role(p.host).name+' · '+purpose[p.action],()=>action(p),'next',face(p.host))),
  !staging&&c.state().atlas.undo?.id===island.id&&link('撤销上次建设',()=>c.coast.undo(c.state().atlas.version)))
}

// Only a count crosses into Qworld. The proposed change is an editable
// sentence. Neither opening the door nor asking to see the idea starts a job.
async function shelves(c,island,plot,holder){
 try{
  const {count}=await c.request('shelf-size')
  if(!c.visible()||!holder.isConnected)return
  if(!count){holder.remove();return}
  const {rows,levels,suggestedLevels}=shelfPlan(count,plot.levels)
  const taller=suggestedLevels>levels
  const shelf=wrap('qShelves')
  shelf.setAttribute('aria-hidden','true')
  for(const floor of rows.toReversed()){
   const rack=wrap('qShelf',el('small',floor.level+' 层'))
   for(const n of floor.bays){
    const bay=wrap('qBay')
    for(let i=0;i<Math.min(n,7);i++)bay.append(el('i'))
    rack.append(bay)
   }
   shelf.append(rack)
  }
  const word=['','一','二','三'][suggestedLevels]
  const prompt='把这间书屋改成'+word+'层，保留原来的屋顶颜色。'
  holder.replaceChildren(el('b','公开书架 · '+count+' 条资料'),shelf,
    note(taller?'按每层六格、每格约 24 条来摆，可以把书屋扩成'+word+'层。':'书脊示意公开资料的陈列密度。资料增减会更新陈列。'),
    row(btn('翻开书架',()=>c.open('library'),'secondary','book'),
      taller&&c.canTalk()&&btn('和伙伴商量加层',()=>edit(c,island,plot.slot,'',prompt),'secondary','chat')))
 }catch{if(c.visible())holder.remove()}
}
function seaside(c,{id,slot,frame}){
 const island=frame?.offer?.island||(!frame&&findIsland(c,id))
 const plot=island?.plots.find(p=>p.slot===slot)
 if(!plot)return c.render('场所已变更',primary('回到群岛',()=>c.first('atlas')))
 const person=role(plot.host)
 const heading=wrap('hostGreeting',face(person.id),wrap('grow',el('b',person.name+' · '+person.role),el('small',attached(island,plot))))
 if(frame)return c.render(plot.name,heading,
  el('div','落成后，可以和 '+person.name+' 在这里'+purpose[plot.action]+'。','big'),
  note('现在是预览。可以直接告诉我“改个名字”“换成绿屋顶”或“让另一位伙伴来接待”。'),
  c.coast.controls(frame,'place',regionOf(slot)))
 const duo=person.id==='fande'?'claude':'fande'
 function enter(){
  if(plot.action==='talk')return c.canTalk()?c.dialogue().cue('',person.id):c.open('resident',{id:person.id})
  const options=plot.action==='meet'?{team:[person.id,duo]}:plot.action==='compose'?{owner:person.id,team:[person.id],skill:'write'}:
    plot.action==='diary'?{source:island.name+' · '+plot.name+' · '+dayKey()}:{}
  c.open(plot.action,options)
 }
 const chat=()=>c.canTalk()?c.dialogue().cue('',person.id):c.open('resident',{id:person.id})
 const reading=plot.action==='meet'&&plot.kind==='library'
 const cohost=role(duo).name
 const holder=plot.kind==='library'&&wrap('qShelfPanel')
 c.render(plot.name,heading,
  plot.venueId&&c.station?.(plot.venueId),
  el('div',reading?'带一本书来，我们一起读。':person.question,'big'),
  c.canTalk()&&plot.action==='meet'&&primary(reading?'聊一场读书会':'和两位伙伴聊聊',()=>c.dialogue().cue(person.name+' 和 '+cohost+' 一起讨论，'+(reading?'这场读书会我们要聊的是':'我想讨论的是'),person.id),'chat'),
  row(primary(purpose[plot.action],enter,plot.action==='meet'?'people':'arrow'),
   plot.action!=='talk'&&btn('和 '+person.name+' 聊聊',chat,'secondary','chat')),
  note('在「'+island.name+'」的这间'+buildings[plot.kind]+'，接待人和用途都能改。'),
  row(link('改建这里',()=>edit(c,island,slot)),link('看整座岛',()=>c.open('chartPage',{id,region:regionOf(slot)}))),
  holder)
 if(holder)return shelves(c,island,plot,holder)
}
export const archipelagoViews={atlas,chartPage,seaside,seaChart}

export function createArchipelago(c){
 const tray=$('shoreTray'),passage=$('shorePassage'),view=$('view')
 let trip=null,applying=false,expiry
 const version=()=>c.state().atlas.version
 const valid=frame=>frame?.offer?.kind==='build'&&!frame.offer.done&&frame.offer.version===version()&&c.dialogue().has(frame)
 function stop(){
  clearTimeout(expiry);trip=null
  tray.replaceChildren();tray.hidden=true
  passage.replaceChildren();passage.hidden=true
  delete view.dataset.coast
  delete view.dataset.region
 }
 function launch(island,frame=null,direct=false,requested){
  c.dismiss()
  const region=landing(island,requested)
  if(c.flat()||!c.world()){
   stop()
   c.first('chartPage',{id:island.id,frame,region})
   return
  }
  trip={island,frame,version:version(),region}
  if(!c.world().enter('frontier',{island:projectRegion(island,region),preview:!!frame||direct})){
   stop()
   c.first('chartPage',{id:island.id,frame,region})
   return
  }
  draw()
 }
 function sail(id,region){
  const island=findIsland(c,id)
  if(!island){c.first('atlas');say('这条航线已变化，请重新选岛。',true);return}
  launch(island,null,false,region)
 }
 function preview(frame,region){
  if(!valid(frame)){c.first('atlas');say('草图已过期或群岛已变化，请重新选岛。',true);return}
  launch(frame.offer.island,frame,false,region||frame.offer.region)
 }
 function close(){
  const home=trip?.frame&&findIsland(c,trip.island.id)
  c.dismiss()
  if(home)launch(home,null,true,trip.region)
  else c.world()?.leave()
 }
 async function land(frame,region){
  if(applying)return
  if(!valid(frame)){say('这张草图已失效，群岛未更改。请回码头再选一次。',true);return}
  const {mode,island}=frame.offer
  if(mode==='remove'&&!confirm('收起「'+island.name+'」和岛上全部场所？手帐里的工作都会保留。'))return
  applying=true
  const context=trip
  try{
   const saved=await c.post('island-approve',{id:frame.id})
   frame.offer.done=saved
   frame.basis='我的群岛'
   frame.output=saved.removed?'「'+island.name+'」已收起。':'「'+island.name+'」已保存在群岛。'
   frame.hint='可以在「我的群岛」撤销上次建设。'
   if(context===trip){
    const savedIsland=findIsland(c,saved.id)
    if(saved.removed||!savedIsland){
     if(trip)c.world()?.leave()
     c.first('atlas')
    }else launch(savedIsland,null,true,region||frame.offer.region)
   }
   say(saved.removed?'已收起「'+island.name+'」':mode==='new'?'「'+island.name+'」落成了，点招牌去看看吧。':'已保存「'+island.name+'」的新样子。')
  }catch(e){
   try{await c.sync()}catch{}
   throw e
  }finally{applying=false;sync()}
 }
 async function undo(expected){
  if(applying)return
  if(version()!==expected){c.first('atlas');say('群岛有变化，重新看一下。');return}
  const before=c.state().atlas.undo
  if(!before||!confirm('撤销「'+before.label+'」？这次撤销无法重做。'))return
  applying=true
  const changed=regionChanges(findIsland(c,before.id),before.before)
  const focus=changed.find(({region})=>before.before?.plots.some(p=>regionOf(p.slot)===region))
  try{
   const result=await c.post('undo-build',{version:expected})
   if(result.removed){
    if(trip?.island.id===result.id)c.world()?.leave()
    c.first('atlas')
   }else launch(findIsland(c,result.id),null,true,focus?.region)
   say('已撤销「'+before.label+'」。')
  }finally{applying=false;sync()}
 }
 function controls(frame,mode,region){
  if(!valid(frame))return row(note('这张草图已失效。'),btn('回到群岛',()=>c.first('atlas')))
  const apply=primary(takeBoat(frame.offer),()=>land(frame,region),frame.offer.remove?'minus':'flag')
  if(frame.offer.remove)apply.classList.add('store-away')
  apply.id='land-'+mode
  const revise=btn('再改一句',()=>c.dialogue().resume(frame,region),'secondary','chat')
  revise.id='revise-'+mode
  return wrap('shoreDecide',revise,apply)
 }
 function ribbons(){
  if(!trip||trip.frame)return
  const saved=markedVenues(c.state())
  for(const sign of view.querySelectorAll('.coast-mark[data-slot]')){
   const slot=slotFor(trip.region,sign.dataset.slot)
   const plot=trip.island.plots.find(p=>p.slot===slot)
   const marked=plot&&saved.has(plot.venueId)
   sign.toggleAttribute('data-bookmarked',!!marked)
   if(marked)sign.setAttribute('aria-description','留有项目书签')
   else sign.removeAttribute('aria-description')
  }
 }
 function draw(){
  clearTimeout(expiry)
  if(!trip)return
  const {island,frame,region}=trip
  const id=island.id
  view.dataset.coast=frame?'try':'live'
  view.dataset.region=region
  const title=frame?'预览 · '+island.name:island.name
  $('location').textContent=title
  $('leave').textContent=frame?'退出预览':'返航'
  tray.hidden=false
  const lane=routes(island,region,next=>{
   if(applying)return
   if(frame&&!valid(frame)){draw();return}
   const keyboard=passage.contains(document.activeElement)
   launch(island,frame,true,next)
   if(keyboard)passage.querySelector('[aria-pressed=true]')?.focus({preventScroll:true})
  },true)
  passage.replaceChildren()
  passage.hidden=!lane
  if(lane)passage.append(lane)
  if(!frame){
   ribbons()
   tray.replaceChildren(btn('我的群岛',()=>c.first('atlas'),'','boat'),btn('改建这里',()=>edit(c,island,'',region),'','chat'))
   return
  }
  if(!valid(frame)){
   passage.hidden=true
   tray.replaceChildren(note('草图已失效，存档没有变化。'),btn('退出预览',close,'secondary'))
   return
  }
  const offer=frame.offer
  const summary=offer.remove?'将收起全岛及 '+island.plots.length+' 处场所':
   offer.changes.length>1&&island.plots.length>1?
     [lane?regionNames[region]:landscape[island.biome],...island.plots.filter(p=>regionOf(p.slot)===region).map(p=>p.name+tiers(p))].join(' · '):
     offer.changes.at(-1)||'先逛逛，确认后才会保存。'
  const info=btn('',()=>c.first('chartPage',{id,frame,region}),'shoreBrief')
  info.setAttribute('aria-label','看完整草图 · '+island.name)
  info.append(face(frame.speaker),wrap('grow',el('b','预览 · '+island.name),el('small',summary)),icon('next'))
  tray.replaceChildren(info,controls(frame,'3d',region))
  expiry=setTimeout(draw,Math.max(1,frame.expires-Date.now()+25))
 }
 function sync(){
  if(!trip||applying)return
  if(trip.frame){
   if(!valid(trip.frame))draw()
   return
  }
  if(trip.version===version()){ribbons();return}
  const found=findIsland(c,trip.island.id)
  if(!found){c.world()?.leave();say('这一座岛已收起。');return}
  const region=landing(found,trip.region)
  const affected=regionChanges(trip.island,found)
  // Never dismiss a writer's open sheet because a second window changed
  // the coast. Other regions only refresh the route buttons.
  if(region!==trip.region||affected.some(change=>change.region===region))
   c.world().enter('frontier',{island:projectRegion(found,region),preview:true})
  trip={island:found,frame:null,version:version(),region}
  draw()
 }
 function select(local){
  if(trip)c.first('seaside',{id:trip.island.id,slot:slotFor(trip.region,local),frame:trip.frame})
 }
 function greet(local){
  if(!trip)return
  const p=trip.island.plots.find(x=>x.slot===slotFor(trip.region,local))
  if(!p||trip.frame||!c.canTalk())return select(local)
  return c.dialogue().cue('',p.host)
 }
 function discard(id){
  if(trip?.frame&&trip.island.id===id)close()
 }
 return {sail,preview,select,greet,controls,undo,stop,close,sync,discard,
  revise:()=>trip?.frame?c.dialogue().resume(trip.frame,trip.region):c.talk(),
  get shore(){return trip&&!trip.frame?trip.island.id:''},
  get region(){return trip?.region||'main'},
  get previewing(){return !!trip?.frame}}
}
