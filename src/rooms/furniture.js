import {group,pi,tau,wood,cocoa,walnut,ash,honey,chalk,cream,gold,teal,navy,ink,red,leaf,blue,pink} from './kit.js'

export function greenery(k,p,x,y,z,size=1,color=chalk,flowers=false){
  const g=group(p,x,y,z)
  g.scale.setScalar(size)
  k.shade(g,0,0,0,1.12,.8)
  k.tube(g,color,0,.273,0,.366,.523,.269)
  k.ring(g,color,0,.512,0,.35,.054,true)
  k.tube(g,cocoa,0,.519,0,.311,.023)
  k.ring(g,color===chalk?honey:cream,0,.21,0,.312,.012,true)
  for(let i=0;i<10;i++){
    const t=i*2.42,dist=.46*(1-i/13),h=.78+i*.092+.056*k.rand()
    const stalk=group(g,0,.456,0,t)
    k.rod(stalk,0x387448,[0,0,0],[dist,h-.456,0],.018)
    const blade=k.oval(stalk,[0x278566,0x4caa5c,0x95bc51,0x76bb6b][i%4],dist,h-.456,0,.138,.344,.065,10)
    blade.rotation.z=-1.2+i*.115
    blade.rotation.y=.327*(i%3)-.33
    if(flowers&&i>=7){
      const head=group(stalk,dist,h-.123,0,-t)
      for(let j=0;j<5;j++)k.oval(head,j%2?0xffb23a:0xff7842,.091*Math.cos(j*tau/5),.091*Math.sin(j*tau/5),0,.086,.086,.054,8)
      k.oval(head,cream,0,0,.062,.066)
    }
  }
  return g
}
export function planter(k,p,x,y,z,s=1){
  const g=group(p,x,y,z)
  g.scale.setScalar(s)
  greenery(k,g,0,0,0,.69,0xee7b4e)
  for(let j=0;j<3;j++){
    const v=group(g,j*.079-.18,.364,.145,-.62*j)
    k.bend(v,leaf,.019,[0,0,0],[0,-.114,.36],[.061,-.48,.449],[0,-1.2+j*.21,.51])
    for(let a=0;a<6-j;a++){
      const m=k.oval(v,[0x389752,0x75b94f,0x418750][(a+j)%3],.086*(a%2?1:-1),-.255-a*.159,.469,.093,.134,.042,9)
      m.rotation.z=(a%2?1:-1)*.857
    }
  }
}

