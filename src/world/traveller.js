import * as T from 'three'
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
const wood=0x995738,milk=0xffefc2,brown=0x663e34,ink=0x312e36,leaf=0x55ac59,grass=0x8dcf60,sand=0xffda8c,red=0xeb5247
function group(p,x=0,y=0,z=0){let g=new T.Group();p.add(g);g.position.set(x,y,z);return g}
// The main world and its voyages share a palette. A standalone viewer can
// own a shorter-lived one, independent of other renderers on the same page.
const sharedMaterials=new Map()
export function traveller(world,mats=sharedMaterials){
function mesh(p,c,geo,x,y,z){
 if(!mats.has(c))mats.set(c,new T.MeshStandardMaterial({color:c,roughness:.86}))
 let m=new T.Mesh(geo,mats.get(c));p.add(m);m.position.set(x,y,z);return m
}
function ball(p,c,x,y,z,w,h=w,d=w){let m=mesh(p,c,new T.SphereGeometry(1,10,7),x,y,z);m.scale.set(w,h,d);return m}
function box(p,c,x,y,z,w,h,d,r=.04){return mesh(p,c,r?new RoundedBoxGeometry(w,h,d,1,r):new T.BoxGeometry(w,h,d),x,y,z)}
function cyl(p,c,x,y,z,r,h,b=r,n=16){return mesh(p,c,new T.CylinderGeometry(r,b,h,n),x,y,z)}
const hero=group(world),feet=[]
for(let s of [-1,1]){
 let f=group(hero,s*.166,.47,0);feet.push(f);ball(f,0x4a6774,0,-.16,0,.154,.206,.144);ball(f,brown,0,-.346,.04,.162,.131,.214)
 ball(hero,0xffcb90,s*.358,.677,0,.126,.216,.128)
}
ball(hero,0xee6835,0,.69,0,.377,.36,.293)
box(hero,0x714b33,0,.703,-.29,.52,.574,.26,.11)
ball(hero,brown,0,1.27,-.035,.585,.555,.54)
ball(hero,0xffcf94,0,1.229,.071,.562,.489,.52)
for(let s of [-1,1]){
 ball(hero,ink,s*.209,1.24,.559,.05,.081,.044);ball(hero,0xff9683,s*.344,1.153,.474,.077,.044,.04)
 ball(hero,brown,s*.435,1.46,.296,.14,.19,.104)
}
ball(hero,brown,0,1.108,.587,.064,.026,.024)
cyl(hero,0xffd462,0,1.666,0,.793,.106,.805,30)
cyl(hero,0xf5b843,0,1.86,0,.414,.37,.54,26);cyl(hero,0x267765,0,1.764,0,.521,.122,.554,26)
ball(hero,red,.51,1.84,.16,.118)
hero.position.set(0,.055,2.15)
return {hero,feet}
}
