// Small, inert ink drawings for the four permanent islands. Saved shores use
// Qworld's real projection instead. No downloaded images or embedded HTML.
const ns='http://www.w3.org/2000/svg'
const paper='#fff8dd',pine='#17634f',timber='#945336',ice='#bceae4',sun='#ffbd47',red='#d95337'
function ink(viewBox){
 const svg=document.createElementNS(ns,'svg')
 svg.setAttribute('viewBox',viewBox)
 svg.setAttribute('aria-hidden','true')
 svg.setAttribute('stroke-linecap','round')
 svg.setAttribute('stroke-linejoin','round')
 function add(tag,fill,attrs){
  const part=document.createElementNS(ns,tag)
  for(const [key,value] of Object.entries({fill,...attrs}))part.setAttribute(key,value)
  svg.append(part)
  return part
 }
 const path=(fill,d,attrs)=>add('path',fill,{d,...attrs})
 const line=(stroke,d,width=1.8)=>path('none',d,{stroke,'stroke-width':width})
 const oval=(fill,cx,cy,rx,ry=rx)=>add('ellipse',fill,{cx,cy,rx,ry})
 const box=(fill,x,y,width,height,rx=1)=>add('rect',fill,{x,y,width,height,rx})
 return {svg,path,line,oval,box}
}
export function waters(){
 const {svg,path,line,oval}=ink('0 0 320 280')
 svg.classList.add('seaRoutes')
 svg.setAttribute('preserveAspectRatio','none')
 // Two crossing trails and a few distant gulls.
 const d='M74 63C120 49 170 91 239 76S294 153 242 203Q162 237 72 194M73 64Q25 99 35 147Q39 181 74 198'
 path('none',d,{stroke:'#297988','stroke-width':1.7,'stroke-dasharray':'3 6',opacity:.68})
 line('#266977','M161 23q5-3 9 2q3-6 9-5M146 32q4-3 8 1q2-5 7-5',1.8)
 for(const [x,y] of [[20,63],[137,83],[298,92],[120,163],[51,250],[240,144],[20,134],[296,224],[120,245],[271,33]]){
  line('#f5fff0','M'+x+' '+y+'q4 3 8 0q4 3 8 0',1.8)
 }
 for(const [x,y] of [[160,120],[279,188],[59,16],[36,165]]){
  oval('#2d9199',x,y,5,2)
  oval('#739a8a',x,y-1,3.4,2.45)
  oval('#d8edc8',x-1,y-2,1.85,.9)
 }
 // Wind rose with a brass pivot.
 oval('#ffffff79',160,142,15)
 oval('none',160,142,15).setAttribute('stroke','#418b8a')
 path('#1a7168','M160 121l4 17 12 4-12 4-4 17-4-17-12-4 12-4Z')
 path('#df5741','M160 121l4 17-4 4-4-4Z')
 path(paper,'M160 163l-4-17 4-4 4 4Z')
 oval(sun,160,142,2.5)
 return svg
}

export function landmark(key){
 const {svg,path,line,oval,box}=ink('0 0 156 100')
 const reading=key==='reading',trade=key==='makers',dusk=key==='memories'
 const roof=trade?'#bf6336':dusk?'#6552a6':'#13886c'
 // Foam, sand, lawn, small coves and a wooden landing.
 const rim='M11 66C8 53 24 52 25 45S42 39 50 34C60 26 76 33 87 32C99 28 123 36 123 43C130 47 145 52 143 63C144 75 127 74 114 81C104 86 79 80 67 85C48 89 39 78 26 78C15 78 9 72 11 66Z'
 path('#2b9f9e',rim,{transform:'translate(0,4)',opacity:.64})
 path('#fdd693',rim,{stroke:'#f8fff0','stroke-width':2.4})
 path(dusk?'#82c8a8':trade?'#aeca66':'#91cf69',rim,{transform:'translate(7 2) scale(.91 .92)'})
 line('#ffe4a2','M40 58Q52 71 77 68T116 57M78 76V52',5)
 for(let y=75;y<93;y+=4)box(timber,70,y,16,3.9)
 for(let y=75;y<93;y+=4)box('#df9452',70,y,16,2.8)
 for(const [x,y,r] of [[39,50,8],[27,65,6],[53,73,4],[124,59,9],[107,72,5],[109,45,6]]){
  const leaf=dusk?'#2a806b':trade&&x<46?'#dc6a3a':'#2c9561'
  oval('#35563243',x+2,y,r+1,3)
  box(timber,x-1.7,y-r,3.4,r)
  oval(pine,x,y-r-1,r)
  oval(leaf,x,y-r-3,r)
  oval('#ffffba78',x-2.2,y-r-5,r*.49,r*.38)
 }
 function cottage(x,y,w,color){
  oval('#99644159',x,y,w*.72,3)
  box('#ffedbb',x-w/2,y-w*.6,w,w*.6)
  path(color,'M'+(x-w*.7)+' '+(y-w*.55)+'l'+w*.7+' '+(-w*.58)+'l'+w*.7+' '+w*.58+'Z')
  box(timber,x-w*.15,y-w*.39,w*.3,w*.39)
 }
 cottage(48,61,16,reading?'#2182a2':roof)
 cottage(108,60,18,trade?red:roof)
 oval('#36623940',78,62,21,5)
 if(reading){
  path(paper,'M65 62L70 24H86L91 62Z')
  path(red,'M67 48H89L88 40H68ZM69 32H87L86 25H70Z')
  box('#25596b',66,21,24,5)
  box('#225369',69,10,18,13)
  box('#ffe585',72,13,12,8)
  path(red,'M66 12L78 3L90 12Z')
  line('#fff8c5','M94 16l8-3M94 20l6 2M62 16l-8-3M62 20l-6 2',2.5)
 }else if(trade){
  path(paper,'M61 63L68 26H88L95 63Z')
  path(roof,'M61 28L77 13L95 28Z')
  box('#b36a3b',61,51,34,4)
  for(const angle of [24,114,204,294]){
   const transform='rotate('+angle+' 78 31)'
   path('#fff7db','M78 30V6H87L82 23Z',{transform,stroke:'#b8703c','stroke-width':1.35})
  }
  oval(timber,78,31,5);oval(sun,78,31,3)
 }else if(dusk){
  box('#f9e7be',60,36,36,27,3)
  path(roof,'M57 36A21 21 0 0 1 99 36Z')
  path('#a296d6','M68 32Q70 18 78 17Q73 23 73 32Z')
  line('#342e62','M59 38H97M61 58H95',3)
  line('#383362','M83 26L102 12',8)
  line('#f7ba5c','M99 8L106 17',4)
  path('#fffac7','M58 5Q50 19 67 17A10 10 0 1 1 58 5ZM39 13l2 5 5 2-5 2-2 5-2-5-5-2 5-2Z')
 }else{
  box('#ffe6ab',59,36,38,27,3)
  path(roof,'M53 39L63 22H93L103 39Z')
  line('#ffeff0','M53 39H103',2.4)
  box(paper,70,15,16,19)
  path(red,'M66 16L78 5L90 16Z')
  line(timber,'M78 18V22',1.8)
  path(sun,'M72 28L74 21Q78 16 82 21L84 28Z')
  oval('#bb5d27',78,29,2)
  line('#efa749','M42 25q-5 5 0 10M47 23q-8 7 0 14M109 26q5 5 0 10',2.4)
 }
 box('#6a4234',74,53,8,10,1.5)
 for(const x of [65,86])box('#337c82',x,dusk?43:42,5,7)
 return svg
}
