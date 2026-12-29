import * as T from 'three'
import {group,tau,wood,walnut,cream,chalk,honey,gold} from '../rooms/kit.js'
import {shape} from '../../Qworld/terrain.js'
import {stream} from './frontier-land.js'

const {sin,cos,hypot}=Math
const foliage={
  coast:  [0x188e71,0x40b658,0x98cf34,0xff7650],
  forest: [0x20604d,0x318151,0x7abf39,0xffbc36],
  blossom:[0xd96688,0xfe97ae,0xffc0c9,0xff6a98],
  autumn: [0xbd3b28,0xf16c25,0xffb91f,0xfeec82],
  snow:   [0x2a667a,0x50969d,0xb2d8de,0xff6848],
  night:  [0x3a427c,0x6951a9,0x9588ef,0x84f0fa]
}

// Palm leaf with a centre crease and a downturned, tapered tip.
function palm(k,g,colors,r){
  const s=g.position.x<0?-1:1
  k.bend(g,wood,.138,[0,0,0],[.12*s,.44,0],[.32*s,1.18,0],[.35*s,2.26,0])
  for(let j=0;j<5;j++)k.oval(g,honey,.24*s,1.029+j*.238,0,.143,.041,.141,8).position.x+=s*j*.026
  const crown=group(g,.348*s,2.266,0)
  for(let j=0;j<9;j++){
    const p=group(crown,0,0,0,j*tau/9)
    const h=j%2?.72:.37,len=1.11+r()*.36
    const pos=[],idx=[]
    for(let n=0;n<=7;n++){
      const t=n/7,w=.265*sin(t*3.05)+.015
      const y=sin(t*2.714)*h-t*t*.51
      pos.push(w,y,t*len,0,y+.099*sin(t*3.1),t*len,-w,y,t*len)
      if(n)for(let u=0;u<2;u++){
        const a=n*3+u
        idx.push(a-3,a-2,a,a-2,a+1,a)
      }
    }
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
    geo.setIndex(idx);geo.computeVertexNormals()
    k.mesh(p,colors[j%3],geo,0,0,0)
  }
  for(let j=-1;j<=1;j++)k.oval(crown,j?honey:0xb66a36,j*.25,-.126,.104,.184,.233,.182,8)
}

function spruce(k,g,colors,snow){
  k.tube(g,walnut,0,.64,0,.105,1.27,.196,8)
  for(let i=0;i<3;i++){
    const s=1-i*.169,y=1.09+i*.742
    const q=group(g,0,y,0,.519*i)
    k.tube(q,colors[i],0,.034,0,.084,1.36,s,9)
    if(snow){
      k.tube(q,chalk,0,.241,0,.063,1.193,s*.951,9)
      for(let n=0;n<5;n++){
        const a=tau*n/5
        k.oval(q,chalk,.66*s*sin(a),-.253,.66*s*cos(a),.265*s,.176,.265*s,7)
      }
    }
  }
}
function broadleaf(k,g,colors,r,biome){
  const trunk=biome==='blossom'?walnut:wood
  const middle=biome==='autumn'&&r()>.5?2:1
  k.rod(g,trunk,[0,0,0],[-.147,1.285,.065],.136,.255,9)
  for(let i=0;i<5;i++){
    const a=i*2.4,rad=.588+.138*r()
    const x=rad*sin(a),z=rad*cos(a),y=1.512+.188*i+r()*.222
    k.rod(g,trunk,[-.097,.84+i*.11,.021],[x,y,z],.064,.132,7)
    const c=colors[i===0?0:i<3?middle:2]
    const size=.62+.14*r()
    k.oval(g,c,x,y,z,size,.584,size*.909,9)
    k.oval(g,c,x+.191,y+.273,z-.024,size*.787,.476,size*.66,9)
    if(biome==='blossom'||biome==='night'){
      const star=biome==='night'?k.mat(0xffdfa3,false):chalk
      k.oval(g,star,x,y+.123,z+.634,.088,.083,.076,6)
      k.oval(g,star,x+.207,y+.299,z+.565,.073,.063,.071,6)
    }
  }
  k.oval(g,colors[2],.08,2.65,0,.846,.614,.769,10)
}

function tree(k,plan,x,z,s,r,variant){
  const g=group(k.scene,x,0,z),{biome}=plan,colors=foliage[biome]
  g.scale.setScalar(s)
  k.shade(g,-.254,.012,-.11,3.24,2.41,.396,0x153941)
  k.shade(g,0,.013,0,1.046,.88,.53,0x30222d)
  if(biome==='coast')palm(k,g,colors,r)
  else if(biome==='snow'||biome==='forest'&&variant%3||biome==='autumn'&&variant%4===0)
    spruce(k,g,colors,biome==='snow')
  else broadleaf(k,g,colors,r,biome)
}

