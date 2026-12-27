import {group,pi,tau,wood,cocoa,walnut,ash,honey,chalk,cream,gold,teal,navy,ink,red,leaf,blue,pink} from './kit.js'
import {windowBay,shell,framed,clock,rug} from './architecture.js'
import {sofa,cat,table,books,bookcase,cup,desk,folio,greenery,lampStand,planter,stool,writerLamp} from './furniture.js'

function mail(k,p,x,y,z,size=1){
  const g=group(p,x,y,z)
  g.scale.setScalar(size)
  k.shade(g,0,0,0,1.016,.615)
  k.box(g,wood,0,.112,0,.935,.224,.512)
  for(let j=0;j<3;j++){
    const env=group(g,0,.439+.116*j,-.123*j,-.069+j*.079)
    env.rotation.x=-.212
    k.box(env,j===0?chalk:j===1?honey:blue,0,0,0,.812,.51,.038,.018)
    k.rod(env,honey,[-.39,.209,.021],[0,-.05,.021],.011)
    k.rod(env,honey,[.39,.209,.021],[0,-.05,.021],.011)
    k.oval(env,red,0,-.046,.025,.084,.084,.033)
  }
  k.box(g,0xb6693a,0,.164,.152,.936,.341,.141)
  k.box(g,gold,0,.173,.239,.357,.122,.026)
  return g
}

function globe(k,p,x,y,z,s=1){
  const g=group(p,x,y,z)
  g.scale.setScalar(s)
  k.shade(g,0,0,0,1.4,.963)
  k.tube(g,cocoa,0,.073,0,.357,.126,.446)
  k.tube(g,0xdd9b42,0,.201,0,.099,.173,.176)
  const frame=group(g,0,.878,0,.364)
  frame.rotation.z=-.36
  k.ring(frame,gold,0,0,0,.617,.029)
  k.rod(frame,0x984c2e,[0,-.62,0],[0,.714,0],.037)
  const earth=group(frame)
  k.oval(earth,0x5ca0b8,0,0,0,.556,.556,.556,28)
  for(let j=0;j<29;j++){
    const a=2.93*j+j*.012,b=k.rand()*2.764-1.381
    const plate=group(earth,0,0,0,a)
    const line=group(plate)
    line.rotation.x=b
    const r=.108+.119*k.rand()
    k.oval(line,j%2?0xd6cd73:0x91bf7a,0,0,.529,r,.733*r,.047,10)
  }
  for(let j=-1;j<=1;j++)k.ring(frame,0xaad3bc,0,j*.201,0,j===0?.559:.519,.008,true)
  k.animate(earth,t=>earth.rotation.y=t*.121)
  return g
}

function postTable(k,p,x,z,yaw){
  const t=desk(k,p,x,z,2.09,1.12,1.16,yaw)
  mail(k,t,-.232,1.171,.07,1.162)
  greenery(k,t,.694,1.171,-.158,.452,teal)
  return t
}

export function home(k){
  const {scene,theme,mark}=k,{left,rear}=shell(k)
  windowBay(k,rear,1.326,2.968,4.482,1.824)
  clock(k,rear,-2.29,3.312,.538)
  framed(k,rear,-4.02,2.956,1.64,1.34,'ridge')
  framed(k,left,-1.509,2.973,2.394,1.69,'pot')
  const side=bookcase(k,left,1.467,.528,2.71,2.47,3)
  planter(k,side,.914,2.595,.064,.763)
  greenery(k,side,-.678,2.595,.024,.719,cream)
  const counter=desk(k,scene,-3.326,-2.716,2.62,1.079,1.276)
  books(k,counter,-.607,1.287,.027,.871)
  globe(k,counter,.41,1.287,0,.803)
  const lamp=lampStand(k,scene,-1.423,0,-2.645,1.078)
  lamp.rotation.y=.49
  if(k.opts.artifacts>0){
    const trophy=award(k,side,.123,2.599,.031,.666)
    trophy.userData.action='decor'
  }
  greenery(k,scene,4.489,0,-2.322,1.438,0xe87c45)
  rug(k,.484,.631,2.543,.871)
  const couch=sofa(k,scene,1.247,-1.969)
  cat(k,couch,.067,1.048,.312,.911)
  mark(couch,'decor','换布置',0,2.262,-.068)
  const tea=table(k,scene,.712,.668,1.166,.777)
  cup(k,tea,.473,.784,.155,.87)
  books(k,tea,-.383,.781,-.031,.916,2)
  const work=desk(k,scene,-3.304,1.274,3.065,1.521,1.173,.22)
  writerLamp(k,work,-1.065,1.186,-.343,.886)
  folio(k,work,.024,1.184,.061,.812,-.119)
  cup(k,work,1.109,1.184,-.252,.855)
  stool(k,work,.176,1.135,.893,theme.pop)
  mark(work,'diary','写日记',-.321,2.012,.018)
  const post=postTable(k,scene,4.107,1.735,-.228)
  mark(post,'tasks','看委托',-.217,2.455,.096)
  greenery(k,scene,-4.69,0,2.777,.809,honey,true)
  for(let j=0;j<Math.min(3,k.opts.plants||0);j++)greenery(k,rear,-.126+j*.653,2.046,.274,.389,j%2?red:teal,j===1)
}

