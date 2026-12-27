import {pi,tau,group,wood,cocoa,walnut,honey,ash,cream,chalk,gold,teal,ink,red} from './kit.js'

export function shell(k,wall=k.theme.wall){
  const {scene,theme,night,box,shade,rand}=k
  const floor=group(scene)
  shade(floor,0,-.86,.2,18,11,.45,night?0x060b14:0x684535)
  shade(floor,0,-.82,0,14.7,9.3,.32)
  box(floor,cocoa,0,-.42,0,11.68,.61,7.7,.21,2)
  box(floor,honey,0,-.268,0,11.74,.11,7.76,.05)
  box(floor,wood,0,-.13,0,11.69,.24,7.72,.07)
  const boards=[0xdaa065,0xe8b073,0xe3ac68,0xedb378,0xe4a866]
  for(let i=0;i<15;i++){
    let x=-5.67
    const z=-3.5+.5*i
    while(x<5.66){
      let l=x===-5.67?1.3+(i%3)*1.18:3.8+rand()*.7
      if(x+l>4.91)l=5.67-x
      box(floor,boards[(rand()*boards.length)|0],x+l/2,-.046,z,l-.012,.092,.49,.012)
      if(rand()<.36)box(floor,0xd29456,x+l*.5,.0004,z+.13,l*.3,.002,.007,0)
      x+=l
    }
  }
  box(floor,0xbd723e,0,-.073,3.79,11.5,.16,.16)
  box(floor,0xbd723e,5.73,-.073,0,.18,.16,7.62)
  const rear=group(scene,0,0,-3.62),left=group(scene,-5.58,0,0,pi/2)
  for(const [p,w] of [[rear,11.4],[left,7.47]]){
    box(p,wall,0,2.29,0,w,4.62,.24,.06)
    box(p,theme.base,0,.59,.143,w,1.18,.11)
    for(let x=-w/2+.35;x<w/2-.12;x+=.71)box(p,theme.deep,x,.58,.201,.038,1.1,.03,0)
    box(p,theme.deep,0,.11,.225,w,.22,.175)
    box(p,cocoa,0,1.14,.226,w,.115,.16)
    box(p,honey,0,1.235,.25,w,.093,.225)
    box(p,ash,0,4.31,.12,w,.157,.14)
    box(p,wood,0,4.51,.048,w+.1,.22,.42,.055)
    for(const s of [-1,1]){
      box(p,wood,s*(w/2-.045),2.28,.05,.21,4.6,.36,.06)
      box(p,honey,s*(w/2-.045),2.28,.224,.096,4.56,.048)
    }
    // Contact shadows at the floor and edge of each wall.
    shade(p,0,.001,.23,w*.99,1.04,.38)
    const seam=shade(p,0,.64,.32,w*.99,1.3,.31)
    seam.rotation.x=0
  }
  return {rear:group(rear,0,0,.145),left:group(left,0,0,.145)}
}