export function lampStand(k,p,x,y,z,s=1,color=cream){
  const g=group(p,x,y,z)
  g.scale.setScalar(s)
  k.shade(g,0,0,0,1.34,.91)
  k.tube(g,wood,0,.07,0,.355,.135,.395)
  k.tube(g,gold,0,.11,0,.252,.067)
  k.rod(g,walnut,[0,.125,0],[0,2.52,0],.052,.074)
  k.oval(g,honey,0,2.055,0,.161,.203,.16)
  k.tube(g,k.mat(k.night?0xffd175:color,false),0,2.508,0,.397,.73,.691,26)
  k.ring(g,honey,0,2.15,0,.686,.029,true)
  k.ring(g,honey,0,2.867,0,.397,.024,true)
  k.lamp(g,0,2.067,0,3.75,4.5,2.8)
  k.rod(g,cocoa,[.25,2.3,0],[.25,1.817,0],.013)
  k.oval(g,gold,.25,1.817,0,.071)
  return g
}
export function writerLamp(k,p,x,y,z,s=1){
  const g=group(p,x,y,z)
  g.scale.setScalar(s)
  k.shade(g,0,0,0,.757,.481)
  k.tube(g,k.theme.deep,0,.048,0,.215,.095,.26)
  k.rod(g,gold,[0,.046,0],[0,.753,0],.037)
  k.rod(g,gold,[0,.632,0],[0,.811,.164],.033)
  k.oval(g,k.theme.deep,0,.85,.164,.483,.206,.24,20)
  k.box(g,k.mat(0xfff2ba,false),0,.77,.166,.812,.087,.389,.04)
  k.lamp(g,0,.634,.29,.75,1.85,1.1)
  return g
}
export function books(k,p,x,y,z,scale=1,n=3){
  const g=group(p,x,y,z)
  g.scale.setScalar(scale)
  k.shade(g,0,0,0,1.37,.92,.4)
  const colors=[teal,red,gold,blue,ink]
  for(let j=0;j<n;j++){
    const page=group(g,0,j*.137,0,k.rand()*.31-.153)
    k.box(page,colors[j%colors.length],0,.068,0,.825,.14,.53,.018)
    k.box(page,cream,0,.07,.02,.767,.086,.516,.009)
    k.box(page,colors[j%colors.length],-.385,.07,.015,.077,.119,.514,.02)
  }
  return g
}
export function folio(k,p,x,y,z,s=1,angle=0){
  const g=group(p,x,y,z,angle);g.scale.setScalar(s)
  k.shade(g,0,0,0,2.375,1.413,.5)
  for(const d of [-1,1]){
    const page=group(g,d*.462,.129,0)
    page.rotation.z=d*.111
    k.box(page,red,0,-.072,0,.965,.083,1.25,.035)
    k.box(page,cream,0,0,0,.911,.133,1.168,.04)
    k.box(page,chalk,0,.065,0,.899,.039,1.154,.018)
    for(let i=0;i<7;i++){
      if(d===1&&i<3)continue
      k.box(page,i===0?teal:0xa7886e,-.067,.088,-.411+.126*i,i%3===1?.452:.627,.012,.024,0)
    }
    if(d===1){
      k.box(page,0xeaa768,0,.09,-.271,.629,.01,.328,0)
      k.box(page,k.theme.mid,-.115,.104,-.261,.312,.015,.187,0)
      k.oval(page,cream,.172,.101,-.32,.078,.016,.078)
    }
  }
  k.box(g,red,.117,.195,.36,.048,.016,.739,.004)
  return g
}
export function cup(k,p,x,y,z,size=1,c=cream){
  const g=group(p,x,y,z)
  g.scale.setScalar(size)
  k.shade(g,0,0,0,.85,.72,.41)
  k.tube(g,c,0,.038,0,.329,.045,.291)
  k.tube(g,c,0,.229,0,.215,.344,.163)
  k.ring(g,c,0,.397,0,.199,.024,true)
  k.ring(g,c,.231,.23,0,.108,.034)
  k.tube(g,0x593728,0,.404,0,.182,.012)
  for(let j=0;j<2;j++){
    const wisp=k.bend(g,k.mat(0xfff5dc,false),.013,[0,0,0],[.039,.121,-.05],[0,.20,-.019],[.042,.25,.013])
    wisp.material=wisp.material.clone();wisp.material.transparent=true;wisp.material.depthWrite=false
    k.animate(wisp,t=>{
      const phase=(t*.53+j*.5)%1
      wisp.position.set(.03*Math.sin(phase*tau)+j*.087-.05,.432+phase*.53,0)
      wisp.material.opacity=.56*Math.sin(phase*pi)
    })
  }
  return g
}
export function bookcase(k,p,x,z,width=3,height=3.58,levels=4){
  const g=group(p,x,0,z),dark=0x6d3f32
  const step=(height-.267)/levels
  k.shade(g,0,0,.15,width*1.53,1.62,.52)
  k.box(g,dark,0,height/2,-.324,width,height,.089)
  for(let side of [-1,1]){
    k.box(g,wood,side*(width/2-.073),height/2,0,.147,height,.744)
    k.box(g,honey,side*(width/2-.073),height/2,.368,.103,height,.04)
  }
  const color=[teal,cream,0xcc5030,gold,navy,0x8f625c,0xa9cca3,red,blue,pink]
  for(let i=0;i<levels;i++){
    const base=.25+i*step
    k.box(g,wood,0,base-.08,0,width,.151,.798)
    k.box(g,0xce874c,0,base-.04,.375,width,.083,.065)
    const split=i%2===0&&width>2.2
    if(split){
      k.box(g,wood,0,base+step*.5,0,.114,step,.705)
      k.box(g,honey,0,base+step*.5,.365,.076,step,.033)
    }
    const sections=split?[[-width/2+.18,-.08],[.08,width/2-.18]]:[[-width/2+.18,width/2-.18]]
    for(const [a,b] of sections){
      if((i===1||i===2)&&b<0){
        books(k,g,(a+b)*.5,base,.12,.92,3)
        continue
      }
      let u=a
      while(u<b-.13){
        const w=.112+.144*k.rand(),h=step*(.535+.253*k.rand()),d=.375+.106*k.rand()
        if(u+w>b)break
        const c=color[Math.floor(k.rand()*color.length)]
        const m=group(g,u+w/2,base,.077)
        k.box(m,c,0,h/2,0,w,h,d,.012)
        k.box(m,c===cream?wood:cream,0,h*.794,d/2+.003,w*.694,.041,.009,0)
        if(k.rand()>.52)k.box(m,c===cream?honey:ash,0,h*.177,d/2+.005,w*.87,.023,.013,0)
        k.box(m,0xf8ddbe,0,h,0,w*.743,.014,d*.735,0)
        u+=w+.017
      }
    }
  }
  k.box(g,cocoa,0,height,0,width+.141,.187,.894)
  k.box(g,honey,0,height+.077,0,width+.184,.086,.916)
  return g
}

