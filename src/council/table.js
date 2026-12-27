import {group,pi,tau,cocoa,wood,walnut,honey,ash,gold,cream,chalk,navy,teal,red} from '../rooms/kit.js'
import {folio} from '../rooms/furniture.js'
import {colors} from '../world/town-bot.js'

const {cos,sin}=Math
export const coats=[0,1,2,3,5,6]
export const states={
  idle:    {light:0xbde7e4,accent:0x418a8e},
  working: {light:0x76edff,accent:0x2185ae},
  waiting: {light:0xffdf84,accent:0xdb8431},
  accepted:{light:0xa6ffba,accent:0x28855f}
}

// Each arc leaves the near end free for the human chair.
const angles=[[],[0],[-31,31],[-54,0,54],[-76,-19,19,76],
  [-94,-34,0,34,94],[-103,-43,-14,14,43,103]]
export function arrange(participants){
  return participants.map((index,i)=>{
    const a=angles[participants.length][i]*pi/180
    return {index,id:'seat-'+index,x:4.216*sin(a),z:.114-2.752*cos(a),
      yaw:-a*.516,coat:colors[coats[index]],a}
  })
}

function chair(k,seat){
  const {x,z,yaw,coat,id}=seat
  const g=group(k.scene,x,.071,z,yaw)
  g.userData.action=id
  k.shade(g,0,.014,.087,1.901,1.302,.492)
  k.tube(g,cocoa,0,.136,0,.529,.227,.607,24)
  k.tube(g,ash,0,.254,0,.582,.112,.523,24)
  k.tube(g,k.theme.deep,0,.421,0,.563,.257,.614,24)
  k.tube(g,cream,0,.528,0,.543,.129,.566,24)
  k.ring(g,coat,0,.417,0,.587,.036,true)
  for(let i=0;i<8;i++){
    const a=(i-3.5)*.293
    const m=k.box(g,wood,.561*sin(a),.684,-.582*cos(a),.187,.917,.124,.053)
    m.rotation.y=-a
  }
  k.box(g,coat,0,.941,-.459,.957,.548,.285,.126)
  for(const d of [-1,1]){
    k.box(g,honey,d*.504,.752,-.046,.141,.384,.544,.067)
    k.box(g,cream,d*.504,.947,-.046,.166,.102,.599,.048)
  }
}

function top(k,s){
  const g=group(k.scene,0,0,.116)
  g.scale.z=.578
  k.shade(g,.144,.069,.124,9.786,9.26,.458,0x39241d)
  k.tube(g,walnut,0,.139,0,2.185,.142,2.272,64)
  k.tube(g,honey,0,.248,0,1.9,.146,2.189,64)
  k.tube(g,k.theme.deep,0,.538,0,1.224,.512,1.548,48)
  k.tube(g,wood,0,.814,0,2.761,.304,1.33,64)
  k.tube(g,cocoa,0,.886,0,3.622,.31,3.422,72)
  k.tube(g,honey,0,1.059,0,3.653,.171,3.623,80)
  k.tube(g,0xf1b879,0,1.136,0,3.585,.062,3.647,80)
  k.ring(g,k.mat(s.light,false),0,.959,0,3.603,.028,true,80)
  k.ring(g,0xc6793a,0,1.156,0,3.33,.027,true,80)
  k.ring(g,cream,0,1.172,0,3.208,.018,true,80)
  k.tube(g,k.theme.deep,0,1.17,0,2.077,.035,2.106,72)
  k.ring(g,ash,0,1.191,0,2.031,.024,true,60)
  for(let i=0;i<36;i++){
    const a=i*tau/36
    k.box(g,i%3?ash:cream,1.868*sin(a),1.193,1.868*cos(a),.038,.019,i%3?.064:.139,.008).rotation.y=a
  }
}