function ladder(k,x,z,r=1){
  const g=group(k.scene,x,0,z)
  g.scale.setScalar(r)
  k.shade(g,0,.005,.948,1.503,.662,.399)
  for(const s of [-1,1]){
    k.rod(g,0xa4572b,[s*.422,.038,1.017],[s*.422,3.572,0],.061)
    k.oval(g,gold,s*.422,3.572,0,.086)
  }
  for(let j=0;j<8;j++){
    const rung=k.box(g,ash,0,.246+j*.416,1.017-(.209+j*.416)*.286,.898,.087,.186,.031)
    rung.rotation.x=-.061
  }
}
function award(k,p,x,y,z,s=1,hue=gold){
  const g=group(p,x,y,z)
  g.scale.setScalar(s)
  k.tube(g,cocoa,0,.083,0,.32,.137,.353)
  k.tube(g,hue,0,.243,0,.091,.213,.204)
  k.tube(g,hue,0,.568,0,.33,.467,.149)
  for(const i of [-1,1])k.ring(g,hue,.293*i,.629,0,.155,.031)
  k.ring(g,0xffdd86,0,.803,0,.346,.043,true)
  k.oval(g,0xdd7d2a,0,.799,0,.318,.031,.318)
  k.oval(g,chalk,0,.584,.253,.091,.091,.028)
  return g
}

export function library(k){
  const {scene,mark,theme}=k,{left,rear}=shell(k,0xffddac)
  windowBay(k,rear,.162,2.864,2.433,2.371,{curtains:false})
  const margin=bookcase(k,rear,-3.119,.516,3.549,3.872,4)
  const second=bookcase(k,rear,3.384,.516,3.264,3.872,4)
  const wing=bookcase(k,left,.032,.497,4.914,3.493,4)
  planter(k,wing,1.947,3.611,.148,.529)
  planter(k,wing,-1.836,3.611,.148,.571)
  clock(k,left,-3.018,2.86,.455)
  mark(margin,'library','查馆藏',-.331,3.542,.577)
  wing.userData.action=second.userData.action='library'
  ladder(k,-3.442,-2.391,.976)
  const nook=sofa(k,scene,.139,-2.494,.589)
  cat(k,nook,0,1.042,.2,.95)
  lampStand(k,scene,-1.682,0,-1.563,.923)
  greenery(k,scene,1.806,0,-1.736,.883,cream)
  rug(k,-.154,.734,2.681,.869)
  const t=table(k,scene,-.131,.609,1.83,1.09)
  folio(k,t,-.035,1.106,.354,1.038,-.126)
  cup(k,t,1.171,1.106,.349,.765)
  writerLamp(k,t,.532,1.106,-.776,1.15)
  books(k,t,-.961,1.106,-.605,.953,4)
  mark(t,'compose','发起委托',0,1.817,.615)
  for(const [x,z,c] of [[-2.497,.533,theme.pillow],[1.897,1.58,theme.pop],[-.346,2.722,theme.mid]])stool(k,scene,x,z,.923,c)
  const exhibit=desk(k,scene,4.046,.241,2.44,1.196,1.407,-.394)
  globe(k,exhibit,-.439,1.416,0,.851)
  if(k.opts.artifacts)award(k,exhibit,.583,1.41,.063,.855)
  else books(k,exhibit,.562,1.421,.116,.783,3)
  mark(exhibit,'exhibits','看成果',0,3.036,0)
  for(let i=1;i<Math.min(5,k.opts.artifacts||0);i++)award(k,rear,-.814+i*.385,1.674,.299,.464,i%2?gold:ash)
  greenery(k,scene,4.498,0,2.672,1.01,red,true)
  greenery(k,scene,-4.666,0,2.623,.837,teal)
  books(k,scene,-3.668,.023,2.773,.927,4)
}

