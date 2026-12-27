import * as T from 'three'
import {pi,tau,group,wood,cocoa,walnut,ash,honey,gold,cream,chalk,teal,red,navy} from '../rooms/kit.js'
import {books,greenery,planter,cup} from '../rooms/furniture.js'
import {print,rug,motes} from '../rooms/architecture.js'

const {sin,cos,abs,pow,sign}=Math
const curve=x=>sign(x)*pow(abs(x),.655)

// A cutaway of the harbour pavilion, with a superelliptic floating foundation.
function floor(k){
  const {scene,shade,box,theme}=k
  shade(scene,0,-.93,.16,17.1,13.1,.39,k.night?0x0e1728:0x593925)
  shade(scene,0,-.88,.12,15.6,11.9,.43)
  const loop=[]
  for(let j=0;j<128;j++){
    const a=j*tau/128
    loop.push(new T.Vector2(6.16*curve(sin(a)),4.72*curve(cos(a))))
  }
  const shape=new T.Shape(loop)
  for(const [at,r,d,c] of [[-.432,.103,.228,cocoa],[-.375,.124,.064,honey],[-.191,.112,.241,walnut],[-.076,.129,.074,wood],[-.013,.046,.09,ash]]){
    const g=new T.ExtrudeGeometry(shape,{depth:d,steps:1,bevelEnabled:true,bevelSize:r,bevelThickness:.028,bevelSegments:3})
    const m=k.mesh(scene,c,g,0,at-d-.028,0)
    m.rotation.x=-pi/2
  }
  for(let i=-11;i<=11;i++){
    const z=i*.403
    const span=6.144*pow(1-pow((abs(z)+.201)/4.72,2/.655),.655/2)
    let x=-span
    while(x<span-.001){
      const w=Math.min(span-x,(x===-span?1.1:3.65)+k.rand()*1.265)
      box(scene,[0xe0a56d,0xe7b170,0xe3ab6e,0xedb97a][k.rand()*4|0],x+w/2,-.026,z,w-.007,.049,.395,.009)
      x+=w
    }
  }
  rug(k,0,.216,5.2,.746)
  for(let i=0;i<36;i++){
    const a=i*tau/36
    k.oval(scene,i%3?theme.mid:cream,4.464*sin(a),.048,3.291*cos(a)+.216,.046,.017,.036,8)
  }
  // Narrow landing at the viewer's side.
  for(let i=0;i<2;i++){
    box(scene,i?walnut:wood,0,-.185-.164*i,4.682+.185*i,2.813+.384*i,.198,.762,.094)
    box(scene,honey,0,-.093-.166*i,4.682+.185*i,2.812+.38*i,.065,.733,.029)
  }
}

function horizon(k,p){
  const {box,night,theme}=k
  const w=6.84,h=2.766,y=3.117
  box(p,wood,0,y,0,w+.47,h+.438,.174,.087,2)
  box(p,ash,0,y,.071,w+.301,h+.282,.157,.078)
  box(p,theme.deep,0,y,.142,w+.128,h+.128,.095,.033)
  const map=print(k,1440,570,'sea',night)
  const pane=k.plane(p,map,0,y,.203,w,h,false,true)
  pane.material.transparent=false;pane.material.depthWrite=true
  for(const side of [-1,1]){
    box(p,cream,side*2.186,y,.232,.076,h,.092)
    box(p,cream,side*2.518,y,.231,.036,h,.078)
  }
  box(p,cream,0,y+.91,.236,w,.065,.087)
  box(p,walnut,0,1.628,.209,7.403,.168,.474,.06)
  box(p,honey,0,1.73,.263,7.42,.081,.554,.036)
  for(const side of [-1,1]){
    for(let i=0;i<4;i++){
      const x=side*(3.64-.125*i),g=group(p,x,3.096,.324+.045*(i%2))
      g.rotation.z=-side*.024*i
      box(g,i%2?theme.mid:theme.base,0,0,0,.261,3,.152,.073)
    }
    box(p,gold,side*3.441,2.597,.476,.638,.105,.104,.045)
  }
  // Suspended wind-bell insignia, not a statement about the meeting.
  const arc=group(p,0,4.624,.207)
  for(const [z,r,c] of [[0,.522,wood],[.079,.457,honey],[.146,.392,theme.deep]]){
    k.tube(arc,c,0,0,z,r,.151,r,40).rotation.x=pi/2
  }
  k.tube(arc,cream,0,.012,.243,.102,.303,.224,12)
  k.oval(arc,gold,0,-.176,.249,.069)
  k.oval(arc,gold,0,.191,.243,.046)
}

