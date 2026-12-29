import {regions,regionNames,regionOf,slotFor,localSlot,slots,stackable,kinds,colors,biomes,drawMap,mapGeometry,projectRegion,moveVenue} from '../index.js'
import {example,generateIsland,pack,unpack,venue} from './island.js'
import {createViewer} from './viewer.js'

const $=id=>document.getElementById(id)
const menu=$('menu'),canvas=$('waterfront'),flat=$('flat'),pins=$('pins'),arrowKeys=new Set()
const place={left:'左侧',center:'中央',right:'右侧'}
const tones={blue:['海蓝','#3a88c2'],mint:['薄荷','#348e73'],coral:['珊瑚','#de664f'],honey:['蜂蜜','#e2a52f'],violet:['藤紫','#9071bd'],rose:['玫瑰','#db75a0']}
const scenery={coast:'碧海晴空',forest:'森林深处',blossom:'樱花春日',autumn:'红枫秋日',snow:'雪中小镇',night:'群星之夜'}
const levelNames=['','一层','二层','三层']
const address=slot=>regionNames[regionOf(slot)]+' · '+place[localSlot(slot)]
const count=r=>island.plots.filter(p=>regionOf(p.slot)===r).length
const vacancies=()=>slots.filter(s=>!island.plots.some(p=>p.slot===s))
const selected=()=>island.plots.find(p=>p.slot===slot)
const record=()=>({island,region,slot})
let island=example(),region='main',slot='center',viewer,planView=false,noticeTimer
const history=[]

function notice(text){
  clearTimeout(noticeTimer)
  $('notice').textContent=text
  noticeTimer=setTimeout(()=>$('notice').textContent='',2400)
}
function button(label,run,opts={}){
  const b=document.createElement('button')
  b.type='button'
  if(opts.style)b.className=opts.style
  if(opts.color){
    const dot=document.createElement('i')
    dot.className='dot'
    dot.style.backgroundColor=tones[opts.color][1]
    b.append(dot)
  }
  const span=document.createElement('span')
  span.textContent=label
  b.append(span)
  b.disabled=!!opts.disabled
  if(opts.hint)b.title=opts.hint
  b.onclick=run
  return b
}
function choose(title,note,options){
  arrowKeys.clear()
  $('heading').textContent=title
  $('description').textContent=note
  $('choices').replaceChildren(...options.map(([label,run,opts])=>button(label,()=>{
    menu.close()
    run()
  },opts)))
  menu.showModal()
}
$('close').onclick=()=>menu.close()
menu.onclick=e=>{
  if(e.target!==menu)return
  const r=menu.getBoundingClientRect()
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)menu.close()
}