function pinboard(k,p,x,y,w,h){
  const g=group(p,x,y,.112)
  k.box(g,cocoa,0,0,0,w,h,.155,.093)
  k.box(g,0xca8349,0,0,.082,w-.159,h-.159,.084,.041)
  for(let i=0;i<6;i++){
    const paper=group(g,(i%3-1)*w*.291,(i<3?1:-1)*h*.205,.131)
    paper.rotation.z=(k.rand()-.5)*.255
    k.box(paper,[cream,0xa6ccbd,chalk,gold,pink,chalk][i],0,0,.012,w*.234,h*.318,.033)
    for(let j=0;j<3;j++)k.box(paper,wood,-w*.021,h*(.045-j*.069),.032,w*(j===2?.096:.143),.022,.009,0)
    k.oval(paper,i%2?red:teal,0,h*.116,.063,.048)
  }
  return g
}
function brushpot(k,p,x,y,z,s=1){
  const g=group(p,x,y,z)
  g.scale.setScalar(s)
  k.shade(g,0,0,0,.68,.6)
  k.tube(g,k.theme.pop,0,.246,0,.226,.492,.197)
  k.ring(g,cream,0,.48,0,.223,.022,true)
  k.tube(g,wood,0,.49,0,.196,.011)
  for(let i=0;i<6;i++){
    const line=group(g,0,.456,0,i*2.39)
    line.rotation.z=-.207-.24*k.rand()
    const h=.432+.243*k.rand(),c=[teal,navy,red,gold,cocoa,pink][i]
    k.tube(line,c,.126,h*.446,0,.026,h+.116)
    k.tube(line,cream,.126,h+.039,0,.042,.157)
    k.oval(line,c,.126,h+.184,0,.059,.104,.062)
  }
  return g
}
function easel(k,p,x,z,yaw=0,s=1){
  const g=group(p,x,0,z,yaw)
  g.scale.setScalar(s)
  k.shade(g,0,0,0,3.652,1.647)
  k.rod(g,walnut,[0,0,-.882],[0,3.164,0],.072)
  const face=group(g,0,.035,.241)
  face.rotation.x=-.129
  for(let d of [-1,1]){
    k.rod(face,wood,[d*.891,0,0],[d*.305,3.295,0],.087)
    k.oval(face,gold,d*.648,1.106,.077,.056)
  }
  k.box(face,wood,0,1.88,0,.171,3.726,.149,.042)
  k.box(face,ash,0,1.104,.132,2.625,.157,.457,.026)
  k.box(face,honey,0,3.388,.092,.551,.186,.321)
  k.oval(face,walnut,0,3.388,.264,.043)
  framed(k,face,0,2.232,2.419,1.922,'sunset')
  return g
}
function display(k,p,x,z,yaw=0){
  const g=desk(k,p,x,z,2.277,1.17,1.152,yaw)
  framed(k,g,.342,1.768,1.139,.975,'sea').rotation.x=-.21
  if(k.opts.artifacts>0)award(k,g,-.529,1.166,.188)
  else greenery(k,g,-.658,1.16,.012,.467)
  return g
}

export function studio(k){
  const {scene,theme,mark}=k,{left,rear}=shell(k,0xffd5c1)
  windowBay(k,rear,2.176,2.826,4.663,2.121,{view:'ridge'})
  const board=pinboard(k,rear,-2.686,2.846,3.266,2.112)
  mark(board,'meet','看想法',.073,1.225,.194)
  const cabinet=bookcase(k,left,.797,.51,3.501,2.373,3)
  greenery(k,cabinet,1.218,2.501,.131,.703,teal)
  for(let i=0;i<5;i++)k.tube(cabinet,[red,chalk,teal,navy,gold][i],-1.368+i*.375,2.753,0,.154,.528)
  framed(k,left,-2.286,2.858,1.767,1.469,'pot')
  const l=desk(k,scene,-2.271,-2.74,3.623,1.108,1.297)
  brushpot(k,l,-1.301,1.305,.04)
  books(k,l,-.41,1.301,0,.842,2)
  cup(k,l,.436,1.301,0,.752)
  writerLamp(k,l,1.222,1.301,.015,.957)
  greenery(k,scene,4.641,0,-2.364,1.296,teal,true)
  rug(k,.138,.497,2.689,.823)
  const art=easel(k,scene,-.348,-.137,.373,1.087)
  mark(art,'compose','开新稿',0,3.802,.067)
  const kickstand=stool(k,scene,.782,1.896,1.036,theme.pillow)
  const paint=desk(k,scene,-2.737,1.668,2.467,1.353,1.056,.046)
  k.oval(paint,cream,.047,1.135,.021,.784,.067,.526)
  for(let j=0;j<7;j++){
    let a=j*.71
    k.oval(paint,[red,blue,teal,leaf,gold,pink,navy][j],.519*Math.cos(a),1.202,.342*Math.sin(a),.106,.029,.076)
  }
  k.oval(paint,wood,.324,1.198,-.208,.097,.025,.077)
  brushpot(k,paint,-.895,1.065,-.209,.852)
  k.rod(paint,navy,[-.116,1.232,.39],[.469,1.235,-.432],.031)
  paint.userData.action='compose'
  const stand=display(k,scene,3.783,.632,-.389)
  mark(stand,'exhibits','看作品',.244,2.628,0)
  greenery(k,scene,2.674,0,-2.691,.743,gold)
  books(k,scene,3.77,.017,2.273,1.001,3)
  lampStand(k,scene,-4.668,0,2.66,.954)
  kickstand.userData.action='compose'
}

