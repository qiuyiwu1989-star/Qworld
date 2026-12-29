import {CylinderGeometry} from 'three'
import {group, wood, cocoa, honey, ash, gold, red, cream, chalk, teal, navy, pi, tau} from '../rooms/kit.js'
import {solid, disc, door, windowBox, roundWindow, stair, planter, moving, shelf, spines} from './venue-kit.js'
import {upperFloors} from './venue-levels.js'

// End gables and a pair of overlapping shingle slopes, visible from the boat.
export function cottage(k,g,p,spec){
  const {rise}=spec,top=upperFloors(k,g,p,spec)
  solid(k,g,cream,0,0,0,[[-1.12,.15],[1.12,.15],[1.12,1.76+rise],[0,2.83+rise],[-1.12,1.76+rise]],1.75)
  k.box(g,wood,0,.271,0,2.32,.257,1.82)
  for(const side of [-1,1]){
    const wall=group(g,side*1.12,0,0,side*pi/2)
    for(const z of [-.84,.84])k.box(g,wood,side*1.07,.96,z,.128,1.55,.117,0)
    windowBox(k,wall,p,0,1,.017,.81,.76)
    windowBox(k,g,p,side*.735,1.091,.878,.477,.546)
    planter(k,g,p,side*.735,.539,.98,.493)
    k.rod(top,honey,[0,2.83,.931],[side*1.17,1.708,.931],.07)
    const roof=group(top)
    roof.position.y=2.92
    roof.rotation.z=-side*.776
    k.box(roof,p.deep,.885*side,0,0,1.954,.19,2.207,.067)
    for(let i=0;i<4;i++){
      const x=side*(1.634-i*.454)
      k.box(roof,i%2?p.main:p.light,x,.119+.029*i,0,.513,.135,2.218,.053)
      if(p.snow&&i>=2)k.box(roof,chalk,x,.194+.029*i,0,.54,.098,2.247,.047)
      for(let j=-2;j<=2;j++){
        const z=(j+(i%2)*.48)*.412
        if(Math.abs(z)>.902||p.snow&&i>=2||p.rand()>.314)continue
        k.box(roof,i%2?p.light:p.main,x,.186+.029*i,z,.372,.026,.334,.012)
      }
    }
    k.box(roof,cream,side*.905,.013,1.104,1.971,.132,.074,.021)
  }
  k.rod(top,p.snow?chalk:p.deep,[0,3.133,-1.147],[0,3.133,1.147],.123)
  k.box(top,wood,-.715,2.599,-.472,.346,1.046,.37,.044)
  k.box(top,red,-.715,3.08,-.472,.449,.163,.454)
  k.box(top,cocoa,-.715,3.164,-.472,.255,.039,.267)
  k.box(top,wood,0,1.7,.886,2.32,.109,.112,0)
  roundWindow(k,top,p,0,2.089,.894,.267)
  door(k,g,p,0,.256,.898,.724,1.293)
  stair(k,g,0,1.243)
  // A little envelope sticking out of the postbox.
  const mail=group(g,1.156,0,1.011,.24)
  k.tube(mail,cocoa,0,.379,0,.046,.758,.069,8)
  k.box(mail,red,0,.785,0,.334,.261,.293,.047)
  k.box(mail,cocoa,0,.819,.146,.215,.064,.03,0)
  k.box(mail,cream,0,.782,.176,.182,.12,.018,0).rotation.z=.126
}

function volume(k,g,c,y,a,w,d){
  const b=group(g,0,y,0,a)
  k.box(b,cream,0,0,0,w-.105,.257,d-.128,.057)
  for(const dy of [-.064,.036])
    k.box(b,ash,0,dy,0,w-.1,.014,d-.121,0)
  for(const dy of [-.157,.157])
    k.box(b,c,0,dy,0,w,.091,d,.042)
  k.box(b,c,-w*.475,0,0,.211,.392,d,.097)
  for(const z of [-d*.34,d*.34])k.box(b,gold,-w*.48,0,z,.23,.401,.052,.022)
  solid(k,b,red,a>0?-.499:.56,-.184,d/2+.024,[[-.137,.204],[.137,.204],[.137,-.304],[0,-.178],[-.137,-.304]],.042)
}