// Validate and copy before replacing any state. History never goes into a
// download. Import is an undoable operation, just like adding a storey.
function commit(candidate,where,message){
  const next=unpack(pack(candidate))
  if(history.length>=32)history.shift()
  history.push(record())
  island=next
  visit(where?regionOf(where):region,where)
  notice(message)
}
function alter(changes,message){
  const copy=structuredClone(island)
  const plot=copy.plots.find(p=>p.slot===slot)
  Object.assign(plot,changes)
  if(plot.levels===1)delete plot.levels
  commit(copy,plot.slot,message)
}
function visit(next,which){
  region=next
  const list=island.plots.filter(p=>regionOf(p.slot)===region)
  slot=list.find(p=>p.slot===which)?.slot||list.find(p=>localSlot(p.slot)==='center')?.slot||list[0]?.slot
  render()
}
function select(where){
  if(!island.plots.some(p=>p.slot===where)||regionOf(where)!==region)return
  slot=where
  controls()
}
$('back').onclick=()=>{
  const previous=history.pop()
  if(!previous)return
  island=previous.island
  visit(previous.region,previous.slot)
  notice('已撤销上一步')
}
$('roll').onclick=()=>{
  const seed=1+crypto.getRandomValues(new Uint32Array(1))[0]%2147483647
  const fresh=generateIsland(seed)
  commit(fresh,'center','来到'+fresh.name+' · 撤销可回上一座岛')
}
function recolor(p){
  choose('给'+p.name+'换色','挑一种颜色，看看实景里的变化。',colors.map(c=>[
    tones[c][0],()=>alter({color:c},p.name+' · '+tones[c][0]),{color:c,disabled:c===p.color,style:c===p.color?'selected':''}
  ]))
}
function relocate(p){
  const choices=slots.filter(s=>s!==p.slot).map(s=>{
    const other=island.plots.find(t=>t.slot===s)
    return [address(s)+(other?' ↔ '+other.name:''),()=>{
      const copy=moveVenue(island,p.slot,s,{swap:!!other})
      commit(copy,s,p.name+'已搬到'+address(s))
    }]
  })
  choose('搬走'+p.name,'选一块空地，或和另一处场所互换位置。楼层和配色都会保留。',choices)
}
function addVenue(){
  const free=vacancies().sort((a,b)=>Number(regionOf(b)===region)-Number(regionOf(a)===region))
  const build=where=>choose('在'+address(where)+'建造','同类型的场所可以多建几间。',kinds.map(kind=>{
    const options=venue(kind,island.plots)
    return [options.name,()=>{
      const plot={...options,slot:where,venueId:crypto.randomUUID()}
      commit({...island,plots:[...island.plots,plot]},where,plot.name+'建好了')
    },{color:options.color}]
  }))
  if(free.length===1)return build(free[0])
  choose('选一块空地','每个片区有三处位置，已有的建筑会保留。',free.map(s=>[address(s),()=>build(s)]))
}
function theme(){
  choose('给全岛换风景','沿用原来的地形种子，三个片区一起换景。',biomes.map(b=>[
    scenery[b],()=>commit({...island,biome:b},slot,scenery[b]),{disabled:b===island.biome,style:b===island.biome?'selected':''}
  ]))
}
function remove(p){
  choose('收起'+p.name,'这块地会空出来。可以通过右上角的箭头撤销。',[
    ['留在这里',()=>{}],['收起场所',()=>commit({...island,plots:island.plots.filter(t=>t.slot!==slot)},slot,'已收起'+p.name),{style:'danger'}]
  ])
}
function height(p){
  const n=p.levels||1
  if(n===1)return alter({levels:2},p.name+'已加到二层')
  if(n===3)return alter({levels:2},p.name+'已降到二层')
  choose('改建'+p.name,'现在是二层。调整楼层会保留颜色和原来的位置。',[
    ['加到三层',()=>alter({levels:3},p.name+'已加到三层')],['降为一层',()=>alter({levels:1},p.name+'已降为一层')]
  ])
}
function controls(){
  const p=selected(),n=p?.levels||1,canGrow=p&&stackable.includes(p.kind)
  $('back').disabled=!history.length
  $('island').textContent=island.name+' · '+island.plots.length+' 处'
  $('address').textContent=p?address(slot)+(canGrow?' · '+levelNames[n]:''):regionNames[region]
  $('name').textContent=p?.name||'这里还空着'
  $('name').title=$('name').textContent
  for(const b of pins.children)b.setAttribute('aria-pressed',String(b.dataset.slot===slot))
  const options=[]
  if(p){
    if(canGrow)options.push(button(n===1?'加一层':n===3?'减一层':'改楼层',()=>height(p),{style:'main'}))
    options.push(button('换配色',()=>recolor(p),{color:p.color,style:canGrow?'':'main'}),button('搬家',()=>relocate(p)))
  }
  const full=!vacancies().length
  options.push(button(full?'已建满':'添一处',addVenue,{disabled:full,style:p?'':'main',hint:full?'已建满九处，可搬家或先收起一处':''}),button('换风景',theme))
  if(p)options.push(button('收起',()=>remove(p)))
  $('actions').replaceChildren(...options)
}
function position(){
  const positions=new Map()
  if(planView){
    const r=flat.firstElementChild.getBoundingClientRect()
    for(const {slot,point:[x,y],levels} of mapGeometry(island,region).homes)
      positions.set(slot,{x:r.x+x*r.width/192,y:r.y+(y-16-5*(levels-1))*r.height/120})
  }else{
    for(const v of viewer.positions())positions.set(slotFor(region,v.slot),v)
  }
  const headBottom=Math.max($('regions').getBoundingClientRect().bottom,document.querySelector('header').getBoundingClientRect().bottom)
  const seen=[]
  for(const b of pins.children){
    const point=positions.get(b.dataset.slot),w=b.offsetWidth,h=b.offsetHeight
    const x=Math.max(6+w/2,Math.min(innerWidth-w/2-6,point.x))
    let y=Math.max(headBottom+h+7,point.y-4)
    while(seen.some(box=>Math.abs(box.x-x)<(w+box.w)/2+6&&Math.abs(box.y-y)<h+8))y+=h+10
    seen.push({x,y,w})
    b.style.left=x+'px'
    b.style.top=y+'px'
  }
}
function render(){
  document.body.classList.toggle('night',island.biome==='night')
  $('regions').replaceChildren(...regions.map(r=>{
    const b=button(regionNames[r],()=>visit(r))
    const c=document.createElement('small')
    c.textContent=count(r)+'/3'
    b.append(c)
    b.setAttribute('aria-pressed',String(region===r))
    return b
  }))
  canvas.hidden=planView
  flat.hidden=!planView
  $('tip').textContent=planView?'平面图 · 点招牌改建':'点地面散步，点招牌改建'
  if(planView){
    const chart=drawMap(island,region)
    flat.style.backgroundColor=chart.firstElementChild.getAttribute('fill')
    flat.replaceChildren(chart)
  }else{
    viewer.resize()
    viewer.show(projectRegion(island,region))
  }
  pins.replaceChildren(...island.plots.filter(p=>regionOf(p.slot)===region).map(p=>{
    const b=button(p.name,()=>select(p.slot),{style:'pin',hint:p.name+' · '+address(p.slot)})
    b.dataset.slot=p.slot
    return b
  }))
  controls()
  position()
}
function save(){
  const url=URL.createObjectURL(new Blob([JSON.stringify(pack(island),null,2)],{type:'application/json'}))
  const a=document.createElement('a')
  a.href=url
  a.download='Qworld-'+island.name+'.json'
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(()=>URL.revokeObjectURL(url),15000)
}
$('open').onchange=async e=>{
  const [file]=e.target.files
  e.target.value=''
  if(!file)return
  try{
    if(file.size>65536)throw Error('图纸太大')
    const next=unpack(JSON.parse(await file.text()))
    commit(next,'center','已打开'+next.name)
  }catch{
    notice('无法打开，请使用本工坊导出的单岛 JSON 图纸')
  }
}
$('files').onclick=()=>choose('懿世界 · 离线试建','这里可以练习造岛，离开前请保存图纸。要找伙伴和以前的工作，请在原电脑的「文稿 → 懿世界」里双击「懿世界.app」。Qworld 是同一个世界的英文名。',[
  ['保存图纸',save],['打开图纸',()=>$('open').click()],
  [planView?'看三维实景':'看平面图',()=>{planView=!planView;render()},{disabled:!viewer,hint:viewer?'':'当前设备使用平面图'}],
  ['重绘海岸',()=>{
    const seed=1+((island.seed+12814717)%2147483647)
    commit({...island,seed},slot,'已生成新的海岸，保留了原有场所')
  }],
  ['恢复样岛',()=>commit(example(),'center','已恢复最初的晴屿')]
])