function cabinet(k,p,x,z,w,h,cols,rows,paint){
  const g=group(p,x,0,z)
  k.shade(g,0,.004,0,w*1.4,1.664)
  k.box(g,cocoa,0,h/2,0,w,h,.754,.06)
  k.box(g,wood,0,h-.052,0,w+.141,.171,.943,.067)
  k.box(g,honey,0,h+.017,0,w+.163,.076,.944,.027)
  const u=(w-.167)/cols,v=(h-.321)/rows
  for(let ix=0;ix<cols;ix++)for(let iy=0;iy<rows;iy++){
    const shift=iy===rows-2&&ix===1?.18:0
    const drawer=group(g,(ix-(cols-1)/2)*u,.144+(iy+.5)*v,.348+shift)
    k.box(drawer,paint||((ix+iy)%3===0?0xaf612e:0xc5783d),0,0,-.071,u-.051,v-.042,.479,.027)
    k.box(drawer,cocoa,0,v*.116,.174,u*.556,v*.284,.034,.013)
    k.box(drawer,0xffdb99,0,v*.116,.193,u*.456,v*.163,.015,0)
    k.box(drawer,0x79462a,0,v*.116,.211,u*.226,.018,.009,0)
    k.box(drawer,gold,0,-v*.204,.214,u*.269,.056,.121)
  }
  return g
}

function parcel(k,p,x,y,z,s=1,a=0){
  const g=group(p,x,y,z,a);g.scale.setScalar(s)
  k.shade(g,0,0,0,1.764,1.252)
  k.box(g,0xc07e44,0,.329,0,1.174,.651,.852,.056)
  k.box(g,0xe9af66,0,.618,0,1.191,.145,.889)
  k.box(g,cream,0,.35,0,.084,.716,.912,.008)
  k.box(g,cream,0,.35,0,1.199,.716,.086,.008)
  k.box(g,chalk,.301,.701,.174,.289,.009,.156,0)
  k.oval(g,red,-.291,.698,.126,.106,.022,.106)
  return g
}

function typewriter(k,p,x,y,z){
  const g=group(p,x,y,z)
  k.shade(g,0,0,0,2.3,1.638,.43)
  k.box(g,navy,0,.186,0,1.497,.312,1.052,.135,2)
  k.box(g,k.theme.mid,0,.387,-.289,1.582,.489,.595,.13,2)
  k.rod(g,ink,[-.842,.626,-.328],[.842,.626,-.328],.101)
  k.box(g,chalk,0,.997,-.353,1.017,.736,.024).rotation.x=-.128
  for(let j=0;j<5;j++){
    k.box(g,navy,-.063,.803+j*.102,-.296-j*.014,j===3?.356:.712,.024,.028,0)
  }
  for(let j=0;j<3;j++)for(let b=0;b<9;b++){
    const key=k.tube(g,b===7&&j===1?gold:cream,(b-4)*.143,.342+.048*j,.386-j*.148,.058,.117)
    if(b===7&&j===1)k.animate(key,t=>key.position.y=.389-.054*Math.max(0,Math.sin(t*3.4))**5)
  }
  return g
}

export function archive(k){
  const {scene,mark,theme}=k,{left,rear}=shell(k,0xf2e0b7)
  windowBay(k,rear,.738,2.936,2.953,2.023,{curtains:false})
  framed(k,left,-2.105,2.981,1.868,1.635,'pot')
  clock(k,rear,3.957,3.304,.661)
  const filing=cabinet(k,rear,-3.267,.519,3.301,3.716,3,5)
  mark(filing,'history','查往来',0,3.613,.439)
  const filing2=cabinet(k,left,.885,.499,3.895,3.202,4,4,k.theme.base)
  filing2.userData.action='history'
  planter(k,filing2,-1.379,3.269,.101,.784)
  books(k,filing2,.717,3.27,.019,.826,3)
  const storage=cabinet(k,rear,2.239,.585,5.589,1.493,5,2)
  storage.userData.action='history'
  globe(k,storage,.521,1.56,0,.914)
  parcel(k,storage,-1.89,1.558,0,.88,-.13)
  mail(k,storage,-.701,1.554,.09,.84)
  greenery(k,storage,1.907,1.562,0,.867,cream)
  rug(k,-.422,.676,2.413,.826)
  const office=desk(k,scene,-.747,.358,3.725,1.794,1.23,.147)
  typewriter(k,office,0,1.239,.035)
  books(k,office,-1.308,1.243,.219,.828,3)
  writerLamp(k,office,1.202,1.249,-.346)
  mark(office,'timeline','翻记录',.21,2.738,-.073)
  stool(k,scene,-.344,2.115,.968,theme.pop)
  lampStand(k,scene,-4.841,0,2.827,.982)
  const courier=postTable(k,scene,3.642,1.146,-.314)
  mark(courier,'team','找成员',-.042,2.364,.096)
  parcel(k,scene,4.613,.024,-.876,1.217,.191)
  parcel(k,scene,4.428,.867,-.861,.829,-.181)
  parcel(k,scene,3.452,.031,-.775,.778)
  greenery(k,scene,4.392,0,2.645,.816,teal,true)
}