export function desk(k,p,x,z,w,d,height=1.18,yaw=0){
  const g=group(p,x,0,z,yaw)
  k.shade(g,0,.04,0,w*1.54,d*1.62,.42)
  for(const u of [-1,1])for(const v of [-1,1]){
    let a=(w/2-.225)*u,b=(d/2-.192)*v
    k.shade(g,a,.043,b,.514,.414,.46)
    k.box(g,walnut,a,height/2,b,.145,height-.026,.145)
    k.box(g,honey,a,.19,b,.15,.087,.15)
  }
  k.box(g,wood,0,height-.229,0,w-.235,.32,d-.226,.036)
  k.box(g,cocoa,0,height-.113,0,w,.163,d,.077)
  k.box(g,0xe3a361,0,height-.048,0,w+.026,.112,d+.022,.06)
  for(const u of [-1,1]){
    k.box(g,0xbd763d,u*w*.205,height-.282,d/2-.084,w*.37,.201,.086)
    k.oval(g,gold,u*w*.205,height-.29,d/2-.005,.059)
  }
  return g
}
export function stool(k,p,x,z,scale=1,color=teal,yaw=0){
  const g=group(p,x,.04,z,yaw)
  g.scale.setScalar(scale)
  k.shade(g,0,.004,0,1.55,1.25,.397)
  for(const u of [-1,1])for(const v of [-1,1]){
    k.rod(g,walnut,[u*.33,0,v*.33],[u*.26,.709,v*.26],.061,.069)
  }
  k.tube(g,wood,0,.656,0,.456,.147)
  k.tube(g,color,0,.726,0,.48,.12)
  k.oval(g,color,0,.79,0,.48,.107,.48)
  k.ring(g,cream,0,.765,0,.475,.014,true)
  return g
}
export function table(k,p,x,z,r=1.236,height=.782){
  const g=group(p,x,0,z)
  k.shade(g,0,.044,0,r*2.84,r*2.14,.452)
  k.tube(g,walnut,0,.141,0,r*.364,.192,r*.526)
  k.tube(g,wood,0,height*.455,0,r*.137,height*.68,r*.178)
  k.tube(g,honey,0,height-.227,0,r*.246,.151,r*.136)
  k.tube(g,walnut,0,height-.096,0,r*.956,.146,r*.943,48)
  k.tube(g,0xeba65a,0,height-.05,0,r,.081,r*.994,48)
  k.ring(g,ash,0,height-.003,0,r*.916,.017,true,48)
  return g
}
export function sofa(k,p,x,z,s=1){
  const g=group(p,x,.001,z)
  g.scale.setScalar(s)
  const {theme}=k
  k.shade(g,0,.042,0,6.08,2.73,.471)
  for(const u of [-1,1])for(const v of [-1,1]){
    k.box(g,walnut,u*1.712,.216,v*.69,.188,.427,.206)
    k.shade(g,u*1.712,.052,v*.69,.58,.514,.441)
  }
  k.box(g,theme.deep,0,.514,0,4.287,.605,1.89,.211,2)
  k.box(g,theme.base,0,1.078,-.756,4.208,1.77,.456,.226,2).rotation.x=-.11
  for(let j=-1;j<=1;j++){
    k.box(g,theme.mid,j*1.235,.834,.139,1.254,.442,1.546,.18,2)
    k.box(g,theme.mid,j*1.235,1.407,-.491,1.263,1.127,.439,.209,2).rotation.x=-.13
    for(let side of [-1,1])k.oval(g,theme.base,1.238*j+.206*side,1.494,-.269,.049,.052,.038)
  }
  for(const u of [-1,1]){
    k.box(g,theme.base,u*1.958,.955,.01,.54,.894,1.971,.197,2)
    k.box(g,theme.mid,u*1.958,1.396,.01,.556,.168,1.79,.079)
    const cushion=k.box(g,u===1?theme.pop:theme.pillow,u*1.268,1.411,-.057,.838,.818,.358,.162,3)
    cushion.rotation.set(-.29,u*-.23,u*-.25)
  }
  return g
}
export function cat(k,p,x,y,z,s=1){
  const g=group(p,x,y,z,.165)
  g.scale.setScalar(s)
  k.shade(g,0,.023,0,1.783,1.13,.52)
  const fur=0xe88d41,white=chalk
  const belly=k.oval(g,fur,.094,.274,-.017,.55,.299,.43,20)
  k.animate(belly,t=>belly.scale.y=.298+.018*Math.sin(t*2.2))
  k.oval(g,white,.009,.177,.167,.491,.176,.297)
  const face=group(g,-.362,.351,.127,.134)
  k.oval(face,fur,0,0,0,.346,.297,.309,20)
  for(let d of [-1,1]){
    const ear=group(face,d*.228,.253,-.028)
    ear.rotation.z=-.36*d
    k.tube(ear,fur,0,.057,0,.022,.248,.152,9)
    k.tube(ear,pink,0,.067,.046,.018,.164,.088,9)
    k.oval(face,white,d*.063,-.088,.274,.088,.064,.044)
    k.bend(face,ink,.012,[d*.063,.044,.301],[d*.127,.02,.288],[d*.188,.039,.256])
    k.oval(face,white,d*.101,-.221,.209,.094,.069,.107)
  }
  k.oval(face,ink,0,-.052,.314,.035,.024,.016)
  for(let a of [-1,0,1])k.oval(face,0xb4592f,a*.085,.186,.209,.023,.064,.02)
  const tail=group(g,.47,.205,-.1)
  k.bend(tail,fur,.087,[0,0,0],[.236,.058,.097],[.172,0,.44],[-.302,-.046,.62])
  k.oval(tail,white,-.304,-.046,.608,.119,.094,.088)
  k.animate(tail,t=>tail.rotation.y=.115*Math.sin(.946*t))
  return g
}