function pendant(k,p,x){
  const y=3.577
  const g=group(p,x,y,.469)
  k.rod(g,cocoa,[0,.186,0],[0,1.072,0],.021)
  k.tube(g,wood,0,.237,0,.119,.238,.271,18)
  k.tube(g,gold,0,.088,0,.26,.087,.233)
  k.oval(g,k.mat(k.night?0xffda7e:0xfff1bd,false),0,-.052,0,.249,.264,.249,20)
  k.ring(g,honey,0,-.061,0,.271,.024,true)
  k.lamp(g,0,-.221,.17,k.night?2.18:.82,3.371,1.322,0xffd277)
}
function sideWing(k,side){
  const g=group(k.scene,side*4.773,0,-3.121,-side*.693)
  const {box,theme}=k
  box(g,theme.wall,0,2.242,0,3.098,4.487,.246,.095)
  box(g,theme.base,0,.698,.114,3.086,1.4,.13)
  for(let i=-4;i<=4;i++)box(g,theme.deep,i*.321,.722,.19,.043,1.321,.046)
  for(const x of [-1.482,1.482]){
    box(g,wood,x,2.209,.088,.244,4.53,.352,.072)
    box(g,ash,x,2.216,.257,.079,4.339,.039,.014)
  }
  box(g,wood,0,4.478,.112,3.192,.214,.474,.073)
  box(g,honey,0,4.289,.143,3.134,.09,.297)
  box(g,walnut,0,1.336,.163,3.038,.172,.314)
  box(g,honey,0,1.434,.227,3.066,.084,.411)
  if(side===-1){
    // A small chart of the island's routes, engraved in the wall.
    const panel=group(g,0,2.917,.163)
    box(panel,wood,0,0,0,2.167,1.764,.159,.077)
    box(panel,cream,0,0,.082,2.023,1.615,.103,.048)
    box(panel,0x216964,0,0,.131,1.889,1.487,.068,.028)
    for(const r of [.227,.462,.656])k.ring(panel,0x54ac91,0,0,.177,r,.011)
    const dots=[[-.733,-.139],[-.433,.36],[.033,.093],[.52,.486],[.704,-.348],[.105,-.472]]
    dots.forEach(([x,y],i)=>{
      const end=dots[(i+1)%dots.length]
      k.rod(panel,ash,[x,y,.196],[...end,.196],.015)
      k.oval(panel,i%2?gold:cream,x,y,.201,.062)
    })
    k.oval(panel,red,.033,.093,.209,.119)
  }else{
    for(const [j,y] of [2.077,3.136].entries()){
      box(g,wood,0,y,.298,2.213,.144,.686,.053)
      box(g,ash,0,y+.082,.306,2.244,.045,.692,.018)
      books(k,g,j?.443:-.485,y+.115,.286,.814,j?3:4)
    }
    planter(k,g,-.534,3.259,.349,.921)
    greenery(k,g,.526,2.181,.387,.517,red)
  }
  pendant(k,g,side*1.065)
}

function sideboard(k,side){
  const g=group(k.scene,side*5.069,0,-1.364,-side*.616)
  k.shade(g,0,.019,0,2.665,1.627,.414)
  k.box(g,wood,0,.481,0,1.714,.973,.938,.085)
  k.box(g,honey,0,1.017,0,1.833,.129,1.031,.056)
  for(const d of [-1,1]){
    k.box(g,k.theme.base,d*.383,.524,.48,.734,.772,.066)
    k.box(g,ash,d*.168,.541,.528,.144,.057,.072)
  }
  greenery(k,g,.416*side,1.079,0,.904,side===1?0xcd723a:chalk,side===1)
  if(side===-1)books(k,g,.393,1.078,.038,.762,3)
  else cup(k,g,-.391,1.083,.048,.752)
}

export function hall(k){
  floor(k)
  const back=group(k.scene,0,0,-4.096)
  k.box(back,k.theme.wall,0,2.322,0,7.356,4.646,.266,.116)
  k.box(back,k.theme.base,0,.747,.124,7.369,1.493,.165)
  k.box(back,wood,0,4.638,.057,7.442,.228,.481,.072)
  k.box(back,honey,0,4.471,.145,7.382,.113,.285)
  horizon(k,group(back,0,0,.154))
  for(const d of [-1,1]){
    sideWing(k,d);sideboard(k,d)
    greenery(k,k.scene,d*5.298,0,1.951,1.086,d===1?cream:0xe27145,true)
    const shelf=group(k.scene,d*3.586,.016,3.354,-d*.56)
    k.shade(shelf,0,.033,0,2.163,1.074,.425)
    k.box(shelf,walnut,0,.345,0,1.954,.662,.687,.091)
    k.box(shelf,k.theme.mid,0,.661,0,1.991,.248,.751,.108)
    k.box(shelf,cream,0,.415,.348,1.623,.047,.039,.019)
    if(d===1)books(k,shelf,.339,.789,.012,.638,2)
    else cup(k,shelf,-.478,.783,0,.582)
  }
  motes(k)
}
