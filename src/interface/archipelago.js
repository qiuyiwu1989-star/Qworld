import {$,el,wrap,btn,primary,link,note,row,tag,title,icon,line,say,disclose} from './dom.js'
import {roster,role,dayKey} from '../shared/catalog.js'
import {islandLimit} from '../shared/atlas.js'
import {landscape,buildings,hues,position,purpose,ornaments,buildExample} from '../shared/place-names.js'
const palette={blue:'#427ab7',mint:'#258767',coral:'#dd5c40',honey:'#e79d21',violet:'#8465be',rose:'#d76592'}
const shores={
 coast:['#a9e5e1','#ffda92','#92c860','#419166'],
 forest:['#8dd5d1','#f2cb89','#84bd56','#217855'],
 blossom:['#bedfef','#ffceb2','#b0d88c','#f3939b'],
 autumn:['#a0dcd9','#f4cb8f','#e9bb54','#d16039'],
 snow:['#9fcde8','#cfebf7','#f7faf5','#6491aa'],
 night:['#344589','#9096ce','#647cb0','#373d78']
}
function face(id){
 const img=el('img','','portrait')
 img.src='/face-'+roster.findIndex(p=>p.id===id)+'.png';img.alt=''
 return img
}
// A small tide chart from the same positions and roof colours as the 3D scene.
// Used on the pier and in the flat mode, including machines without WebGL.
function chart(island){
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
 svg.setAttribute('viewBox','0 0 192 120')
 svg.setAttribute('aria-hidden','true')
 svg.classList.add('tideChart')
 const draw=(name,fill,attributes)=>{
  const n=document.createElementNS(svg.namespaceURI,name)
  for(const [k,v] of Object.entries({fill,...attributes}))n.setAttribute(k,String(v))
  svg.append(n)
 }
 const [sea,sand,land,leaf]=shores[island.biome]
 draw('rect',sea,{x:0,y:0,width:192,height:120,rx:21})
 for(const [cx,cy,rx,ry] of [[97,68,83,43],[97,64,78,41],[97,58,71,36]]){
  draw('ellipse',rx===83?'#ffffff69':rx===78?sand:land,{cx,cy,rx,ry})
 }
 for(const [x,y] of [[12,29],[16,95],[140,12],[8,75],[155,100],[164,38],[65,105]]){
  draw('path','none',{d:'M'+x+' '+y+'q3 2 6 0t6 0',stroke:'#ffffffa1','stroke-width':2,'stroke-linecap':'round'})
 }
 draw('path','none',{d:'M45 65 Q96 94 147 65 M96 40V97',stroke:sand,'stroke-width':5,'stroke-linecap':'round'})
 for(const [cx,cy] of [[42,42],[53,35],[63,27],[74,33],[119,30],[132,30],[148,39],[73,72],[120,76]]){
  const r=6+((cx+island.seed)%5)
  draw('rect','#6a4431',{x:cx-1.5,y:cy+2,width:3,height:r+2})
  draw('circle',leaf,{cx,cy,r})
  draw('circle','#ffffff49',{cx:cx-2,cy:cy-2,r:r*.56})
 }
 draw('rect','#a06035',{x:89,y:88,width:14,height:24,rx:1})
 for(const y of [88,94,100,106])draw('rect','#d79950',{x:87,y,width:18,height:5,rx:1})
 for(const p of island.plots){
  const [x,y]={left:[49,64],center:[96,41],right:[143,64]}[p.slot],roof=palette[p.color]
  draw('ellipse','#23331d33',{cx:x,cy:y+6,rx:17,ry:5})
  if(p.kind==='garden'){
   for(const offset of [-11,0,11])draw('circle',roof,{cx:x+offset,cy:y-3,r:7})
   continue
  }
  const tower=['lighthouse','observatory'].includes(p.kind)
  const h=tower?21:13,w=tower?8:11
  draw('rect','#fff8dc',{x:x-w,y:y+5-h,width:2*w,height:h,rx:2})
  draw('path',roof,{d:'M'+(x-w-4)+' '+(y+7-h)+'l'+(w+4)+' -12 '+(w+4)+' 12Z'})
  draw('rect','#704529',{x:x-3,y:y-3,width:6,height:8,rx:2})
 }
 return svg
}
const takeBoat=offer=>offer.mode==='remove'?'确认收起':offer.mode==='new'?'就这样建':'确认改建'
const attached=(island,plot)=>landscape[island.biome]+' · '+position[plot.slot]+' · '+hues[plot.color]+buildings[plot.kind]
const findIsland=(c,id)=>c.state().atlas.islands.find(i=>i.id===id)
const unavailable=c=>line('本机千问还没就绪','查看本机通道',()=>c.open('channels'),'next','settings')
const namedButton=(item,id)=>{item.id=id;return item}
function begin(c,text){
 if(c.canTalk())return c.dialogue().cue(text)
 c.open('channels')
}
function edit(c,island,slot){
 if(c.canTalk())return c.dialogue().design(island.id,slot)
 c.open('channels')
}
function atlas(c){
 const {islands,version,undo}=c.state().atlas
 const example=islands.length?'另外造一座星夜小岛，中间有天文台，右边有能开圆桌的咖啡馆。':buildExample
 const start=wrap('tideStart',el('strong','想去哪儿，就把它说出来。'),
  note('“'+example+'”'),c.canTalk()?namedButton(primary('和伙伴造岛',()=>begin(c,example),'chat'),'startIsland'):unavailable(c))
 const entries=islands.map(island=>{
  const item=btn('',()=>c.coast.sail(island.id),'sailCard')
  const info=island.plots.length?island.plots.map(p=>p.name).join('、'):'还没有盖房子'
  item.setAttribute('aria-label','去'+island.name)
  item.append(chart(island),wrap('grow',el('b',island.name),el('small',landscape[island.biome]+' · '+info)),icon('boat'))
  return item
 })
 const reverse=undo&&namedButton(btn('撤销「'+undo.label+'」',()=>c.coast.undo(version),'secondary','back'),'undoBuild')
 c.render('我的群岛',
  !entries.length&&start,
  entries.length?row(tag('南岸码头 · '+entries.length+' 条航线'),reverse):reverse,
  ...entries,
  !!entries.length&&entries.length<islandLimit&&start,
  disclose('这片海可以怎么建？',note('从码头可以再开 '+(islandLimit-islands.length)+' 条航线。每座岛有左、中、右三个位置。风铃岛和原来的邻岛会一直在。'),
   note('可以描述用途，或者点名要一间书屋、小屋、咖啡馆、画室、风车工坊、灯塔、花园、舞台或天文台。'),
   note('还可以直接说“挂串灯和三角彩旗”“种满野花，我想看萤火虫”。'),
   note('在岛上说“中间加一座天文台”或“让小邱在书屋接待”。想腾出地方可以说“拆掉天文台”或“收起这座岛”。确认后才改变存档。只能撤销上一次建设。'),
   note('草图会在刷新页面或半小时后失效。落成的岛保存在本机手帐里，进入备份，不出现在访客窗口。')))
}
function chartPage(c,{id,frame}){
 const island=frame?.offer.island||findIsland(c,id)
 if(!island)return c.render('航线已变更',primary('回到群岛',()=>c.first('atlas')))
 const staging=!!frame
 const action=plot=>staging?c.open('seaside',{id:island.id,slot:plot.slot,frame}):c.open('seaside',{id:island.id,slot:plot.slot})
 const detail=staging&&frame.offer.remove?'这座岛和所有场所将一起收起，已保存的工作仍然保留。':staging?frame.output:'点一处场所看看。'
 const buttons=staging?c.coast.controls(frame,'flat'):row(btn('改建这里',()=>edit(c,island),'secondary','chat'),btn('我的群岛',()=>c.first('atlas'),'secondary','boat'))
 c.render(staging?'预览 · '+island.name:island.name,
  wrap('tidePicture',chart(island)),row(tag(landscape[island.biome]),tag(island.plots.length+' 处场所'),staging&&tag('还没写入存档','warm')),
  island.details?.length&&note(island.details.map(k=>ornaments[k]).join(' · ')),
  note(detail),buttons,
  ...island.plots.map(p=>line(position[p.slot]+' · '+p.name,hues[p.color]+buildings[p.kind]+' · '+role(p.host).name+' · '+purpose[p.action],()=>action(p),'next',face(p.host))),
  !staging&&c.state().atlas.undo?.id===island.id&&link('撤销上次建设',()=>c.coast.undo(c.state().atlas.version)))
}
function seaside(c,{id,slot,frame}){
 const island=frame?.offer.island||findIsland(c,id)
 const plot=island?.plots.find(p=>p.slot===slot)
 if(!plot)return c.render('场所已变更',primary('回到群岛',()=>c.first('atlas')))
 const person=role(plot.host)
 const heading=wrap('hostGreeting',face(person.id),wrap('grow',el('b',person.name+' · '+person.role),el('small',attached(island,plot))))
 if(frame)return c.render(plot.name,heading,
  el('div','落成后，可以和 '+person.name+' 在这里'+purpose[plot.action]+'。','big'),
  note('现在是预览。可以直接告诉我“改个名字”“换成绿屋顶”或“让另一位伙伴来接待”。'),
  c.coast.controls(frame,'place'))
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
 c.render(plot.name,heading,
  el('div',reading?'带一本书来，我们一起读。':person.question,'big'),
  c.canTalk()&&plot.action==='meet'&&primary(reading?'聊一场读书会':'和两位伙伴聊聊',()=>c.dialogue().cue(person.name+' 和 '+cohost+' 一起讨论，'+(reading?'这场读书会我们要聊的是':'我想讨论的是'),person.id),'chat'),
  row(primary(purpose[plot.action],enter,plot.action==='meet'?'people':'arrow'),
   plot.action!=='talk'&&btn('和 '+person.name+' 聊聊',chat,'secondary','chat')),
  note('在「'+island.name+'」的这间'+buildings[plot.kind]+'，接待人和用途都能改。'),
  row(link('改建这里',()=>edit(c,island,slot)),link('看整座岛',()=>c.open('chartPage',{id}))))
}
export const archipelagoViews={atlas,chartPage,seaside}

