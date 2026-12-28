import {SphereGeometry,TorusGeometry} from 'three'
import {group, wood, cocoa, honey, gold, red, cream, chalk, navy, pi, tau} from '../rooms/kit.js'
import {disc, door, roundWindow, stair, planter, star, moving, vanes} from './venue-kit.js'

const {sin,cos}=Math
function balcony(k,g,y,r,h,n,c){
  for(let i=0;i<n;i++){
    const a=i*tau/n
    k.tube(g,c,r*sin(a),y+h/2,r*cos(a),.031,h,.031,6)
  }
  k.ring(g,c,0,y+h,0,r,.04,true,n)
}
export function workshop(k,g,p){
  // Half-timbered tapered walls leave a recess for the moving paddles.
  k.tube(g,cocoa,0,.29,0,1.058,.294,1.158,8).rotation.y=pi/8
  k.tube(g,cream,0,1.264,0,.732,1.93,1.069,8).rotation.y=pi/8
  for(let i=0;i<8;i++){
    const bay=group(g,0,0,0,tau*i/8)
    k.rod(bay,wood,[-.405,.36,.98],[-.284,2.191,.684],.06,.076,7)
    if(i===0)continue
    k.rod(bay,honey,[-.349,.379,.983],[.33,1.513,.797],.046,.063,7)
    roundWindow(k,bay,p,0,1.728,.766,.202)
  }
  k.tube(g,wood,0,1.45,0,.914,.11,.954,8).rotation.y=pi/8
  k.tube(g,cocoa,0,2.209,0,1.122,.177,1.142,12)
  k.tube(g,p.main,0,2.648,0,.265,.797,1.206,12)
  k.tube(g,p.snow?chalk:p.light,0,2.925,0,.144,.445,.717,12)
  k.tube(g,p.deep,0,3.2,0,.035,.301,.218,12)
  k.oval(g,gold,0,3.354,0,.096,.093,.096,9)
  stair(k,g,0,1.244)
  door(k,g,p,0,.25,.963,.697,1.102)
  for(const d of [-1,1]){
    const planterBox=group(g,0,0,0,d*.975)
    planter(k,planterBox,p,0,.152,1.227,.6)
  }
  disc(k,g,cocoa,0,2.246,.995,.141,.591,12)
  vanes(k,g,p,0,2.246,1.269,1.205,4)
  return [3.789,1.842]
}

export function lighthouse(k,g,p){
  k.tube(g,p.deep,0,.28,0,1.042,.254,1.154,16)
  for(let i=0;i<5;i++){
    const r=1.034-.094*i
    k.tube(g,i%2?p.main:cream,0,.656+i*.506,0,r-.094,.506,r,16)
  }
  stair(k,g,0,1.131)
  door(k,g,p,0,.263,.921,.722,1.18)
  roundWindow(k,g,p,0,2.043,.736,.204)
  for(const d of [-1,1]){
    const wall=group(g,0,0,0,d*1.414)
    roundWindow(k,wall,p,0,1.605,.815,.188)
    roundWindow(k,wall,p,0,2.58,.646,.171)
  }
  k.tube(g,p.deep,0,2.986,0,1.02,.194,.604,16)
  k.tube(g,honey,0,3.101,0,1.064,.115,1.053,16)
  balcony(k,g,3.148,.973,.288,12,navy)
  k.tube(g,navy,0,3.276,0,.581,.301,.631,12)
  k.tube(g,p.glow,0,3.622,0,.474,.556,.474,12)
  for(let i=0;i<6;i++){
    const a=(i+.5)*tau/6
    k.tube(g,p.deep,.499*sin(a),3.666,.499*cos(a),.043,.579,.053,7)
  }
  const gleam=group(g,0,3.672,0)
  // A revolving reflector, no extra point light or transparent beam.
  for(let i=-1;i<=1;i++){
    const panel=group(gleam,0,0,0,pi+i*.741)
    k.box(panel,navy,0,0,.601,.477,.334,.096,.024)
    k.box(panel,gold,0,0,.652,.078,.311,.024,.012)
  }
  disc(k,gleam,gold,0,0,.585,.201,.109)
  disc(k,gleam,chalk,0,0,.649,.143,.044)
  const phase=p.rand()*tau
  moving(k,gleam,t=>gleam.rotation.y=t*.827+phase)
  k.tube(g,p.deep,0,3.973,0,.828,.129,.833,16)
  k.tube(g,p.snow?chalk:p.main,0,4.168,0,.114,.348,.859,16)
  k.oval(g,gold,0,4.371,0,.111,.138,.111,10)
  // A candy-striped buoy on the sunlit side.
  const buoy=group(g,.877,.72,.739,.832)
  k.ring(buoy,red,0,0,0,.268,.084,false,20)
  for(let i=0;i<4;i++){
    const stripe=group(buoy)
    stripe.rotation.z=i*pi/2+pi/4
    k.box(stripe,chalk,0,.262,0,.154,.185,.166,.047)
  }
  return [4.811,1.691]
}

export function observatory(k,g,p){
  k.tube(g,navy,0,.318,0,1.236,.331,1.29,16)
  k.tube(g,cream,0,1.101,0,1.173,1.414,1.224,16)
  for(let i=1;i<8;i++){
    const side=group(g,0,0,0,i*pi/4)
    roundWindow(k,side,p,0,1.004,1.179,.251)
    star(k,side,gold,0,1.467,1.181,.114,4)
  }
  door(k,g,p,0,.256,1.193,.723,1.192)
  stair(k,g,0,1.363)
  k.tube(g,p.deep,0,1.731,0,1.382,.211,1.27,24)
  k.tube(g,gold,0,1.861,0,1.387,.082,1.372,24)
  k.mesh(g,p.main,new SphereGeometry(1.296,24,8,0,tau,0,pi/2),0,1.876,0)
  // A brass meridian cage and a little moon orbiting the dome.
  for(let i=0;i<6;i++){
    const arc=group(g,0,1.873,0,i*pi/6)
    k.mesh(arc,p.light,new TorusGeometry(1.293,.026,7,20,pi),0,0,0)
  }
  const hoop=group(g,0,2.334,0)
  hoop.rotation.z=.315
  k.ring(hoop,gold,0,0,0,1.429,.025,true,34)
  const orbit=group(hoop)
  k.oval(orbit,p.snow?chalk:cream,1.429,0,0,.144,.144,.144,12)
  k.oval(orbit,gold,-1.429,0,0,.093,.093,.093,9)
  const phase=p.rand()*tau
  moving(k,orbit,t=>orbit.rotation.y=phase+t*.319)
  // Barrels are built along +Y, then pointed out and up, towards the sky.
  const mount=group(g,0,2.462,0,.937)
  mount.rotation.order='YXZ'
  mount.rotation.x=.815
  k.tube(mount,navy,0,1.178,0,.314,1.23,.247,16)
  for(const h of [.881,1.244,1.708])k.tube(mount,gold,0,h,0,.332,.097,.329,16)
  k.tube(mount,p.deep,0,1.884,0,.411,.308,.366,16)
  k.tube(mount,gold,0,2.041,0,.442,.101,.443,16)
  k.tube(mount,navy,0,2.101,0,.376,.038,.376,16)
  k.tube(mount,p.glass,0,2.132,0,.289,.03,.289,16)
  k.oval(mount,chalk,.128,2.162,.085,.077,.026,.057,8)
  return [4.486,1.758]
}
