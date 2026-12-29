import {survey,shorePoint,stream} from './terrain.js'
import {projectRegion,slotFor} from './regions.js'

const palette={blue:'#427ab7',mint:'#258767',coral:'#dd5c40',honey:'#e79d21',violet:'#8465be',rose:'#d76592'}
const shores={
  coast:['#8ad7d7','#ffda92','#a5cf74','#419166'],
  forest:['#8dd5d1','#f2cb89','#84bd56','#217855'],
  blossom:['#a7dce8','#ffceb2','#b0d88c','#f3939b'],
  autumn:['#a0dcd9','#f4cb8f','#e9bb54','#d16039'],
  snow:['#9fcde8','#cfebf7','#f7faf5','#6491aa'],
  night:['#344589','#9096ce','#647cb0','#373d78']
}
const round=n=>Math.round(10*n)/10
const screen=({x,z})=>[round(96+7.55*x),round(57+5.38*z)]
const outline=(plan,offset)=>Array.from({length:88},(_,i)=>screen(shorePoint(plan,Math.PI*2*i/88,offset)).join(',')).join(' ')
const tinyPath=arr=>arr.map(p=>screen(p).join(',')).join(' ')

// The map has the same shore, pier, roads and doorway coordinates as the
// walkable region. All annotations are inert, never HTML from the model.
export function mapGeometry(island,region='main'){
  const plan=survey(projectRegion(island,region))
  const coast=[.14,.052,-.081].map(d=>outline(plan,d))
  const paths=plan.paths.map(path=>tinyPath(path.points))
  const homes=plan.layout.map(({plot,x,z})=>({
    slot:slotFor(region,plot.slot),kind:plot.kind,color:plot.color,levels:plot.levels||1,point:screen({x,z})
  }))
  const trees=[],r=stream(plan.seed+504)
  for(let i=0;i<21;i++){
    const point=screen(shorePoint(plan,(i+1)*Math.PI/12+.39,-.20-r()*.09))
    if(Math.abs(point[0]-96)<14&&point[1]>54)continue
    if(homes.some(h=>Math.hypot(h.point[0]-point[0],h.point[1]-point[1])<14))continue
    trees.push([...point,round(3.3+r()*3.4)])
  }
  return {coast,paths,homes,trees,colors:[...shores[plan.biome]]}
}

export function drawMap(island,region='main',doc=globalThis.document){
  const {coast,paths,homes,trees,colors:[sea,sand,land,leaf]}=mapGeometry(island,region)
  const ns='http://www.w3.org/2000/svg',svg=doc.createElementNS(ns,'svg')
  svg.setAttribute('viewBox','0 0 192 120')
  svg.setAttribute('aria-hidden','true')
  svg.classList.add('tideChart')
  svg.dataset.region=region
  const draw=(name,fill,attrs,parent=svg)=>{
    const n=doc.createElementNS(ns,name)
    for(const [k,v] of Object.entries({fill,...attrs}))n.setAttribute(k,String(v))
    parent.append(n)
    return n
  }
  draw('rect',sea,{x:0,y:0,width:192,height:120,rx:19})
  for(const [x,y] of [[12,29],[16,95],[140,12],[8,75],[155,105],[164,38],[65,105],[177,86]]){
    draw('path','none',{d:'M'+x+' '+y+'q3 2 6 0t6 0',stroke:'#ffffff94','stroke-width':2,'stroke-linecap':'round'})
  }
  coast.forEach((points,i)=>draw('polygon',['#ffffff61',sand,land][i],{points}))
  for(const points of paths)draw('polyline','none',{points,stroke:sand,'stroke-width':4.2,'stroke-linecap':'round'})
  for(const [cx,cy,r] of trees){
    draw('rect','#855437',{x:cx-1.1,y:cy-2,width:2.2,height:6})
    draw('circle',leaf,{cx,cy:cy-3,r})
    draw('circle','#ffffff49',{cx:cx-1.4,cy:cy-4.5,r:r*.6})
  }
  draw('rect','#8d532e',{x:90,y:86,width:12,height:24})
  for(let y=87;y<108;y+=5)draw('rect','#d79950',{x:88,y,width:16,height:4,rx:1})
  for(const {slot,kind,levels,color,point:[x,y]} of homes){
    const roof=palette[color]||palette.blue
    const g=draw('g','none',{'data-map-slot':slot,'data-levels':levels,transform:'translate('+x+' '+y+')'})
    const part=(name,fill,attrs)=>draw(name,fill,attrs,g)
    const box=(x,y,width,height,fill,rx=.6)=>part('rect',fill,{x,y,width,height,rx})
    part('ellipse','#20382e40',{cx:0,cy:6,rx:15,ry:4})
    if(kind==='garden'){
      for(const offset of [-9,0,9]){
        box(offset-1,0,2,4,'#805433')
        part('circle',roof,{cx:offset,cy:offset?-4:-8,r:7})
        part('circle','#fff8d7',{cx:offset+1,cy:offset?-6:-10,r:1.6})
      }
      continue
    }
    const tower=['lighthouse','observatory','workshop'].includes(kind)
    const h=(tower?19:11)+5*(levels-1),w=tower?6:11
    box(-w,5-h,2*w,h,'#ffefbd',1.3)
    for(let level=1;level<levels;level++){
      const top=5-h+5*(level-1)
      box(-w-1,top+4,2*w+2,1,'#a66b49')
      for(let x=-7;x<=6;x+=6)box(x,top+.5,2.7,3,'#306061')
    }
    if(kind==='lighthouse'){
      box(-7,-12,14,4,roof);box(-7,-5,14,4,roof);box(-4,-16,8,5,'#ffce5f')
    }
    if(kind==='observatory')part('path',roof,{d:'M-10 -13a10 10 0 0 1 20 0Z'})
    else part('path',roof,{d:'M'+(-w-3)+' '+(6-h)+'l'+(w+3)+' -9 '+(w+3)+' 9Z'})
    box(-2.5,-2,5,7,'#7a4532',1)
    if(!tower){
      for(const offset of [-8,5])box(offset,-2,3.5,4,'#db9146')
      if(kind==='library')part('path','#fff7d6',{d:'M-6 '+(3-h)+'q3-1 6 1q3-2 6-1v3q-3-1-6 1q-3-2-6-1Z'})
      if(kind==='cafe')for(let x=-10;x<=10;x+=4)box(x-1,-4.5,2,3,roof)
    }
  }
  return svg
}
