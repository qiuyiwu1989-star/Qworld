import {ExtrudeGeometry, Shape} from 'three'
import {group, wood, cocoa, honey, gold, red, cream, chalk, teal, navy, leaf, pi, tau} from '../rooms/kit.js'
import {rigid} from './batches.js'

// Three values per glaze keep roof edges legible at the scale of a whole island.
const glazes={
  blue:[0x3688bf,0x245278,0x76c4d7], mint:[0x38ac91,0x1c645b,0x89d9ab],
  coral:[0xe96246,0x9c4032,0xff9c68], honey:[0xefa02d,0xb3642b,0xffd573],
  violet:[0x8a73c7,0x51447b,0xb4a0e6], rose:[0xdf6684,0x9c395c,0xffa8ad]
}
export function paint(k,plot){
  const [main,deep,light]=Object.hasOwn(glazes,plot.color)?glazes[plot.color]:glazes.blue
  // Adding a neighbour must not change the print on a roof or the island RNG.
  const seed=k.island?.seed??0
  let state=(seed|0)^Math.trunc(seed/4294967296)^Math.imul(0x9e3779b1,plot.slot.charCodeAt(0))
  const rand=()=>{
    state=(state+0x6d2b79f5)|0
    let t=Math.imul(state^(state>>>15),1|state)
    t^=t+Math.imul(t^(t>>>7),61|t)
    return ((t^(t>>>14))>>>0)/4294967296
  }
  const bloom=[0xfa7066,0xffac46,0xff9aba,cream][Math.floor(rand()*4)]
  const glass=k.night?k.mat(0xffc458,false):0x377589
  const glow=k.mat(k.night?0xffc65c:0xffdf8c,false)
  return {main,deep,light,bloom,rand,glass,glow,snow:k.island?.biome==='snow'}
}

export function solid(k,g,c,x,y,z,points,depth){
  const shape=new Shape()
  for(const [i,[a,b]] of points.entries())i?shape.lineTo(a,b):shape.moveTo(a,b)
  shape.closePath()
  return k.mesh(g,c,new ExtrudeGeometry(shape,{depth,bevelEnabled:false}),x,y,z-depth/2)
}
export function star(k,g,c,x,y,z,r,points=5){
  const outline=[]
  for(let i=0;i<2*points;i++){
    const a=i*pi/points,d=(i%2?.46:1)*r
    outline.push([Math.sin(a)*d,Math.cos(a)*d])
  }
  return solid(k,g,c,x,y,z,outline,r*.31)
}
export function disc(k,g,c,x,y,z,r,depth,n=18){
  const d=k.tube(g,c,x,y,z,r,depth,r,n)
  d.rotation.x=pi/2
  return d
}
export function moving(k,g,frame){
  rigid(g)
  frame(0)
  k.animate(g,frame)
}
export function footing(k,g,p,r=1.47){
  k.tube(g,0x735541,0,.055,0,r,.11,r-.045,24)
  k.tube(g,p.snow?chalk:0xe0ba85,0,.122,0,r-.035,.064,r,24)
}
export function stair(k,g,x,z){
  k.box(g,wood,x,.153,z,.83,.17,.51,.045)
  k.box(g,honey,x,.245,z-.065,.85,.064,.41,.024)
}
export function roundWindow(k,g,p,x,y,z,r){
  disc(k,g,cocoa,x,y,z,r,.075)
  disc(k,g,p.glass,x,y,z+.045,r*.86,.04)
  k.ring(g,cream,x,y,z+.079,r*.92,r*.096,false,16)
  for(const rotation of [0,pi/2])
    k.box(g,cream,x,y,z+.073,r*.107,r*1.72,.033,0).rotation.z=rotation
}
export function windowBox(k,g,p,x,y,z,w,h){
  k.box(g,cocoa,x,y,z,w,h,.092)
  k.box(g,p.glass,x,y,z+.05,w-.1,h-.1,.04,0)
  k.box(g,cream,x,y,z+.083,.042,h-.08,.039,0)
  k.box(g,cream,x,y+.023,z+.085,w-.08,.045,.038,0)
  k.box(g,honey,x,y-h*.5,z+.033,w+.12,.069,.18,.018)
}
export function door(k,g,p,x,y,z,w=.68,h=1.19){
  const r=w/2
  for(const [c,inset,depth] of [[cocoa,0,0],[cream,.033,.04],[p.deep,.083,.072]]){
    k.box(g,c,x,y+(h-r)*.5,z+depth,w-2*inset,h-r,.08,0)
    disc(k,g,c,x,y+h-r,z+depth,r-inset,.078)
  }
  for(const off of [-.18,0,.18])
    k.box(g,p.main,x+w*off,y+.255,z+.118,w*.159,.435,.031,.012)
  roundWindow(k,g,p,x,y+h-r-.032,z+.109,w*.236)
  k.oval(g,gold,x+w*.268,y+.522,z+.145,.05,.05,.044,8)
}

export function bloom(k,g,c,x,y,z,r){
  for(let i=0;i<5;i++){
    const a=tau*i/5
    k.oval(g,c,x+Math.sin(a)*r*.58,y+Math.cos(a)*r*.58,z,r*.45,r*.55,r*.3,6).rotation.z=-a
  }
  k.oval(g,gold,x,y,z+r*.25,r*.44,r*.44,r*.35,7)
}
export function planter(k,g,p,x,y,z,w=.49){
  k.box(g,wood,x,y+.097,z,w,.193,.26,.03)
  k.box(g,honey,x,y+.186,z,w+.053,.057,.3,.012)
  for(let i=-1;i<=1;i++){
    const dx=i*w*.33, h=y+.304+p.rand()*.091
    k.oval(g,i===0?teal:leaf,x+dx,y+.258,z,w*.24,.135,.144,7).rotation.z=-i*.57
    bloom(k,g,i===0?p.bloom:cream,x+dx,h,z+.093,.072+w*.046)
  }
}
export function vanes(k,g,p,x,y,z,r,count){
  const rotor=group(g,x,y,z)
  for(let i=0;i<count;i++){
    const wing=group(rotor)
    wing.rotation.z=i*tau/count
    k.box(wing,cocoa,0,r*.49,0,.064,r,.063,0)
    solid(k,wing,cream,0,0,.025,[[-.016,.21*r],[-.016,r],[r*.249,r*.935],[r*.093,.29*r]],.036)
    solid(k,wing,p.main,0,0,.049,[[0,.74*r],[0,.86*r],[r*.216,.807*r],[r*.182,.687*r]],.024)
    k.box(wing,honey,0,r*.5,.066,.043,r,.034,0)
  }
  disc(k,rotor,p.deep,0,0,.105,.15*r,.102)
  disc(k,rotor,gold,0,0,.169,.1*r,.061,12)
  const phase=p.rand()*tau
  moving(k,rotor,t=>rotor.rotation.z=phase-t*.46)
}
export const spines=[red,teal,gold,0x738ccc,0xee80a1,navy]
export function shelf(k,g,p,x,y,z,w,n){
  k.box(g,cocoa,x,y+.185,z,w,.42,.18,.015)
  for(let i=0;i<n;i++){
    const c=spines[Math.floor(p.rand()*spines.length)],h=.24+p.rand()*.115,dx=x+w*((i+.5)/n-.5)
    k.box(g,c,dx,y+h*.5+.026,z+.099,w/n-.016,h,.13,.012)
    k.box(g,cream,dx,y+.091,z+.167,w/n-.027,.026,.018,0)
  }
  k.box(g,honey,x,y,z+.049,w+.07,.065,.32,.009)
}