canvas.onclick=e=>viewer?.pick(e.offsetX,e.offsetY)
const names=['ArrowUp','ArrowDown','ArrowLeft','ArrowRight']
window.addEventListener('keydown',e=>{
  if(menu.open||planView||e.metaKey||e.altKey||e.ctrlKey||!names.includes(e.key))return
  e.preventDefault()
  arrowKeys.add(e.key)
})
window.addEventListener('keyup',e=>arrowKeys.delete(e.key))
window.addEventListener('blur',()=>arrowKeys.clear())
window.addEventListener('resize',()=>{
  if(!planView){viewer.resize();viewer.tick(0)}
  position()
})
function fallback(){
  planView=true
  viewer?.dispose()
  viewer=null
  render()
  notice('三维暂不可用，已切换到平面图')
}
let last=0
function step(now){
  const dt=Math.min(.07,(now-last)/1000)
  last=now
  if(viewer&&!planView&&!menu.open&&!document.hidden){
    const [up,down,left,right]=names.map(n=>Number(arrowKeys.has(n)))
    if(up||down||left||right)viewer.steer(up-down,right-left,dt)
    viewer.tick(dt)
  }
  if(viewer)requestAnimationFrame(step)
}
canvas.addEventListener('webglcontextlost',fallback,{once:true})
if(canvas.getContext('webgl2',{antialias:true,alpha:false})){
  try{
    viewer=createViewer(canvas,id=>select(slotFor(region,id)),{motion:!matchMedia('(prefers-reduced-motion:reduce)').matches})
    render()
    requestAnimationFrame(step)
  }catch(err){
    console.error(err)
    fallback()
  }
}else fallback()
