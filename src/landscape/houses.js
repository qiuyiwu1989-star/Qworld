import * as T from 'three'
import {V,pi,sin,cos,group,box,loaf,ball,pebble,rod,post,drum,disk,arc,hoop,gable,pot,ivory,honey,cream,milk,wood,brass,dark,bark,ink,tint} from './model.js'

export function planter(p,x,z,r=.29){
  const g=group(p,x,0,z)
  g.scale.setScalar(r/.29)
  pot(g,0xbf6343,0,.24,0,.235,.43)
  post(g,0xd98356,0,.443,0,.26,.107)
  post(g,bark,0,.503,0,.226,.028)
  for(let j=-1;j<=1;j++){
    const leaf=pebble(g,j?'shade':'tree',j*.137,.654,j*-.057,.126,j?.19:.267,.123)
    leaf.rotation.z=-j*.67
  }
  pebble(g,0xffb838,-.14,.81,-.01,.082,.083,.088)
  pebble(g,0xffedf2,.12,.88,.03,.075,.075,.085)
}
function windowBox(parent,x,z,y=1.13,style=0){
  const g=group(parent,x,y,z)
  const w=.705
  loaf(g,bark,0,0,0,w+.092,.934,.12)
  box(g,ivory,0,.017,.073,w,.84,.035)
  box(g,'windows',0,.02,.102,w-.131,.704,.035)
  box(g,'flash',0,.218,.13,w-.134,.31,.023)
  box(g,ivory,0,0,.153,.054,.787,.053)
  box(g,ivory,0,.052,.156,w-.081,.064,.056)
  loaf(g,wood,0,-.45,.143,w+.16,.091,.26)
  if(style===0){
    for(let s of [-1,1])box(g,honey,s*.3,-.552,.12,.08,.131,.18)
  }else{
    loaf(g,wood,0,-.484,.265,.78,.18,.21)
    for(let i=-2;i<=2;i++){
      pebble(g,i%2?'shade':'tree',i*.154,-.344,.275,.127,.144,.116)
      if(i%2===0)pebble(g,style===1?0xff8782:0xffefb7,i*.152,-.213,.284,.084)
    }
  }
}
function doorway(g,c){
  post(g,wood,0,.109,1.354,.64,.198,.431)
  box(g,bark,0,.836,1.232,.821,1.18,.126)
  arc(g,bark,0,1.417,1.232,.411,.126)
  box(g,c,0,.856,1.293,.694,1.19,.091)
  arc(g,c,0,1.443,1.293,.347,.091)
  for(let j=-1;j<=1;j++)box(g,tint(c,.73),j*.176,.756,1.342,.016,.953,.011)
  disk(g,cream,0,1.348,1.351,.211,.037)
  disk(g,'windows',0,1.348,1.384,.171,.038)
  box(g,milk,0,1.348,1.416,.028,.341,.035)
  box(g,milk,0,1.348,1.416,.336,.024,.037)
  ball(g,bark,.237,.838,1.363,.071)
  ball(g,brass,.237,.838,1.399,.067)
}
function ridgeRoof(g,c,wall){
  const slope=.562
  gable(g,wall,0,1.923,0,3.16,.991,2.386)
  box(g,wood,0,1.946,1.237,3.18,.115,.089)
  for(let s of [-1,1]){
    const slopeRoof=group(g,s*.913,2.465,0)
    slopeRoof.rotation.z=-s*slope
    box(slopeRoof,tint(c,.57),0,-.088,0,2.194,.19,2.948)
    for(let k=-4;k<=4;k++){
      loaf(slopeRoof,k%2?tint(c,.95):c,0,.026,k*.335,2.18,.166,.334)
    }
    box(slopeRoof,ivory,0,-.052,1.505,2.2,.137,.099)
    box(slopeRoof,ivory,0,-.052,-1.505,2.2,.137,.099)
    box(slopeRoof,tint(c,.7),s*1.06,-.082,0,.114,.117,2.925)
  }
  loaf(g,tint(c,.8),0,3.09,0,.217,.183,3.19)
}
function chimney(g,c,x=.91){
  box(g,c,x,2.84,-.552,.409,1.22,.461)
  loaf(g,tint(c,.73),x,3.388,-.552,.543,.169,.58)
  box(g,ink,x,3.476,-.552,.331,.011,.311)
}
function awning(g,c,width,y,z){
  for(let k=-4;k<=4;k++){
    const shade=k%2===0?c:milk,x=k*width/9
    box(g,shade,x,y,z,width/9,.075,.611).rotation.x=.34
    loaf(g,shade,x,y-.134,z+.275,width/9,.176,.109)
  }
}
function mail(g,c){
  // Glazed envelope medallion and the garden mailbox.
  box(g,ivory,0,2.442,1.249,.77,.497,.097)
  for(let s of [-1,1])rod(g,c,[s*.352,2.65,1.308],[0,2.416,1.308],.031)
  awning(g,c,1.13,1.976,1.475)
  const m=group(g,-1.68,.02,1.82,.48)
  post(m,bark,0,.378,0,.068,.756)
  loaf(m,0xd34842,0,.996,0,.515,.518,.471)
  loaf(m,0x742933,0,.996,.23,.359,.084,.061)
  box(m,milk,0,.846,.23,.224,.102,.034)
  post(m,brass,.251,1.217,.053,.023,.466)
  box(m,0xea5143,.352,1.391,.05,.183,.117,.029)
  planter(g,1.68,1.52,.351)
}
function art(g,c){
  awning(g,c,2.89,2.024,1.449)
  ball(g,ivory,0,2.527,1.251,.358,.252,.055)
  ;[0xd64b3e,0xff9f3a,0x56ad87,0x3b7cba].forEach((v,i)=>pebble(g,v,-.226+.144*i,2.632-.077*(i%3),1.302,.067))
  const board=group(g,1.442,.02,1.454,-.386)
  for(let s of [-1,1])rod(board,wood,[s*.298,0,0],[0,1.39,-.174],.041)
  box(board,wood,0,.768,-.11,.932,.64,.087)
  box(board,milk,0,.768,-.051,.812,.535,.058)
  gable(board,0x82c981,-.129,.562,-.016,.488,.257,.054)
  gable(board,0x5fb1a3,.12,.568,.006,.41,.33,.036)
  disk(board,0xffab3d,-.166,.902,-.002,.074,.04)
  planter(g,-1.69,1.42,.337)
}
function gear(g,x,y,z,r){
  const m=group(g,x,y,z)
  hoop(m,brass,0,0,0,r,r,r*2.11)
  for(let j=0;j<8;j++){
    const a=j*pi/4
    box(m,honey,sin(a)*r,cos(a)*r,0,r*.31,r*.51,r*.24).rotation.z=-a
  }
  disk(m,wood,0,0,-.06,r*.8,.078)
  disk(m,brass,0,0,0,r*.418,.12)
}
function workshop(g){
  gear(g,0,2.476,1.368,.307)
  chimney(g,0x855d4f,-1.166)
  chimney(g,0x9b7665,-.659)
  const station=group(g,1.627,0,1.583,-.34)
  box(station,wood,0,.325,0,.573,.63,.53)
  for(let s of [-1,1])box(station,cream,s*.215,.332,.274,.034,.579,.041)
  box(station,honey,0,.696,0,.643,.121,.61)
  gear(station,0,.953,0,.178)
  planter(g,-1.69,1.51)
}
function greenhouse(g,c){
  for(let s of [-1,1]){
    const slope=group(g,s*.848,2.421,0)
    slope.rotation.z=-s*.514
    loaf(slope,c,0,0,0,2.089,.172,2.971)
    for(let i=-2;i<=2;i++)
      box(slope,i%2?0x67bcad:0x75c6b9,0,.097,i*.54,1.859,.049,.48)
    for(let i=-1;i<=1;i++)
      box(slope,ivory,.921*i,.117,0,.058,.062,2.85)
    box(slope,ivory,0,.076,1.473,2.088,.107,.061)
  }
  gable(g,c,0,1.915,0,3.176,.924,2.399)
  loaf(g,c,0,2.988,0,.164,.171,3.128)
  disk(g,milk,0,2.35,1.224,.276,.09)
  disk(g,'windows',0,2.35,1.281,.206,.041)
  for(let s of [-1,1])ball(g,0x82bd55,s*.139,3.257,0,.134,.277,.102).rotation.z=-s*.723
  for(let j=0;j<6;j++){
    const x=1.413-j*.233
    ball(g,j%2?'tree':'shade',x,2.123+j*.137,1.56,.15,.164,.14)
    if(!(j%2))pebble(g,0xf99bbd,x,2.223+j*.137,1.627,.079)
  }
  for(let s of [-1,1])planter(g,s*1.648,1.514,s===1?.391:.318)
}
function bookshelf(g){
  for(let s of [-1,1]){
    box(g,honey,s*.17,2.399,1.278,.374,.423,.14).rotation.z=s*.157
    box(g,milk,s*.17,2.452,1.334,.346,.398,.07).rotation.z=s*.157
    for(let j=0;j<3;j++)box(g,wood,s*.17,2.389+j*.08,1.372,.217,.022,.013).rotation.z=s*.157
  }
  const shelf=group(g,-1.458,0,1.542,.441)
  box(shelf,bark,0,.591,0,.92,1.088,.386)
  for(let j=0;j<2;j++){
    box(shelf,wood,0,.184+j*.45,.128,.912,.071,.25)
    for(let k=0;k<5;k++){
      const h=.31+.064*sin(j+k)
      box(shelf,[0x69a489,0xf17e58,0xffe7b5,0x62a6c3,0xe7ae4e][(k+j)%5],(k-2)*.158,.228+j*.45+h*.5,.186,.123,h,.122)
    }
  }
  loaf(shelf,wood,0,1.152,0,1.02,.141,.56)
  planter(g,1.653,1.467,.328)
}
function lookout(g,c){
  // Glazed observatory. Its sky-blue telescope is visible from the pier.
  drum(g,tint(c,.74),0,2.01,0,1.985,.154,1.71)
  drum(g,ivory,0,2.136,0,1.884,.131,1.645)
  ball(g,c,0,2.045,0,1.788,1.183,1.487)
  for(let i=0;i<5;i++){
    const a=i*.27+.05
    drum(g,tint(c,.79),0,2.03+sin(a)*1.18,0,1.811*cos(a),.046,1.508*cos(a))
  }
  const telescope=group(g,-.18,2.915,0,-.832)
  const tube=group(telescope)
  tube.rotation.x=-.441
  disk(tube,dark,0,0,.868,.219,2.002)
  disk(tube,brass,0,0,1.344,.283,.987)
  disk(tube,ink,0,0,1.826,.318,.177)
  disk(tube,0x69b9d8,0,0,1.927,.25,.071)
  ball(tube,milk,.066,.119,1.972,.055)
  disk(tube,brass,0,0,0,.274,.131)
  planter(g,1.625,1.393)
}
// A little terracotta lodge with a copper bell, built where the path meets
// the wharf. Its door and picking volume are independent of the six residents.
function harborHome(raw){
  const x=-4.36,z=9.452,yaw=.615
  const g=group(raw,x,.011,z,yaw)
  g.updateMatrix()
  const inverse=g.matrix.clone().invert()
  const lodge=group(g)
  lodge.scale.set(.706,.704,.711)
  loaf(lodge,bark,0,.164,0,3.256,.326,2.584)
  loaf(lodge,0xf6d296,0,1.085,0,3.011,1.793,2.461)
  for(let s of [-1,1]){
    box(lodge,wood,s*1.431,1.071,1.206,.111,1.682,.096)
    const side=group(lodge,s*1.51,.147,0,s*pi/2)
    windowBox(side,0,0,1.056,1)
  }
  ridgeRoof(lodge,'myRoof',0xf8d4a2)
  chimney(lodge,0xc56a4a,-.973)
  doorway(group(lodge,.632,0,0),'myDoor')
  windowBox(lodge,-.675,1.237,1.195,1)
  awning(group(lodge,-.674,0,0),'myStrip',1.032,1.871,1.555)
  // Wind bell and its ribbon.
  box(lodge,bark,0,2.656,1.479,.094,.099,.642)
  post(lodge,brass,0,2.522,1.726,.032,.238)
  ball(lodge,brass,0,2.336,1.725,.216,.216,.215)
  drum(lodge,brass,0,2.272,1.725,.27,.086)
  box(lodge,0xee6035,0,2.036,1.724,.117,.347,.027).rotation.z=.154
  for(let i=0;i<5;i++)loaf(g,i%2?0xc07e4f:0xd69359,.227,.051,.91+i*.143,1.479,.094,.137)
  planter(g,-.91,1.132,.22)
  return {
    i:6,name:'懿武',house:'我的家',x,z,yaw,inverse,
    door:V(-2.501,.055,9.286),anchor:V(x,2.694,z)
  }
}
export function houses(raw,root,folks){
  const houses=[],ray=new T.Ray(),point=V(),box3=new T.Box3(V(-1.703,.017,-1.426),V(1.703,2.762,1.471))
  for(const [i,[name,role,house,x,z,c]] of folks.entries()){
    const yaw=Math.atan2(-x,1.2-z)*.304
    const wall=[0xfce6bd,0xffdfa3,0xffe6b8,0xffebc7,0xffdab2,0xffe1ae][i]
    const g=group(raw,x,.007,z,yaw)
    g.name=house;g.updateMatrix()
    const inverse=g.matrix.clone().invert()
    houses.push({i,name,house,x,z,yaw,inverse,door:V(0,.055,2.09).applyMatrix4(g.matrix)})
    loaf(g,bark,0,.177,0,3.356,.303,2.611)
    loaf(g,honey,0,.313,0,3.32,.093,2.62)
    loaf(g,wall,0,1.144,0,3.133,1.663,2.44)
    box(g,cream,0,1.894,0,3.253,.147,2.521)
    for(let s of [-1,1]){
      box(g,wood,1.486*s,1.12,1.193,.126,1.549,.13)
      box(g,wood,1.486*s,1.12,-1.193,.126,1.549,.13)
      windowBox(g,s*.956,1.226,1.121,i%3)
      const side=group(g,s*1.575,0,0,s*pi/2)
      windowBox(side,0,0,1.126,(i+1)%3)
    }
    doorway(g,tint(c,.77))
    if(i!==3&&i!==5)ridgeRoof(g,c,wall)
    if(i===0||i===1||i===4)chimney(g,0xc36242,i===0?-.929:.952)
    ;[mail,art,workshop,greenhouse,bookshelf,lookout][i](g,c)
  }
  const home=harborHome(raw)
  houses.push(home)
  const lodgeBox=new T.Box3(V(-1.22,.016,-1.044),V(1.22,2.093,1.051))
  function pickHouse(raycaster){
    let closest=Infinity,which=-1
    for(let h of houses){
      ray.copy(raycaster.ray).applyMatrix4(h.inverse)
      if(!ray.intersectBox(h.i===6?lodgeBox:box3,point))continue
      const dist=point.distanceTo(ray.origin)
      if(dist<closest){closest=dist;which=h.i}
    }
    return which
  }
  return {houses,pickHouse,homeAnchor:home.anchor,homeDoor:home.door}
}