function circle(g,x,y,r,c){
  g.fillStyle=c;g.beginPath();g.arc(x,y,r,0,tau);g.fill()
}
export function print(k,width=768,height=448,kind='sea',night=k.night){
  return k.texture(width,height,(g,w,h)=>{
    if(kind==='pot'){
      g.fillStyle='#ffecc5';g.fillRect(0,0,w,h)
      circle(g,w*.665,h*.277,59,'#ffc25a')
      g.beginPath();g.ellipse(.5*w,.888*h,.3*w,.055*h,0,0,tau);g.fillStyle='#e5ba75';g.fill()
      for(let i=0;i<6;i++){
        const a=i/5-.5,tipX=w*(.5+.64*a),tipY=h*(.124+.58*Math.abs(a))
        g.strokeStyle='#417852';g.lineWidth=7
        g.beginPath();g.moveTo(.5*w,.7*h);g.quadraticCurveTo(.5*w,.437*h,tipX,tipY);g.stroke()
        g.beginPath();g.ellipse(tipX,tipY,.051*w,.13*h,a*2.427,0,tau)
        g.fillStyle=i%2===0?'#46866a':'#78b66f';g.fill()
      }
      g.fillStyle='#dd6441';g.beginPath();g.moveTo(.29*w,.548*h);g.lineTo(.71*w,.548*h)
      g.lineTo(.634*w,.893*h);g.lineTo(.366*w,.893*h);g.fill()
      g.fillStyle='#aa4435';g.fillRect(w*.276,.527*h,.447*w,.072*h)
      for(let i=0;i<4;i++)circle(g,w*(.398+.069*i),h*.739,.018*w,'#ffd481')
      return
    }
    const bg=g.createLinearGradient(0,0,0,h)
    bg.addColorStop(0,night?'#213066':kind==='sunset'?'#f68773':'#67c9e4')
    bg.addColorStop(.7,night?'#6799c8':kind==='sunset'?'#ffce8d':'#ffedbc')
    bg.addColorStop(1,night?'#a0cde0':'#ffefca')
    g.fillStyle=bg;g.fillRect(0,0,w,h)
    const r=Math.min(w,h)
    if(kind!=='hills')circle(g,w*.68,h*.29,r*.147,night?'#ffffe0':'#fffcc2')
    if(night){
      if(kind!=='hills')circle(g,w*.633,h*.243,r*.13,'#384d85')
      for(let i=0;i<86;i++)circle(g,w*k.rand(),h*.61*k.rand(),.65+k.rand()*2.4,'#fffdd7')
    }else{
      for(const [x,y] of [[.05,.15],[.41,.34],[.90,.2]]){
        g.fillStyle='#ffffffaa'
        g.beginPath();g.ellipse(w*x,h*y,r*.22,r*.034,0,0,tau);g.fill()
        circle(g,w*x-r*.05,h*y-.035*r,r*.055,'#ffffffaa')
      }
    }
    for(let i=0;i<3;i++){
      g.fillStyle=(night?['#5d7c9b','#466d87','#27506e']:['#91bbaa','#539884','#367469'])[i]
      g.beginPath();g.moveTo(0,h)
      for(let j=0;j<=160;j++){
        let t=j/160
        const y=.48+.078*i+.089*Math.sin(9*t+2.5*i)+.061*Math.cos(19*t-2*i)+.04*Math.cos(6*t)
        g.lineTo(w*t,h*y)
      }
      g.lineTo(w,h);g.fill()
    }
    if(kind==='hills'||kind==='ridge'){
      for(let i=0;i<15;i++){
        const x=w*i/14,y=h*(.915+.065*Math.sin(i*.86)),height=h*(.198+.193*Math.sin(i*.66)**2)
        for(let j=0;j<3;j++){
          const base=y-height*j*.24,s=.099-.019*j
          g.fillStyle=night?['#1f3c58','#235071','#34638a'][j]:['#1d6654','#338160','#5dae67'][j]
          g.beginPath();g.moveTo(x,base-height*.62);g.lineTo(x+w*s,base);g.lineTo(x-w*s,base);g.fill()
        }
      }
      return
    }
    g.fillStyle=night?'#38839d':'#43bebb';g.fillRect(0,.65*h,w,.35*h)
    for(let i=0;i<45;i++){
      g.fillStyle=i%3?'#fff4d063':'#245c793b'
      g.fillRect(k.rand()*w,h*(.66+k.rand()*.34),w*.083*k.rand(),h*.007)
    }
    const boat=kind==='sunset'?.6:.27
    g.save();g.translate(w*boat,h*.836)
    g.fillStyle='#673927';g.fillRect(-.125*r,0,.25*r,.034*r);g.fillRect(0,-.27*r,.008*r,.27*r)
    g.fillStyle=night?'#e8edf6':'#fff4d4';g.beginPath()
    g.moveTo(.015*r,-.26*r);g.lineTo(.122*r,-.018*r);g.lineTo(.015*r,-.018*r);g.fill()
    g.fillStyle='#f57647';g.beginPath()
    g.moveTo(-.012*r,-.19*r);g.lineTo(-.105*r,-.018*r);g.lineTo(-.012*r,-.018*r);g.fill();g.restore()
    for(let j=0;j<5;j++)circle(g,(.82+.07*j)*w,h*(.95-.05*(j%2)),r*.15,night?'#17566d':'#50955f')
  })
}
export function windowBay(k,p,x,y,w,h,{curtains=true,view='sea'}={}){
  const {theme,box,oval,plane,lamp,night}=k
  const g=group(p,x,y,.007)
  box(g,wood,0,0,.079,w+.3,h+.32,.15,.075)
  box(g,cream,0,0,.157,w+.155,h+.17,.09)
  const pane=plane(g,print(k,Math.round(416*w/h),416,view),0,0,.208,w,h,false,true)
  pane.material.depthWrite=true;pane.material.transparent=false
  for(const v of [-1,1])box(g,cream,v*w*.272,0,.245,.054,h,.074)
  box(g,cream,0,h*.22,.24,w,.052,.08)
  box(g,walnut,0,-h/2-.105,.215,w+.55,.17,.46)
  box(g,honey,0,-h/2-.048,.244,w+.58,.067,.5)
  if(curtains){
    box(g,cocoa,0,h/2+.295,.343,w+.9,.069,.066)
    for(const s of [-1,1]){
      oval(g,gold,s*(w/2+.45),h/2+.295,.343,.084)
      for(let j=0;j<4;j++){
        const xCur=s*(w/2+.21-.14*j)
        const cloth=box(g,j%2===0?theme.base:theme.mid,xCur,.01,.322+j%2*.061,.207,h+.51,.154,.074)
        cloth.rotation.z=-s*j*.0125
        oval(g,theme.deep,xCur,h/2+.294,.347,.046,.088,.051)
      }
      box(g,theme.pillow,s*w/2,-h*.22,.485,.705,.139,.084)
    }
  }
  if(!night)lamp(g,0,.405,.79,1.42,4.8,3.55,0xffecba)
  return g
}
export function framed(k,p,x,y,w,h,style='sunset'){
  const g=group(p,x,y,.08)
  k.box(g,cocoa,0,0,0,w+.13,h+.13,.115)
  k.box(g,0xfff8d9,0,0,.064,w+.033,h+.033,.059)
  k.plane(g,print(k,416,312,style,false),0,0,.096,w-.132,h-.132)
  return g
}
export function clock(k,p,x,y,r=.549){
  const g=group(p,x,y,.132)
  k.tube(g,cocoa,0,0,0,r,.17,r,42).rotation.x=pi/2
  k.tube(g,cream,0,0,.092,r*.89,.042,r*.89,42).rotation.x=pi/2
  k.ring(g,honey,0,0,.111,r*.94,.036)
  for(let j=0;j<12;j++){
    const a=j*pi/6
    k.box(g,walnut,Math.sin(a)*r*.731,Math.cos(a)*r*.731,.123,.026,j%3?.058:.104,.022,0).rotation.z=-a
  }
  const now=new Date(),seconds=now.getSeconds()+now.getMilliseconds()/1000
  let opened=null
  for(const [time,len,w] of [[(now.getHours()+now.getMinutes()/60)*pi/6,.43,.056],[now.getMinutes()*pi/30,.615,.041]]){
    k.rod(g,ink,[0,0,.148],[r*len*Math.sin(time),r*len*Math.cos(time),.148],w/2)
  }
  const hand=group(g,0,0,.176)
  k.box(hand,red,0,r*.31,0,.017,r*.73,.017,0)
  k.oval(g,red,0,0,.205,.057)
  k.animate(hand,t=>{opened??=t;hand.rotation.z=-tau*(seconds+t-opened)/60})
  return g
}
export function rug(k,x,z,r,d=1){
  const g=group(k.scene,x,.016,z)
  g.scale.z=d
  k.tube(g,k.theme.deep,0,0,0,r,.03,r,72)
  k.ring(g,k.theme.mid,0,.018,0,r-.069,.04,true,72)
  k.ring(g,cream,0,.018,0,r-.189,.037,true,72)
  k.ring(g,k.theme.mid,0,.018,0,r-.49,.022,true,72)
  for(let j=0;j<42;j++){
    const t=j*tau/42
    k.box(g,j%2?ash:cream,Math.sin(t)*(r-.338),.024,Math.cos(t)*(r-.338),.084,.022,.123,0).rotation.y=t+.52
  }
  k.tube(g,k.theme.base,0,.022,0,r-.531,.014,r-.531,64)
  return g
}
export function motes(k){
  const light=k.mat(k.night?0xffd573:0xfff3cc,false)
  for(let j=0;j<13;j++){
    const x=k.rand()*8-4,y=k.rand()*2.8+.7,z=k.rand()*5-2.5
    const b=k.oval(k.scene,light,x,y,z,.013+.009*k.rand(),.018,.016,7)
    k.animate(b,t=>{b.position.x=x+.1*Math.cos(t*.35+j);b.position.y=y+.18*Math.sin(t*.55+2*j)})
  }
}