function cog(k,p,x,y,z,r,speed){
  const g=group(p,x,y,z)
  k.ring(g,gold,0,0,0,r*.809,r*.133)
  k.tube(g,honey,0,0,0,r*.273,.091).rotation.x=pi/2
  k.tube(g,navy,0,0,0,r*.089,.11).rotation.x=pi/2
  for(let i=0;i<12;i++){
    const a=i*tau/12
    k.box(g,gold,r*Math.sin(a)*.96,r*Math.cos(a)*.96,0,r*.231,r*.238,.117,.014).rotation.z=-a
    if(i%4===0)k.box(g,honey,0,0,0,r*.126,r*1.571,.069,.014).rotation.z=-a
  }
  k.animate(g,t=>g.rotation.z=t*speed)
  return g
}
function displayTerminal(k,p,x,y,z,s=1,tilt=.044){
  const g=group(p,x,y,z)
  g.scale.setScalar(s)
  k.box(g,navy,0,.071,0,.752,.118,.463)
  k.box(g,cocoa,0,.454,0,.178,.901,.109)
  const m=group(g,0,.966,0);m.rotation.x=-tilt
  k.box(m,ink,0,0,0,2.072,1.242,.161,.085,2)
  const ui=k.texture(640,360,(ctx,w,h)=>{
    ctx.fillStyle='#153447';ctx.fillRect(0,0,w,h)
    ctx.fillStyle='#315872';ctx.fillRect(0,0,w,46)
    for(let i=0;i<3;i++){
      ctx.fillStyle=['#ed8569','#ffcd62','#78bd9d'][i]
      ctx.beginPath();ctx.arc(29+i*29,23,8,0,tau);ctx.fill()
    }
    for(let j=0;j<8;j++){
      ctx.fillStyle=['#64e1cc','#ffc367','#8cbbe8'][j%3]
      ctx.fillRect(j%3===0?25:58,81+j*32,85+k.rand()*141,12)
    }
    ctx.translate(459,192)
    for(let i=0;i<3;i++){
      ctx.beginPath();ctx.ellipse(0,0,123,48,i*pi/3,0,tau)
      ctx.strokeStyle='#73d5ed';ctx.lineWidth=5;ctx.stroke()
    }
    ctx.beginPath();ctx.arc(0,0,15,0,tau);ctx.fillStyle='#ffdf74';ctx.fill()
  })
  k.plane(m,ui,0,0,.083,1.899,1.071,false,true)
  const cursor=k.box(m,k.mat(0x68e3fc,false),-.753,-.413,.103,.072,.038,.012,0)
  k.animate(cursor,t=>cursor.position.x=-.714+.198*Math.sin(.925*t))
  const keyboard=group(g,0,.002,.716)
  k.box(keyboard,navy,0,.066,0,1.312,.106,.431)
  for(let row=0;row<3;row++)for(let col=0;col<10;col++){
    k.box(keyboard,col===9&&row===2?red:cream,col*.119-.528,.134,row*.127-.131,.103,.051,.102,.009)
  }
  return g
}
function prototype(k,p,x,y,z){
  const g=group(p,x,y,z,.231)
  const body=group(g,0,.459,0)
  k.box(body,0xf78744,0,.406,0,1.092,.825,.756,.221,3)
  k.box(body,0x1e3945,0,.398,.316,.915,.566,.243,.112,2)
  k.box(body,navy,0,-.253,0,.724,.517,.535,.15,2)
  k.oval(body,gold,0,-.129,.268,.092,.092,.032)
  k.rod(body,navy,[.228,.731,0],[.378,1.045,0],.024)
  k.oval(body,k.mat(0xffbf4a,false),.379,1.045,0,.106)
  for(const s of [-1,1]){
    k.oval(body,k.mat(0x8efbee,false),s*.19,.419,.448,.056,.097,.025)
    k.oval(body,cream,s*.523,.326,0,.112,.212,.216)
    k.oval(body,0xf78744,s*.491,-.22,0,.174,.295,.186).rotation.z=s*.369
    k.oval(body,navy,s*.197,-.503,.096,.179,.129,.201)
  }
  k.animate(body,t=>{
    body.position.y=.731+.082*Math.sin(1.48*t)
    body.rotation.y=.25*Math.sin(t*.535)
  })
  return g
}