export function library(k,g,p,spec){
  const {rise}=spec,top=upperFloors(k,g,p,spec)
  k.box(g,wood,0,.977+rise/2,0,2.347,1.673+rise,1.887,.112)
  k.box(g,ash,0,1.016+rise/2,0,2.377,1.335+rise,1.899,.093)
  for(const side of [-1,1]){
    k.box(g,cocoa,.81*side,.971,.959,.68,1.367,.102)
    for(let i=0;i<3;i++)shelf(k,g,p,.81*side,.406+i*.413,1,.617,5)
    k.box(g,honey,.81*side,1.651,1.041,.715,.092,.316)
    windowBox(k,group(g,side*1.181,0,0,side*pi/2),p,0,1,.013,1.156,.967)
    k.box(g,cream,side*.418,.991,1.015,.108,1.513,.162)
  }
  stair(k,g,0,1.146)
  door(k,g,p,0,.249,.974,.753,1.283)
  k.box(top,cocoa,0,1.797,0,2.568,.179,2.044,.059)
  const skew=.063+p.rand()*.11
  volume(k,top,p.deep,2.054,skew,2.611,2.016)
  volume(k,top,p.main,2.467,-skew*.78,2.467,1.884)
  // An open book bent around a gilt hinge.
  const book=group(top,0,2.678,0,-skew*.78)
  for(const d of [-1,1]){
    const page=group(book)
    page.rotation.z=d*.287
    k.box(page,p.light,d*.522,.046,0,1.047,.116,1.58,.038)
    k.box(page,p.snow?chalk:cream,d*.506,.148,0,.989,.141,1.475,.038)
    for(let i=0;i<5;i++)
      k.box(page,i===0?red:honey,d*(i===4?.392:.517),.222,(i-2)*.209,i===4?.444:.705,.019,i===0?.095:.039,0)
  }
  k.rod(book,gold,[0,.116,-.782],[0,.116,.782],.084)
}

export function cafe(k,g,p,spec){
  k.tube(g,cocoa,0,.21,0,1.133,.138,1.059,20)
  k.tube(g,cream,0,.961,0,1.13,1.476,1.032,20)
  for(const d of [-1,1]){
    const wall=group(g,0,0,0,d*.821)
    windowBox(k,wall,p,0,.919,1.045,.584,.657)
    planter(k,wall,p,0,.24,1.144,.526)
  }
  door(k,g,p,0,.257,1.071,.731,1.185)
  stair(k,g,0,1.332)
  const top=upperFloors(k,g,p,spec)
  for(let i=0;i<20;i++){
    const strip=group(top,0,0,0,i*tau/20)
    const c=i%2===0?p.main:chalk
    // Adjacent conical panels share edges rather than overlapping slats.
    const fabric=new CylinderGeometry(1.047,1.461,.337,1,1,true,-pi/20,tau/20)
    k.mesh(strip,c,fabric,0,1.629,0)
    k.oval(strip,c,0,1.449,1.396,.222,.172,.084,10)
  }
  k.tube(top,p.deep,0,1.456,0,1.427,.053,1.403,20).rotation.y=pi/20
  k.tube(top,p.deep,0,1.769,0,1.189,.147,1.131,20)
  // Cup and saucer double as the roof. The latte design reads from above.
  k.tube(top,chalk,0,1.897,0,1.342,.153,1.108,24)
  k.tube(top,p.main,0,2.275,0,1.067,.751,.671,24)
  k.ring(top,p.light,0,2.649,0,1.038,.087,true,24)
  k.ring(top,p.main,1.294,2.291,0,.344,.109,false,20).scale.set(1.091,.921,1)
  k.tube(top,cocoa,0,2.644,0,.973,.046,.973,24)
  k.ring(top,ash,0,2.671,0,.82,.034,true,24)
  const heart=solid(k,top,cream,0,2.671,0,[[-.562,.217],[-.41,.384],[-.227,.416],[0,.242],[.227,.416],[.41,.384],[.562,.217],[.533,0],[0,-.541],[-.533,0]],.027)
  heart.rotation.x=-pi/2
  const steam=group(top,-.326,2.701,-.265)
  for(const x of [-.138,.172])k.bend(steam,chalk,.033,[x,0,0],[x-.069,.171,0],[x+.068,.371+x*.52,0],[x,.584+x*.521,0])
  const phase=p.rand()*tau
  moving(k,steam,t=>{
    steam.scale.y=.842+.137*Math.sin(t*2+phase)
    steam.rotation.z=.158*Math.cos(t*1.597+phase)
  })
}

