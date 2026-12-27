import {rigid} from './batches.js'
import * as T from 'three'
import {group,wood,cocoa,walnut,honey,gold,red,cream,chalk,teal,navy,ash,pink,pi,tau} from '../rooms/kit.js'
import {folio,books,table,stool,cup,greenery} from '../rooms/furniture.js'
import {flag} from './shore.js'
import {fence,lantern} from './flora.js'
const {sin,cos}=Math

export function buildPlaces(k,makers,plots,places,obstacles){
  const builders=makers?[windmill,workshop,gallery]:[lighthouse,readingClub,deskHut]
  plots.forEach(([x,z],i)=>{
    const yaw=[.071,.276,-.376][i],p=group(k.scene,x,.018,z,yaw)
    const {id,title}=places[i]
    p.name=title
    const [anchor,footprint]=builders[i](k,p)
    k.mark(p,id,title,...anchor)
    obstacles.push([x,z,footprint])
  })
}

function pane(k,p,x,y,z,r){
  const g=group(p,x,y,z)
  k.tube(g,navy,0,0,0,r,.079,r,25).rotation.x=pi/2
  k.tube(g,k.night?k.mat(0xffce57,false):0x62cfe6,0,0,.047,r*.761,.065,r*.761,25).rotation.x=pi/2
  k.ring(g,honey,0,0,.082,r*.955,.029,false,24)
  k.box(g,cream,0,0,.096,r*1.58,.044,.061,0)
  k.box(g,cream,0,0,.095,.044,r*1.58,.061,0)
  return g
}
function towerDoor(k,p,c,z){
  const g=group(p,0,.066,z)
  k.tube(g,honey,0,.11,.324,.569,.194,.63,18)
  for(const [i,color] of [cocoa,c].entries()){
    const w=.532-i*.081
    k.box(g,color,0,.684,.021+i*.061,w*2,1.071,.282,.047)
    k.tube(g,color,0,1.182,.022+i*.061,w,.282,w,32).rotation.x=pi/2
  }
  for(const d of [-1,0,1])k.box(g,0x613d28,d*.239,.638,.22,.017,.804,.023,0)
  k.ring(g,gold,0,1.228,.258,.201,.033)
  k.tube(g,k.mat(k.night?0xffdc7d:0x93ebe0,false),0,1.228,.24,.198,.038).rotation.x=pi/2
  k.oval(g,gold,.307,.656,.288,.065)
}
function curb(k,p,r){
  k.shade(p,.216,.028,.282,r*3.113,r*2.253,.469,0x42522d)
  k.tube(p,cocoa,0,.051,0,r,.103,r*1.033,32)
  k.tube(p,0xcd8d48,0,.146,0,r*.978,.127,r*1.021,32)
  const n=24
  for(let j=0;j<n;j++){
    const a=j*tau/n
    k.box(p,j%2===1?honey:ash,(r-.112)*sin(a),.182,(r-.112)*cos(a),r*.229,.116,.236,.024).rotation.y=a
  }
}
function lighthouse(k,p){
  curb(k,p,1.484)
  const n=4
  for(let j=0;j<n;j++){
    const b=1.153-j*.099
    k.tube(p,j%2===0?cream:0xe35642,0,.653+j*.868,0,b-.099,.868,b,36)
  }
  k.ring(p,0xae3e2f,0,.253,0,1.173,.059,true)
  towerDoor(k,p,teal,1.021)
  for(const angle of [-1.012,1.013]){
    const g=group(p,0,0,0,angle)
    pane(k,g,0,1.249,1.023,.239)
    pane(k,g,0,2.763,.861,.173)
  }
  pane(k,p,0,2.427,.906,.277)
  k.tube(p,cocoa,0,3.744,0,1.183,.264,.852,32)
  k.tube(p,navy,0,3.923,0,1.241,.113,1.247,36)
  k.ring(p,honey,0,3.944,0,1.239,.034,true)
  for(let i=0;i<12;i++){
    const a=i*tau/12
    k.tube(p,navy,1.171*sin(a),4.186,1.171*cos(a),.02,.399,.02,8)
  }
  k.ring(p,navy,0,4.369,0,1.171,.022,true)
  k.tube(p,cream,0,4.067,0,.776,.237,.778,16)
  k.tube(p,k.mat(k.night?0xffee99:0xb4f3f2,false),0,4.634,0,.634,.98,.624,12)
  for(let i=0;i<8;i++){
    const a=i*tau/8
    k.tube(p,navy,.69*sin(a),4.646,.69*cos(a),.049,.981,.045,9)
  }
  for(const h of [4.183,5.086])k.tube(p,navy,0,h,0,.805,.095)
  k.tube(p,0xd94732,0,5.39,0,.115,.567,.967,18)
  k.oval(p,gold,0,5.717,0,.141)
  flag(k,p,0,5.697,0,red,.762)
  const lantern=group(p,0,4.683,0)
  k.oval(lantern,k.mat(0xffffb1,false),0,0,.666,.227,.274,.062)
  k.lamp(lantern,0,0,.71,k.night?1.721:0,4,k.night?3.214:1.037,0xffdb78)
  if(k.night){
    const map=k.texture(256,64,(ctx,w,h)=>{
      const grad=ctx.createLinearGradient(0,0,w,0)
      grad.addColorStop(0,'rgba(255,242,144,.53)')
      grad.addColorStop(1,'rgba(255,253,210,0)')
      ctx.fillStyle=grad;ctx.beginPath();ctx.moveTo(0,h*.463);ctx.lineTo(w,0);ctx.lineTo(w,h);ctx.lineTo(0,h*.537);ctx.fill()
    })
    const beam=k.plane(lantern,map,3.12,0,0,6,1.383,false,true)
    beam.material.depthWrite=false
    beam.rotation.x=-pi/2
    beam.rotation.y=.168
  }
  k.animate(lantern,t=>lantern.rotation.y=.614*t)
  fence(k,p,-1.659,-.681,3,-.406)
  fence(k,p,1.659,-.681,3,.406)
  lanternPost(k,p,-1.167,.863)
  return [[0,5.356,-.063],1.775]
}
function lanternPost(k,p,x,z){
  lantern(k,p,x,0,z,.651)
  greenery(k,p,x+.288,.113,z+.125,.382,red,true)
}
function parasol(k,p,x,z){
  const g=group(p,x,.046,z)
  k.shade(g,.178,.007,.215,3.841,3.286,.276,0x234d32)
  k.tube(g,wood,0,1.326,0,.054,2.69,.072)
  const colors=[0xffa531,0xfff2d2]
  for(let j=0;j<12;j++){
    const a=j*tau/12,c=colors[j%2],sector=group(g,0,2.986,0,a)
    const points=[],indices=[]
    for(let i=0;i<=6;i++){
      const u=i/6,az=(u-.5)*tau/12
      for(let j=0;j<=4;j++){
        const r=j*.372
        points.push(r*sin(az),-.119*r-.234*r*r+.047*u*(1-u),r*cos(az))
      }
      if(i>0)for(let j=0;j<4;j++){
        const q=i*5+j
        indices.push(q-5,q-4,q,q,q-4,q+1)
      }
    }
    const geometry=new T.BufferGeometry()
    geometry.setAttribute('position',new T.Float32BufferAttribute(points,3));geometry.setIndex(indices);geometry.computeVertexNormals()
    k.mesh(sector,c,geometry,0,0,0)
    k.oval(sector,c,0,-.699,1.427,.398,.162,.086,14)
  }
  k.tube(g,cream,0,2.921,0,.062,.108,.577,12)
  if(k.night)k.lamp(g,.692,1.977,.381,2.317,3.994,1.065)
  k.oval(g,red,0,3.057,0,.095)
  return g
}
function readingClub(k,p){
  k.shade(p,0,.024,.041,4.515,3.323,.323,0x365629)
  k.tube(p,0xf1bd57,0,.034,0,1.848,.055,1.837,36)
  k.ring(p,cream,0,.063,0,1.754,.034,true)
  k.ring(p,0xe47d32,0,.062,0,1.604,.018,true,32)
  parasol(k,p,-.726,-1.016)
  const t=table(k,p,.113,.014,1.021,.938)
  folio(k,t,.062,.956,.14,.778,-.135)
  for(const [a,c] of [[.253,teal],[1.826,red],[-1.384,0xe28232]]){
    stool(k,p,1.414*sin(a),1.414*cos(a),.699,c)
  }
  cup(k,t,.466,.944,-.529,.652)
  books(k,p,-1.026,.068,.781,.711,3)
  flag(k,p,1.146,.066,-1.047,0xd14a38,1.186)
  return [[.336,1.912,.868],1.887]
}
function roof(k,p,c,alt){
  const g=group(p,0,3.712,-.15)
  for(const s of [-1,1]){
    k.box(g,c,s*.834,-.56,0,2.18,.144,3.206,.039).rotation.z=-s*.538
    for(let j=-4;j<=4;j++){
      const tile=k.box(g,j%2?c:alt,s*.834,-.535,j*.358,2.214,.229,.396,.073)
      tile.rotation.z=-s*.538
    }
    for(const d of [-1,1])k.rod(g,honey,[s*1.869,-1.101,d*1.616],[0,.033,d*1.616],.097)
  }
  k.box(g,wood,0,.008,0,.351,.254,3.386,.115)
  for(let j=0;j<8;j++){
    const w=3.146-j*.401
    k.box(g,cream,0,-.967+j*.125,0,w,.144,2.97,0)
  }
  return g
}
function facade(k,p,color){
  curb(k,p,1.921)
  k.box(p,honey,0,.296,.012,3.434,.309,2.735,.085)
  k.box(p,wood,0,1.568,-1.176,3.237,2.268,.238,.065)
  k.box(p,cream,0,1.617,-1.006,3.19,2.181,.163)
  for(const s of [-1,1]){
    k.box(p,color,s*1.532,1.571,-.216,.185,2.278,1.837)
    for(const d of [-1,1])k.box(p,wood,s*1.518,1.579,d*1.202,.171,2.51,.169)
    k.box(p,honey,s*1.537,1.465,.197,.155,.124,1.973)
  }
  k.box(p,wood,0,2.736,0,3.313,.223,2.893)
}
function deskHut(k,p){
  facade(k,p,0x65b6a0)
  roof(k,p,k.theme.base,k.theme.mid)
  pane(k,p,0,3.087,1.423,.244)
  const panel=group(p,0,1.563,.296)
  k.box(panel,walnut,0,0,0,2.737,1.897,.34)
  for(let i=0;i<3;i++){
    const row=group(panel,0,-.777+.595*i,.173)
    k.box(row,honey,0,-.007,.08,2.812,.088,.429)
    for(let j=0;j<12;j++){
      const h=.31+k.rand()*.202
      k.box(row,[red,cream,gold,teal,navy][(i+j)%5],(j-5.5)*.207,h/2+.049,.068,.181,h,.354,.014)
      k.box(row,ash,(j-5.5)*.207,h*.721,.242,.123,.041,.033,0)
    }
  }
  const counter=group(p,0,.778,1.256)
  k.box(counter,wood,0,0,0,2.891,1.05,.575)
  for(let i=-5;i<=5;i++)k.box(counter,i%2===0?k.theme.mid:k.theme.base,i*.248,0,.313,.238,.924,.055,.012)
  k.box(counter,honey,0,.557,0,3.148,.134,.916,.062)
  const banner=group(p,0,2.858,1.243)
  for(let j=-5;j<=5;j++){
    const c=j%2===0?cream:k.theme.mid
    k.box(banner,c,j*.304,0,0,.302,.104,.69).rotation.x=.242
    k.oval(banner,c,j*.304,-.166,.326,.154,.141,.07,10)
  }
  folio(k,counter,-.176,.632,.118,.692,.036)
  cup(k,counter,1.001,.639,.119,.657)
  greenery(k,counter,-1.146,.638,.139,.416,red,true)
  flag(k,p,0,3.714,-.79,teal,.914)
  if(k.night)k.lamp(p,0,2.174,.969,2.77,4.11,1.022)
  return [[-.087,4.237,.136],2.098]
}