export function workshop(k){
  const {scene,theme,mark}=k,{left,rear}=shell(k,0xb9d4d6)
  windowBay(k,rear,2.887,3.264,3.668,1.181,{curtains:false})
  const peg=group(rear,-2.299,2.921,.131)
  k.box(peg,wood,0,0,0,4.814,2.241,.172)
  k.box(peg,navy,0,0,.076,4.655,2.091,.141)
  for(let j=0;j<6;j++)for(let i=0;i<15;i++)k.oval(peg,0x486b79,(i-7)*.293,(j-2.5)*.303,.157,.029,.029,.016,6)
  cog(k,peg,-1.578,.121,.223,.509,-.189)
  cog(k,peg,-.795,-.36,.219,.367,.252)
  for(let i=0;i<4;i++){
    const g=group(peg,-.024+.577*i,.008,.21)
    g.rotation.z=-.148
    k.rod(g,0xc7cace,[0,-.389,0],[0,.69,0],.059)
    k.box(g,i%2?red:gold,0,-.421,0,.177,.597,.172,.081)
    if(i%2===0)k.ring(g,cream,0,.68,0,.115,.042)
    else k.box(g,cream,0,.632,0,.417,.19,.181)
  }
  mark(peg,'skills','找工具',.176,1.006,.21)
  const bench=desk(k,scene,-2.483,-2.441,4.727,1.479,1.32)
  bench.userData.action='skills'
  writerLamp(k,bench,-1.679,1.331,-.171,1.052)
  brushpot(k,bench,1.719,1.326,-.115,.921)
  for(let j=0;j<3;j++)k.tube(bench,[navy,k.theme.pop,gold][j],-.861+.537*j,1.514,0,.185,.376)
  const toolbox=cabinet(k,left,-.258,.647,3.608,1.536,3,2,red)
  toolbox.userData.action='skills'
  const drawer=cabinet(k,rear,2.824,.715,4.295,1.294,4,2,theme.base)
  displayTerminal(k,drawer,-.427,1.369,-.157,1.134)
  greenery(k,drawer,1.615,1.386,.062,.577,cream)
  mark(drawer,'tasks','查进度',-.553,3.348,.037)
  pinboard(k,left,-.367,2.906,3.494,1.816).userData.action='tasks'
  rug(k,.481,.948,2.466,.841)
  const table=desk(k,scene,.467,.644,4.024,2.036,1.229,.154)
  k.box(table,0x24616b,0,1.249,0,3.398,.034,1.628)
  for(let i=-8;i<=8;i++)k.box(table,0x529799,i*.19,1.269,0,.011,.006,1.584,0)
  for(let i=-4;i<=4;i++)k.box(table,0x529799,0,1.27,i*.19,3.348,.006,.011,0)
  prototype(k,table,.077,1.261,-.039)
  books(k,table,-1.127,1.283,.043,.876,2)
  cup(k,table,1.425,1.278,.266,.779)
  mark(table,'compose','做原型',.037,3.371,0)
  stool(k,scene,1.413,2.179,.887,gold)
  stool(k,scene,-1.707,1.991,.82,theme.pop)
  greenery(k,scene,4.708,.022,2.402,1.04,red)
  lampStand(k,scene,-4.671,0,2.814,1.095)
  parcel(k,scene,4.318,.031,.397,.942,.261)
  parcel(k,scene,4.384,.711,.398,.773,-.043)
}

function pond(k,p,x,z){
  const g=group(p,x,.035,z)
  k.shade(g,0,.005,0,4.733,3.122)
  k.tube(g,0x965835,0,.306,0,1.486,.576,1.24,36)
  k.ring(g,cocoa,0,.226,0,1.366,.074,true)
  k.ring(g,ash,0,.603,0,1.454,.105,true)
  k.tube(g,0x3ebcaf,0,.569,0,1.375,.094,1.375,64)
  for(let j=0;j<21;j++){
    const a=tau*j/21
    k.rod(g,0xcc7d43,[1.277*Math.sin(a),.061,1.277*Math.cos(a)],[1.483*Math.sin(a),.562,1.483*Math.cos(a)],.023)
  }
  for(let i=0;i<3;i++){
    const d=i*.619-2.04,v=group(g,.921*Math.cos(d),.633,.921*Math.sin(d))
    k.oval(v,i%2?leaf:0x67b559,0,0,0,.352,.028,.266)
    if(i!==1)for(let j=0;j<7;j++){
      const a=j*tau/7
      k.oval(v,j%2?0xffb4b4:0xff808c,Math.cos(a)*.097,.049,Math.sin(a)*.097,.106,.079,.075)
    }
    if(i!==1)k.oval(v,gold,0,.111,0,.079)
  }
  for(let j=0;j<2;j++){
    const arc=group(g,0,.637,0)
    const koi=group(arc,.392+.374*j,0,0,pi)
    k.oval(koi,chalk,0,0,0,.095,.042,.249)
    k.oval(koi,red,0,.033,.137,.071,.022,.087)
    k.oval(koi,red,0,.033,-.058,.087,.021,.07)
    for(const s of [-1,1])k.oval(koi,0xfba865,.047*s,.006,-.287,.04,.013,.119).rotation.y=-s*.417
    k.animate(arc,t=>arc.rotation.y=t*(j===0?.625:.47)+j*pi)
  }
  return g
}
function wateringCan(k,p,x,y,z,s=1){
  const g=group(p,x,y,z,-.252);g.scale.setScalar(s)
  k.shade(g,0,0,0,1.428,.932)
  k.tube(g,0x62b7a9,0,.356,0,.281,.707,.442)
  k.ring(g,cream,0,.68,0,.303,.028,true)
  k.ring(g,teal,-.397,.413,0,.318,.069)
  k.rod(g,0x62b7a9,[.198,.23,0],[.919,.806,0],.085,.165)
  k.rod(g,teal,[.899,.801,0],[1.02,.881,0],.175,.069)
  return g
}