export function studio(k,g,p,spec){
  const {rise}=spec,top=upperFloors(k,g,p,spec)
  solid(k,g,cream,0,0,0,[[-1.112,.152],[1.112,.152],[1.112,2.37+rise],[-1.112,1.603+rise]],1.787)
  k.box(g,honey,0,.326,0,2.265,.311,1.84)
  const incline=group(top,0,2.087,0)
  incline.rotation.z=.331
  k.box(incline,p.deep,0,0,0,2.77,.208,2.098,.059)
  for(let i=-3;i<=3;i++)
    k.box(incline,i%2?p.light:p.main,i*.379,.134,0,.374,.129,2.092,.036)
  // Three cyan skylights. A sliver of snow remains on the high edge.
  k.box(incline,p.snow?chalk:cream,0,.219,-.102,1.409,.119,1.372,.05)
  for(const x of [-.434,0,.434])
    k.box(incline,p.glass,x,.291,-.102,.369,.071,1.243,.014)
  k.box(incline,honey,0,.281,-.102,1.453,.108,.074)
  for(const side of [-1,1])
    windowBox(k,group(g,side*1.109,0,0,side*pi/2),p,0,1.03,.018,.983,.823)
  windowBox(k,g,p,.421,1.152,.914,1.127,1.19)
  door(k,g,p,-.642,.269,.916,.672,1.174)
  stair(k,g,-.64,1.161)
  const sign=group(top,.473,1.949,1.104)
  k.oval(sign,honey,0,0,0,.446,.309,.087,13).rotation.z=.365
  for(let i=0;i<5;i++){
    const a=i*.67-.896
    disc(k,sign,spines[i],Math.sin(a)*.318,Math.cos(a)*.186,.072,.068,.037,10)
  }
  disc(k,sign,cocoa,.013,-.076,.092,.058,.018,10)
  // A standing easel with a painted island at sunset.
  const e=group(g,.573,0,1.214,-.177)
  for(const s of [-1,1]){
    k.rod(e,cocoa,[s*.403,.027,0],[s*.037,1.43,-.068],.042,.058,7)
    k.tube(e,cocoa,s*.403,.041,0,.052,.082,.08,9)
  }
  k.box(e,wood,0,.744,.034,.814,.758,.092,.033)
  k.box(e,0xffbd8c,0,.744,.091,.727,.672,.039,0)
  disc(k,e,cream,-.126,.894,.118,.107,.018,12)
  solid(k,e,teal,0,0,.129,[[-.361,.488],[-.361,.628],[-.09,.77],[.176,.676],[.361,.735],[.361,.48]],.013)
  k.box(e,navy,0,.501,.133,.719,.183,.022,0)
  k.box(e,honey,0,.349,.034,.926,.077,.226)
  // Oversize brushes are planted in the low side of the roof.
  for(const side of [-1,1]){
    const brush=group(top,-.987,1.522,.142)
    brush.rotation.z=.23*side+.132
    const h=1.303+side*.143+p.rand()*.101
    k.tube(brush,side===1?red:navy,0,h*.5,0,.082,h,.056,10)
    k.tube(brush,gold,0,h,0,.126,.211,.1,10)
    k.oval(brush,side===1?p.main:p.bloom,0,h+.24,0,.156,.23,.137,10)
    k.tube(brush,side===1?p.main:p.bloom,0,h+.431,0,.013,.187,.121,10)
  }
}