function gear(k,p,x,y,z,r,speed,c=gold){
  const g=group(p,x,y,z)
  k.ring(g,c,0,0,.052,r*.743,r*.109)
  for(let i=0;i<3;i++){
    k.box(g,c,0,0,.061,r*.11,r*1.508,.13,.015).rotation.z=i*pi/3
  }
  k.tube(g,navy,0,0,.104,r*.231,.186).rotation.x=pi/2
  k.tube(g,honey,0,0,.206,r*.116,.046).rotation.x=pi/2
  const plate=group(g)
  // Small tapered teeth with rounded outer corners.
  for(let n=0;n<12;n++){
    const a=n*tau/12
    const rad=.908*r
    k.box(plate,c,rad*sin(a),rad*cos(a),.05,.179*r,.206*r,.132,.013).rotation.z=-a
  }
  rigid(g)
  k.animate(g,t=>g.rotation.z=t*speed)
  return g
}
function windmill(k,p){
  curb(k,p,1.69)
  k.tube(p,cream,0,1.964,0,1.128,3.523,1.443,18)
  for(let i=0;i<12;i++){
    const a=tau*i/12
    k.rod(p,wood,[1.421*sin(a),.23,1.421*cos(a)],[1.106*sin(a),3.747,1.106*cos(a)],.086)
    k.rod(p,honey,[1.265*sin(a),1.958,1.265*cos(a)],[1.111*sin(a+.524),3.696,1.111*cos(a+.524)],.062)
  }
  for(const j of [0,1,2])k.ring(p,wood,0,.237+j*1.694,0,1.436-.15*j,.071,true)
  towerDoor(k,p,k.theme.deep,1.323)
  for(let s of [-1,1])pane(k,group(p,0,1.188,0,s*.801),0,0,1.325,.274)
  k.tube(p,wood,0,3.767,0,1.513,.248,1.426,24)
  for(let i=0;i<4;i++){
    const r=1.607-.386*i
    k.tube(p,i%2?0xd45d37:0xe87447,0,4.021+.294*i,0,r-.414,.347,r,18)
  }
  k.oval(p,gold,0,5.096,0,.154)
  flag(k,p,.876,4.367,.036,teal,.947)
  k.rod(p,cocoa,[0,3.581,.733],[0,3.581,1.931],.162)
  const g=group(p,0,3.581,1.857)
  for(let i=0;i<4;i++){
    const blade=group(g,0,0,0)
    blade.rotation.z=(i+.33)*pi/2
    k.box(blade,cream,.159,1.526,0,.534,1.693,.086,.028)
    for(let j=0;j<5;j++)k.box(blade,honey,.161,.745+j*.383,.066,.622,.058,.081,.01)
    k.box(blade,wood,-.113,1.186,.06,.129,2.561,.129)
    k.box(blade,0xe26737,.166,2.144,.075,.471,.207,.045,.012)
    k.box(blade,wood,.443,1.462,.063,.057,1.679,.061,.012)
  }
  k.tube(g,k.theme.deep,0,0,.096,.328,.293).rotation.x=pi/2
  k.oval(g,gold,0,0,.224,.239,.239,.131)
  rigid(g)
  k.animate(g,t=>g.rotation.z=t*.412)
  lanternPost(k,p,1.362,1.092)
  return [[0,5.244,-.336],1.997]
}
function workshop(k,p){
  facade(k,p,navy)
  roof(k,p,0x4d8391,0x639da7)
  k.box(p,wood,-.947,3.305,-.711,.46,2.381,.451)
  k.tube(p,navy,-.947,4.501,-.711,.383,.24)
  for(let j=0;j<3;j++){
    const cloud=k.oval(p,cream,-.947,4.691,-.711,.134)
    k.animate(cloud,t=>{
      const phase=(j/3+t*.313)%1
      cloud.position.set(-.947+.856*phase*phase,4.671+phase*1.321,-.711)
      cloud.scale.setScalar(.186*sin(phase*pi)**.672)
    })
  }
  k.box(p,navy,0,1.626,.311,2.836,2.058,.164)
  gear(k,p,-.547,1.911,.623,.593,-.481)
  gear(k,p,.492,1.818,.621,.494,.669,0xd68838)
  gear(k,p,.028,3.116,1.541,.538,.538)
  const bench=group(p,0,.835,1.381)
  k.box(bench,wood,0,-.026,0,2.955,.859,.674)
  k.box(bench,honey,0,.388,0,3.155,.178,.831)
  for(let j=-1;j<=1;j++){
    k.box(bench,teal,j*.882,-.057,.34,.829,.594,.099)
    k.box(bench,gold,j*.882,-.048,.41,.206,.061,.078)
  }
  k.box(bench,navy,.071,.489,.026,1.597,.039,.641)
  k.rod(bench,ash,[-.249,.568,-.211],[.291,.568,.198],.037)
  k.box(bench,navy,-.229,.623,-.196,.136,.213,.354).rotation.y=-.523
  k.tube(bench,0xd45e3d,-1.104,.721,0,.246,.477,.204)
  for(let j=-1;j<=1;j++){
    const tool=group(bench,-1.104+.087*j,.915,.031)
    tool.rotation.z=-j*.241
    k.tube(tool,navy,0,.151,0,.032,.417)
    k.oval(tool,gold,0,.426,0,.067,.14,.068)
  }
  k.tube(bench,honey,1.081,.591,0,.198,.226)
  lantern(k,p,-1.654,.04,1.386,.812)
  return [[.202,4.334,.411],2.118]
}
function award(k,p,x,y,z,scale){
  const g=group(p,x,y,z)
  g.scale.setScalar(scale)
  k.tube(g,cocoa,0,.112,0,.384,.215,.492)
  k.tube(g,gold,0,.372,0,.117,.329,.214)
  k.tube(g,gold,0,.811,0,.468,.602,.173)
  k.ring(g,0xffdf67,0,1.13,0,.463,.054,true)
  k.tube(g,0xd99629,0,1.12,0,.418,.018)
  for(const d of [-1,1])k.ring(g,gold,d*.394,.912,0,.189,.052)
  k.oval(g,cream,0,.924,.391,.108,.117,.067)
}
function gallery(k,p){
  curb(k,p,1.922)
  k.tube(p,0xb16b31,0,.294,0,1.568,.161,1.684,36)
  k.tube(p,ash,0,.406,0,1.522,.086,1.581,36)
  for(const d of [-1,1]){
    k.tube(p,wood,d*1.331,1.667,-.393,.077,3.17)
    k.ring(p,honey,d*1.331,2.419,-.393,.081,.029,true)
    k.oval(p,gold,d*1.331,3.27,-.393,.126)
    flag(k,p,d*1.331,2.546,-.393,d===1?teal:red,.644,d)
  }
  k.bend(p,wood,.024,[-1.331,3.134,-.394],[-.612,2.974,-.394],[0,2.931,-.394],[.568,2.956,-.394],[1.331,3.134,-.394])
  const n=Math.min(3,Math.max(0,Math.floor(k.opts.artifacts||0)))
  for(let i=-3;i<=3;i++){
    const y=2.78+i*i*.017
    k.tube(p,[gold,teal,cream,red,teal,gold,red][i+3],i*.336,y,-.398,.178,.306,.01,3).rotation.y=pi/2
  }
  for(let i=-1;i<=1;i++){
    const x=.931*i,z=.203-.202*Math.abs(i),height=i===0?.931:.534
    k.tube(p,i===0?k.theme.base:cream,x,.434+height/2,z,.449,height,.451,24)
    k.tube(p,honey,x,.472+height,z,.496,.083)
    k.tube(p,walnut,x,.481,z,.486,.073)
    if((i===0&&n>=1)||(i===-1&&n>=2)||(i===1&&n>=3))award(k,p,x,height+.522,z,i===0?.918:.653)
    else if(i===0){
      const model=group(p,0,1.418,.187)
      k.box(model,red,0,.319,0,.714,.599,.544,.137,2)
      k.box(model,navy,0,.314,.273,.573,.344,.125,.052)
      k.rod(model,wood,[.085,.412,0],[.183,.816,0],.021)
      k.oval(model,gold,.183,.816,0,.074)
      for(const side of [-1,1]){
        k.oval(model,k.mat(0xb4fcff,false),side*.113,.326,.342,.042,.076,.023)
        k.oval(model,cream,side*.363,.32,0,.082,.151,.097)
      }
      k.animate(model,t=>model.rotation.y=.33*sin(t*.9))
    }else if(i===1)greenery(k,p,x,height+.526,z,.527,red,true)
    else books(k,p,x,height+.524,z,.779,3)
  }
  if(k.night)k.lamp(p,0,2.364,.013,2.469,4.043,1.184)
  return [[0,3.344,-.091],2.039]
}