export function garden(k){
  const {scene,mark,theme}=k,{left,rear}=shell(k,0xc4e6b5)
  windowBay(k,rear,.347,2.809,6.887,2.542,{curtains:false})
  windowBay(k,left,-.981,2.787,3.842,2.47,{curtains:false,view:'hills'})
  if(k.night){
    const lamps=group(rear,.386,4.183,.424)
    const wire=[]
    for(let j=-6;j<=6;j++){
      const x=j*.642,y=.409*(x*x/14.85-1)
      wire.push([x,y,0])
      if(j%2!==0){
        k.rod(lamps,walnut,[x,y,0],[x,y-.117,0],.019)
        k.oval(lamps,k.mat(0xffdf87,false),x,y-.186,0,.08,.11,.08)
        k.lamp(lamps,x,y-.19,0,Math.abs(j)===3?2.3:0,3.5,.846)
      }
    }
    k.bend(lamps,cocoa,.011,...wire)
  }
  const shelves=group(rear,-4.273,0,.36)
  for(const x of [-.591,.591])k.box(shelves,walnut,x,2.104,.06,.12,4.157,.126)
  for(let i=0;i<4;i++){
    const y=.549+.967*i
    k.box(shelves,wood,0,y,.253,1.69,.149,.727)
    greenery(k,shelves,-.386,y+.08,.216,.459,i%2?red:chalk,i===2)
    if(i===2)planter(k,shelves,.394,y+.086,.341)
    else greenery(k,shelves,.367,y+.082,.271,.408,gold)
  }
  const bench=desk(k,scene,.397,-2.811,6.788,1.061,1.216)
  for(let i=0;i<6;i++)greenery(k,bench,-2.815+i*1.137,1.228,.031,.62+.082*(i%3),[red,cream,teal][i%3],i%2===1)
  const sprigs=Math.max(0,Math.min(5,(k.opts.plants||0)-3))
  for(let j=0;j<sprigs;j++)greenery(k,rear,-1.925+j*.997,1.504,.301,.374,teal,true)
  const stand=group(scene,-4.446,0,.382)
  greenery(k,stand,0,0,-.595,1.454,red)
  greenery(k,stand,.491,0,.736,.998,cream,true)
  greenery(k,stand,-.311,0,1.512,.791,honey)
  mark(stand,'memory','看记忆',.261,2.851,.266)
  shelves.userData.action=bench.userData.action='memory'
  const pool=pond(k,scene,-.782,.241)
  mark(pool,'decor','换布置',0,1.089,-.136)
  for(let j=0;j<5;j++){
    const x=j===0?-3.916:4.46-(j%2)*.528,z=j===0?-1.642:-3.564+j*1.289
    greenery(k,scene,x,0,z,1.292+(j%3)*.138,j%2?theme.pop:cream,j%2===1)
  }
  const diary=desk(k,scene,2.693,.922,2.974,1.608,1.102,-.062)
  folio(k,diary,.196,1.116,.108,.848,-.132)
  brushpot(k,diary,1.156,1.115,-.313,.753)
  greenery(k,diary,-.937,1.122,-.027,.587,red,true)
  mark(diary,'diary','写日记',.227,2.107,.178)
  stool(k,scene,2.161,2.365,.826,gold)
  wateringCan(k,scene,-2.837,.007,2.292,1.052)
  cat(k,scene,-.298,0,2.49,1.073)
  for(let j=0;j<3;j++){
    const m=group(scene)
    const wings=[-1,1].map(d=>{
      const w=group(m)
      k.oval(w,j===0?gold:pink,d*.127,0,-.053,.138,.041,.104,9)
      k.oval(w,j===0?theme.pop:red,d*.094,0,.057,.094,.036,.098,9)
      return w
    })
    k.oval(m,ink,0,0,0,.022,.039,.106)
    k.animate(m,t=>{
      const a=t*.47+j*2.094
      m.position.set(-.492+Math.cos(a)*2.29,1.483+Math.cos(a*2.3)*.518,Math.sin(a)*1.5)
      m.rotation.y=-a+.453
      wings.forEach((w,i)=>w.rotation.z=(i===0?1:-1)*(.216+.702*Math.sin(9*t+j)))
    })
  }
}