function bloom(k,g,x,z,c){
  const p=group(g,x,.009,z)
  k.rod(p,0x328459,[0,0,0],[0,.326,0],.026,.031,5)
  for(const d of [-1,1])k.oval(p,0x79b43c,d*.064,.146,.017,.107,.036,.052,6).rotation.z=d*.62
  const face=group(p,0,.329,0);face.rotation.x=-.845
  for(let j=0;j<5;j++){
    const a=j*tau/5
    k.oval(face,c,.099*sin(a),.099*cos(a),0,.072,.073,.045,6)
  }
  k.oval(face,gold,0,0,.027,.081,.081,.041,7)
}
function toadstool(k,p,x,z,s,biome){
  const q=group(p,x,0,z)
  q.scale.setScalar(s)
  k.tube(q,cream,0,.141,0,.043,.282,.104,8)
  k.oval(q,biome==='night'?0x7263d1:0xec5535,0,.316,0,.232,.163,.228,8)
  for(let j=0;j<4;j++){
    const a=j*tau/4
    k.oval(q,k.mat(biome==='night'?0x8dfaff:chalk,false),sin(a)*.117,.445,.117*cos(a),.047,.031,.051,6)
  }
}
function lowGrowth(k,x,z,s,biome,r){
  const q=group(k.scene,x,.001,z,r()*tau),colors=foliage[biome]
  q.scale.setScalar(s)
  const c=['night','snow','autumn'].includes(biome)?colors[1]:r()>.4?0x76b940:0x389f62
  k.shade(q,0,.008,0,1.48,.945,.27,0x31452d)
  for(const d of [-1,0,1])k.oval(q,biome==='snow'?chalk:c,.304*d,d?.164:.218,.06*d,.283,d?.249:.318,.293,8)
  if(biome==='night'||biome==='forest'){
    toadstool(k,q,.252,.345,.876,biome)
    toadstool(k,q,.479,.221,.515,biome)
  }else if(biome==='autumn'){
    k.oval(q,0xe98b19,0,.225,.329,.241,.232,.218,8)
    k.tube(q,wood,0,.473,.329,.037,.119,.062,7)
  }else for(const j of [-1,1])k.oval(q,colors[3],j*.163,.427,.151,.072,.082,.081,7)
}

export function greenery(k,plan,coast,obstacles){
  const {seed,phase,edge,lots,biome}=plan
  const r=stream(seed+192),c=foliage[biome]
  const trees=[]
  for(let i=-8;i<=8;i++){
    const a=Math.PI+i*.239+(r()-.5)*.073
    const d=shape(a,phase,edge)-.137-r()*.067
    const x=8.46*sin(a)*d,z=6.67*cos(a)*d,s=(.759+r()*.299)*(z>0?.781:1)
    if(lots.some(l=>hypot(x-l.x,z-l.z)<2.29)||trees.some(([u,v])=>hypot(u-x,v-z)<1.44))continue
    tree(k,plan,x,z,s,r,i)
    trees.push([x,z]);obstacles.push([x,z,.522*s+.046])
  }
  // Leave both the dock axis and every entrance open. Vegetation behind the
  // square stays low enough to keep the traveller visible along the paths.
  const reserved=(x,z)=>
    Math.abs(x)<1.135&&z>0||hypot(x,z-1.31)<1.933||
    Math.abs(z-1.31)<1.18&&Math.abs(x)<4.56||
    lots.some(l=>hypot(l.x-x,l.z-z)<2.069)||
    trees.some(([u,v])=>hypot(u-x,v-z)<.563)
  const bushes=[]
  for(let j=0;j<559;j++){
    const x=r()*18-9,z=r()*14-7,d=coast.tidal(x,z)
    if(d>-.06||reserved(x,z))continue
    if(j<145&&d>-.411&&bushes.every(([u,v])=>hypot(x-u,z-v)>.742)){
      lowGrowth(k,x,z,.643+r()*.441,biome,r)
      bushes.push([x,z])
      continue
    }
    if(j%6===1&&biome!=='snow'){
      bloom(k,k.scene,x,z,[c[3],cream,0xff8a5b][j%5%3])
      continue
    }
    const tint=biome==='snow'?chalk:biome==='night'?0x9cd8ff:biome==='autumn'?0xf59738:0x91c750
    if(j%3===0||biome==='blossom'){
      const color=biome==='blossom'?c[2]:tint
      k.oval(k.scene,color,x,.019,z,.059,.021,.125,6).rotation.y=r()*tau
    }else for(let d of [-1,1]){
      const blade=k.oval(k.scene,tint,x+d*.049,.084,z,.042,.086+r()*.109,.042,5)
      blade.rotation.z=-d*.498
    }
  }
}

export function prizeTree(k,plan,x,z){
  tree(k,plan,x,z,.913,stream(plan.seed+785),1)
}
