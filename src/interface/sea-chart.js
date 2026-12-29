import {el,wrap,btn,icon,say} from './dom.js'
import {coastlines,landscape} from '../shared/place-names.js'
import {occupiedRegions,regionOf,regionNames} from '../../Qworld/regions.js'
import {drawMap} from '../../Qworld/map.js'
import {landmark,waters} from './sea-chart-art.js'
import {markedVenues} from '../shared/desks.js'

// Fixed routes have an internal key. A custom island may share any of their
// display names, so its route is always its saved id, never the label.
const neighbours=['reading','makers','memories']
const fleet=['wind',...neighbours]
const highlights=['广场与伙伴','灯塔与读书会','风车与展馆','相册与星空']
const saved=c=>c.state().atlas?.islands||[]
export function landing(island,requested){
 const choices=occupiedRegions(island)
 return choices.includes(requested)?requested:island.plots.some(p=>regionOf(p.slot)==='main')?'main':choices[1]||'main'
}

export function course(c,from={}){
 // The flat reader has no 3D trip. Only the open room or chart page can
 // identify its current island. A preview is never a new port.
 const flat=c.flat()||!c.world()
 const id=flat?from.id:c.coast.shore
 const room=flat?from.room:c.room()
 const region=flat?from.region:c.coast.region
 const ports=fleet.map((key,i)=>({key,name:c.titles[key]||coastlines[i],detail:highlights[i]}))
 for(const island of saved(c)){
  const areas=occupiedRegions(island)
  ports.push({key:island.id,name:island.name,island,areas,region:landing(island,id===island.id?region:null)})
 }
 const home=ports[0]
 const current=!flat&&c.coast.previewing?null:ports.find(p=>p.island&&p.key===id)||
  ports.find(p=>!p.island&&p.key===room)||home
 return {ports,current}
}

// Resolve the destination again at click time. Another window may have
// removed the island or its last building in one region since the map opened.
export function depart(c,key,region){
 if(key==='wind'){
  if(c.flat()||!c.world())c.first('map')
  else{
   c.dismiss()
   if(c.room())c.world().leave()
  }
 }else if(neighbours.includes(key))c.roomOpen(key)
 else{
  const island=saved(c).find(i=>i.id===key)
  if(!island||!occupiedRegions(island).includes(region))return false
  c.coast.sail(key,region)
 }
 return true
}

function navigateKeys(e){
 if(e.altKey||e.ctrlKey||e.metaKey||e.shiftKey)return
 const target=e.target.closest('button')
 if(!target)return
 const step={ArrowLeft:-1,ArrowRight:1,ArrowUp:-2,ArrowDown:2}[e.key]
 if(!step&&!['Home','End'].includes(e.key))return
 const list=[...e.currentTarget.querySelectorAll('.seaStop')]
 const region=target.closest('.seaQuays')
 const stop=target.closest('.seaPort').querySelector('.seaStop')
 let next
 if(e.key==='Home'||e.key==='End')next=list.at(e.key==='Home'?0:-1)
 else if(region&&Math.abs(step)===1)next=region.children[[...region.children].indexOf(target)+step]
 else next=list[list.indexOf(stop)+step]
 if(next){e.preventDefault();next.focus();next.scrollIntoView({block:'nearest'})}
}

export function seaChart(c,from){
 const {ports,current}=course(c,from)
 const bookmarks=markedVenues(c.state())
 const chart=wrap('seaChart')
 chart.setAttribute('role','navigation')
 chart.setAttribute('aria-label','群岛航线')
 chart.onkeydown=navigateKeys
 const go=(port,area=port.region)=>{
  if(!depart(c,port.key,area)){
   say('这条航线有变化，请在新海图上选一处落脚。',true)
   c.repaint()
  }
 }
 const here=current?.island?'自建 · '+current.name+' · '+regionNames[current.region]:current?.name||'造岛预览'
 const locate=btn('',()=>{
  const point=chart.querySelector('.seaStop[aria-current]')
  point?.focus({preventScroll:true})
  point?.closest('.seaPort').scrollIntoView({block:'center'})
 },'seaLocate','compass')
 locate.setAttribute('aria-label','在海图上定位'+here)
 locate.title='定位到当前岛屿'
 locate.append(wrap('grow',el('small','现在停靠'),el('b',here)))
 const bearing=wrap('seaBearing',current?locate:el('b',here,'grow'),
  current!==ports[0]&&btn('回风铃岛',()=>go(ports[0]),'seaReturn','boat'))
 const portView=p=>{
  const own=!!p.island,here=p===current
  const name=own&&coastlines.includes(p.name)?'自建 · '+p.name:p.name
  const stop=btn('',()=>go(p),'seaStop')
  stop.dataset.port=own?'custom':p.key
  stop.setAttribute('aria-label',own?'去自建岛「'+p.name+'」':'去'+p.name)
  stop.setAttribute('aria-describedby','sea-detail-'+ports.indexOf(p))
  if(here)stop.setAttribute('aria-current','location')
  const island=own?drawMap(p.island,p.region):landmark(p.key)
  const art=wrap('seaIsland',island)
  if(here)art.append(el('span',icon('boat'),'seaMarker'))
  const pages=own&&new Set(p.island.plots.filter(plot=>bookmarks.has(plot.venueId)).map(plot=>regionOf(plot.slot)))
  if(pages?.size)art.append(el('span',icon('book'),'seaSaved'))
  const detail=el('small',pages?.size?'留有项目书签':own?landscape[p.island.biome]+' · '+p.island.plots.length+' 处场所':p.detail)
  detail.id=stop.getAttribute('aria-describedby')
  stop.append(art,el('b',name),detail)
  const port=wrap('seaPort',stop)
  if(own&&p.areas.length>1){
   const quays=wrap('seaQuays')
   for(const key of p.areas){
    const item=btn(regionNames[key],()=>go(p,key),'seaQuay')
    item.dataset.region=key
    if(pages.has(key)){
     item.dataset.bookmarked=''
     item.title='这里留有项目书签'
     item.setAttribute('aria-description',item.title)
    }
    item.setAttribute('aria-label','去自建岛「'+p.name+'」的'+regionNames[key])
    if(here&&key===p.region)item.setAttribute('aria-current','location')
    quays.append(item)
   }
   port.append(quays)
  }
  return port
 }
 const coast=wrap('seaPorts seaNeighbours',waters(),...ports.slice(0,4).map(portView))
 chart.append(coast)
 const custom=ports.slice(4)
 if(custom.length){
  const banner=wrap('seaBanner',el('span','自建岛屿 · '+custom.length))
  chart.append(banner,wrap('seaPorts seaCustom',...custom.map(portView)))
 }
 const log=btn('我的群岛',()=>c.open('atlas',from),'seaAtlas','compass')
 c.render('群岛航海图',bearing,chart,wrap('seaFooter',el('small',current?'点岛靠岸，点罗盘定位。':'点岛靠岸。'),log))
}