function center(k,activity,s){
  const p=group(k.scene,0,1.201,.104)
  const light=k.mat(s.light,false),accent=s.accent
  k.shade(p,0,.004,0,2.429,2.23,.396)
  k.tube(p,navy,0,.066,0,.792,.131,.892,48)
  k.tube(p,accent,0,.173,0,.756,.096,.779,48)
  k.tube(p,navy,0,.236,0,.689,.065,.726,48)
  k.ring(p,light,0,.208,0,.744,.032,true,48)
  k.ring(p,light,0,.273,0,.534,.018,true,48)
  const receiver=group(p,0,.291,0)
  k.tube(receiver,ash,0,.056,0,.224,.123,.324)
  k.tube(receiver,honey,0,.186,0,.087,.247)
  // Open yoke and a ribbed enamel capsule microphone.
  k.bend(receiver,honey,.049,[-.373,.699,0],[-.361,.379,0],[-.213,.208,0],[0,.155,0],[.213,.208,0],[.361,.379,0],[.373,.699,0])
  const mic=group(receiver,0,.662,0)
  mic.rotation.x=-.286
  k.box(mic,cream,0,0,0,.551,.847,.454,.211,3)
  k.box(mic,navy,0,.066,.17,.447,.578,.212,.096,2)
  for(let j=-2;j<=2;j++){
    k.box(mic,light,0,.066+j*.089,.282,.258-.035*Math.abs(j),.033,.03,.014)
  }
  k.oval(mic,accent,0,-.288,.194,.041,.041,.024)
  for(const d of [-1,1]){
    k.tube(receiver,gold,d*.352,.655,0,.071,.206).rotation.z=pi/2
    const arc=group(p,d*.671,.898,0)
    for(let j=0;j<3;j++){
      const bar=k.box(arc,light,d*j*.127,0,0,.058,.171+j*.138,.057,.027)
      if(activity==='working')k.animate(bar,t=>bar.scale.y=.93+.364*sin(4*t+j+d))
    }
  }
  const halo=k.lamp(p,0,.946,-.257,k.night?.768:.281,2.167,1.871,s.light)
  if(activity==='working')k.animate(null,t=>halo.material.opacity=.277+.092*sin(3.557*t))
  if(activity==='accepted'){
    const seal=group(p,0,.229,.768)
    seal.rotation.x=-.412
    k.tube(seal,accent,0,0,0,.203,.056,.204,26).rotation.x=pi/2
    k.ring(seal,light,0,0,.033,.191,.017)
    k.rod(seal,chalk,[-.105,.009,.056],[-.035,-.064,.056],.024)
    k.rod(seal,chalk,[-.035,-.064,.056],[.113,.076,.056],.024)
  }
  k.mark(p,'meet','开圆桌',0,.163,1.798)
}

function papers(k,activity,s){
  const p=group(k.scene,-2.354,1.187,.192,.141)
  k.shade(p,0,.004,0,2.133,1.651,.4)
  if(activity==='idle'){
    k.box(p,0x9b4934,0,.117,0,1.276,.223,.983,.058)
    k.box(p,cream,0,.129,.031,1.203,.142,.949)
    k.box(p,s.accent,0,.232,0,1.281,.059,.996)
    k.box(p,honey,-.517,.253,0,.052,.051,.999,.012)
    k.box(p,cream,.032,.275,-.083,.562,.041,.251)
  }else{
    folio(k,p,0,.009,0,.723,0)
    if(activity==='working'){
      const page=group(p,.191,.189,0)
      k.box(page,chalk,.153,0,0,.406,.019,.759,.008)
      k.animate(page,t=>page.rotation.z=.31+.178*sin(2.486*t))
    }
    if(activity==='waiting'){
      const flag=group(p,-.162,.257,.225)
      k.box(flag,gold,0,0,0,.171,.023,.547,.009)
      k.oval(flag,0xdc8728,0,.019,-.174,.128,.041,.128)
    }
    if(activity==='accepted'){
      k.oval(p,red,.348,.204,.156,.157,.049,.157)
      k.ring(p,cream,.348,.259,.156,.097,.015,true)
    }
  }
  const pencil=group(p,.078,.073,.653,.122)
  k.tube(pencil,s.accent,0,0,0,.048,.894,.048,8).rotation.z=pi/2
  k.tube(pencil,honey,-.514,0,0,.008,.143,.055,8).rotation.z=pi/2
  k.tube(pencil,red,.483,0,0,.052,.077).rotation.z=pi/2
  k.mark(p,'councilRecords','议事录',-.12,.765,-.242)
}

function tokens(k,seats){
  const p=group(k.scene,2.426,1.174,.154,-.191)
  k.shade(p,.046,.005,.041,1.851,1.645,.461)
  k.tube(p,wood,0,.062,0,.757,.122,.811,36)
  k.tube(p,navy,0,.145,0,.719,.087,.762,36)
  k.ring(p,gold,0,.178,0,.716,.023,true)
  k.ring(p,0x75aeaf,0,.192,0,.477,.014,true)
  k.oval(p,cream,0,.196,0,.126,.024,.126)
  for(const [i,seat] of seats.entries()){
    const a=i*tau/seats.length-.263
    const r=seats.length===1?0:.459
    const token=group(p,sin(a)*r,.201,cos(a)*r)
    k.tube(token,seat.coat,0,.113,0,.082,.219,.154,14)
    if(seat.guestId){
      k.box(token,seat.coat,0,.342,0,.267,.264,.181,.043)
      k.box(token,cream,0,.342,.094,.184,.18,.029,.014)
    }else k.oval(token,seat.coat,0,.343,0,.134)
    k.ring(token,cream,0,.217,0,.083,.021,true,12)
  }
  k.mark(p,'team','看成员',.121,.887,-.224)
}

export function evidenceTable(k,seats,activity){
  const style=states[activity]
  for(const seat of seats)chair(k,seat)
  top(k,style)
  center(k,activity,style)
  papers(k,activity,style)
  tokens(k,seats)
}