function atlas(k,p,x,y,z,w,h,flat=false){
  const g=group(p,x,y,z)
  if(flat)g.rotation.x=-pi/2
  k.box(g,walnut,0,0,0,w+.207,h+.207,.168,.054)
  k.box(g,honey,0,0,.077,w+.107,h+.104,.066)
  const chart=k.texture(640,480,(ctx,W,H)=>{
    const grad=ctx.createLinearGradient(0,0,0,H);grad.addColorStop(0,'#10274f');grad.addColorStop(1,'#0b5666')
    ctx.fillStyle=grad;ctx.fillRect(0,0,W,H)
    for(let i=0;i<284;i++){
      ctx.fillStyle=i%3?'#e0f4ef':'#ffca7a'
      ctx.beginPath();ctx.arc(k.rand()*W,k.rand()*H,1+1.73*k.rand(),0,tau);ctx.fill()
    }
    ctx.translate(.5*W,.5*H)
    for(let j=0;j<4;j++){
      ctx.strokeStyle='#79c6d5';ctx.lineWidth=1
      ctx.beginPath();ctx.ellipse(0,0,128+51*j,68+41*j,-.3,0,tau);ctx.stroke()
    }
    ctx.strokeStyle='#ffdc8a';ctx.lineWidth=3.5
    const stars=[[-.37,-.135],[-.293,-.076],[-.223,-.137],[-.13,-.091],[-.043,.136],[.137,.079],[.048,-.175],[-.13,-.091]]
    ctx.beginPath()
    for(const [u,v] of stars)ctx.lineTo(u*W,v*H)
    ctx.stroke()
    for(const [u,v] of stars){
      ctx.fillStyle='#fff8c8';ctx.beginPath();ctx.arc(u*W,v*H,8,0,tau);ctx.fill()
    }
    ctx.fillStyle='#f3b24f';ctx.beginPath();ctx.arc(.278*W,-.268*H,42,0,tau);ctx.fill()
    ctx.beginPath();ctx.ellipse(.278*W,-.268*H,65,13,-.35,0,tau);ctx.stroke()
  })
  k.plane(g,chart,0,0,.118,w,h,false,true)
  return g
}
function telescope(k,p,x,z){
  const g=group(p,x,0,z,-.754)
  k.shade(g,0,.048,0,3.395,2.419,.372)
  for(let j=0;j<3;j++){
    const leg=group(g,0,0,0,j*tau/3)
    k.rod(leg,wood,[0,.058,1.087],[0,1.966,0],.095,.074)
    k.rod(leg,navy,[0,.044,1.098],[0,.352,.927],.086)
    k.rod(leg,gold,[0,.649,.784],[0,.73,0],.034)
  }
  k.tube(g,navy,0,1.999,0,.256,.237)
  k.tube(g,gold,0,2.149,0,.174,.125)
  const body=group(g,0,2.209,0)
  body.rotation.z=.475
  k.rod(body,0xd4903d,[-1.154,0,0],[1.368,0,0],.369,.218,32)
  for(const [u,r] of [[-.943,.258],[.446,.343],[1.28,.401]]){
    k.rod(body,navy,[u-.085,0,0],[u+.085,0,0],r,r,32)
  }
  k.rod(body,gold,[1.331,0,0],[1.514,0,0],.412,.384,32)
  k.rod(body,navy,[1.52,0,0],[1.53,0,0],.346,.356,32)
  k.oval(body,0x519ab1,1.532,.046,-.062,.048,.209,.205)
  k.oval(body,0xc2edf9,1.587,.123,.045,.023,.064,.066)
  k.rod(body,navy,[-1.473,0,0],[-1.064,0,0],.111)
  k.rod(body,gold,[-1.513,0,0],[-1.403,0,0],.175)
  k.rod(body,navy,[-.291,.381,0],[.502,.381,0],.089)
  k.animate(body,t=>body.rotation.z=.512+.064*Math.sin(t*.48))
  return g
}

export function lookout(k){
  const {scene,theme,mark}=k,{left,rear}=shell(k,0x7299ae)
  const chart=atlas(k,rear,-2.51,2.856,.174,4.075,2.414)
  mark(chart,'timeline','看历程',.19,1.178,0)
  windowBay(k,rear,2.649,2.717,4.302,2.632,{curtains:false})
  const shelf=bookcase(k,left,.818,.613,3.624,2.652,3)
  planter(k,shelf,-1.217,2.78,.083)
  globe(k,shelf,.627,2.786,0,.853)
  framed(k,left,-2.241,2.826,1.624,1.228,'ridge')
  const under=desk(k,scene,-2.259,-2.699,3.566,1.122,1.206)
  under.userData.action='timeline'
  books(k,under,-1.073,1.221,.101,.8,2)
  writerLamp(k,under,1.087,1.225,.027,1.039)
  const sun=group(under,0,1.279,0)
  k.tube(sun,walnut,0,0,0,.386,.157)
  k.rod(sun,gold,[0,.034,0],[0,.686,0],.038)
  k.oval(sun,k.mat(0xffc440,false),0,.744,0,.244)
  k.lamp(sun,0,.744,0,1.442,1.944,1.421)
  for(let i=0;i<3;i++){
    const orbit=group(sun,0,.716,0)
    const r=.389+i*.156
    k.ring(orbit,honey,0,0,0,r,.011,true)
    k.oval(orbit,[teal,pink,blue][i],r,0,0,.075+.019*i)
    k.animate(orbit,t=>{orbit.rotation.y=i*.764+t/(i+1);orbit.rotation.z=i*.186})
  }
  rug(k,1.302,.238,2.417,.923)
  const lens=telescope(k,scene,1.269,.334)
  mark(lens,'meet','提问题',.018,3.177,.093)
  const diary=desk(k,scene,-2.788,1.582,2.781,1.477,1.209,.032)
  folio(k,diary,.2,1.22,.068,.873,.12)
  cup(k,diary,-.962,1.221,.267,.867)
  brushpot(k,diary,-.917,1.221,-.304,.708)
  mark(diary,'tasks','查委托',.121,2.028,-.089)
  stool(k,scene,-2.378,2.779,.882,theme.pop)
  lampStand(k,scene,4.693,0,-1.981,1.201)
  greenery(k,scene,4.679,.022,1.61,1.212,cream)
  books(k,scene,3.905,.017,2.522,1.052,4)
  cat(k,scene,1.437,.057,2.127,.993)
}