export function createArchipelago(c){
 const tray=$('shoreTray'),view=$('view')
 let trip=null,applying=false,expiry
 const version=()=>c.state().atlas.version
 const valid=frame=>frame?.offer?.kind==='build'&&!frame.offer.done&&frame.offer.version===version()&&c.dialogue().has(frame)
 function stop(){
  clearTimeout(expiry);trip=null
  tray.replaceChildren();tray.hidden=true
  delete view.dataset.coast
 }
 function launch(island,frame=null,direct=false){
  c.dismiss()
  if(c.flat()||!c.world()){
   stop()
   c.first('chartPage',{id:island.id,frame})
   return
  }
  trip={island,frame,version:version()}
  if(!c.world().enter('frontier',{island,preview:!!frame||direct})){
   stop()
   c.first('chartPage',{id:island.id,frame})
   return
  }
  draw()
 }
 function sail(id){
  const island=findIsland(c,id)
  if(!island){c.first('atlas');say('这条航线已变化，请重新选岛。',true);return}
  launch(island)
 }
 function preview(frame){
  if(!valid(frame)){c.first('atlas');say('草图已过期或群岛已变化，请重新选岛。',true);return}
  launch(frame.offer.island,frame)
 }
 function close(){
  const home=trip?.frame&&findIsland(c,trip.island.id)
  c.dismiss()
  if(home)launch(home,null,true)
  else c.world()?.leave()
 }
 async function land(frame){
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
    }else launch(savedIsland,null,true)
   }
   say(saved.removed?'已收起「'+island.name+'」':mode==='new'?'「'+island.name+'」落成了，点招牌去看看吧。':'已保存「'+island.name+'」的新样子。')
  }catch(e){
   try{await c.sync()}catch{}
   throw e
  }finally{applying=false;sync()}
 }
 async function undo(expected){
  if(applying)return
  if(version()!==expected){c.first('atlas');say('群岛有变化，重新看一下。',true);return}
  const before=c.state().atlas.undo
  if(!before||!confirm('撤销「'+before.label+'」？这次撤销无法重做。'))return
  applying=true
  try{
   const result=await c.post('undo-build',{version:expected})
   if(result.removed){
    if(trip?.island.id===result.id)c.world()?.leave()
    c.first('atlas')
   }else launch(findIsland(c,result.id),null,true)
   say('已撤销「'+before.label+'」。')
  }finally{applying=false;sync()}
 }
 function controls(frame,mode){
  if(!valid(frame))return row(note('这张草图已失效。'),btn('回到群岛',()=>c.first('atlas')))
  const apply=primary(takeBoat(frame.offer),()=>land(frame),frame.offer.remove?'minus':'flag')
  if(frame.offer.remove)apply.classList.add('store-away')
  apply.id='land-'+mode
  const revise=btn('再改一句',()=>c.dialogue().resume(frame),'secondary','chat')
  revise.id='revise-'+mode
  return wrap('shoreDecide',revise,apply)
 }
 function draw(){
  clearTimeout(expiry)
  if(!trip)return
  const {island,frame}=trip
  const id=island.id
  view.dataset.coast=frame?'try':'live'
  const title=frame?'预览 · '+island.name:island.name
  $('location').textContent=title
  $('leave').textContent=frame?'退出预览':'返航'
  tray.hidden=false
  if(!frame){
   tray.replaceChildren(btn('我的群岛',()=>c.first('atlas'),'','boat'),btn('改建这里',()=>edit(c,island),'','chat'))
   return
  }
  if(!valid(frame)){
   tray.replaceChildren(note('草图已失效，存档没有变化。'),btn('退出预览',close,'secondary'))
   return
  }
  const offer=frame.offer
  const summary=offer.remove?'将收起全岛及 '+island.plots.length+' 处场所':
   offer.changes.length>1&&island.plots.length>1?[landscape[island.biome],...island.plots.map(p=>p.name)].join(' · '):
   offer.changes.at(-1)||'先逛逛，确认后才会保存。'
  const details=btn('',()=>c.first('chartPage',{id,frame}),'shoreBrief')
  details.setAttribute('aria-label','看完整草图 · '+island.name)
  details.append(face(frame.speaker),wrap('grow',el('b','预览 · '+island.name),el('small',summary)),icon('next'))
  tray.replaceChildren(details,controls(frame,'3d'))
  expiry=setTimeout(draw,Math.max(1,frame.expires-Date.now()+25))
 }
 function sync(){
  if(!trip||applying)return
  if(trip.frame){
   if(!valid(trip.frame))draw()
   return
  }
  if(trip.version===version())return
  const found=findIsland(c,trip.island.id)
  if(!found){c.world()?.leave();say('这一座岛已收起。');return}
  if(JSON.stringify(trip.island)===JSON.stringify(found))trip.version=version()
  else{
   // Never dismiss a writer's open sheet because a second window changed
   // the coast. Refresh only the scenery underneath it.
   trip={island:found,frame:null,version:version()}
   c.world().enter('frontier',{island:found,preview:true})
   draw()
  }
 }
 function select(slot){
  if(trip)c.first('seaside',{id:trip.island.id,slot,frame:trip.frame})
 }
 function greet(slot){
  if(!trip)return
  const p=trip.island.plots.find(x=>x.slot===slot)
  if(!p||trip.frame||!c.canTalk())return select(slot)
  return c.dialogue().cue('',p.host)
 }
 function discard(id){
  if(trip?.frame&&trip.island.id===id)close()
 }
 return {sail,preview,select,greet,controls,undo,stop,close,sync,discard,
  revise:()=>trip?.frame?c.dialogue().resume(trip.frame):c.talk(),
  get shore(){return trip&&!trip.frame?trip.island.id:''},
  get previewing(){return !!trip?.frame}}
}
