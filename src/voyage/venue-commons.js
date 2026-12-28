import {group, wood, cocoa, honey, ash, gold, red, cream, chalk, teal, navy, leaf, tau} from '../rooms/kit.js'
import {bloom, solid, moving, star, disc, stair} from './venue-kit.js'
const {cos,sin}=Math

export function garden(k,g,p){
  // An arbour grown over both sides of the path. The centre stays open.
  k.tube(g,p.snow?chalk:0x89bf63,0,.162,0,1.449,.065,1.449,24)
  for(const side of [-1,1]){
    for(const z of [-.693,.153]){
      k.box(g,honey,side*1.047,1.046,z,.137,1.928,.144)
      k.box(g,cream,side*1.047,.36,z,.237,.476,.235)
    }
    for(const y of [.71,1.114,1.491,1.884])
      k.box(g,wood,side*1.047,y,-.275,.086,.072,1.064,0)
    for(const dy of [-.331,.293])
      k.rod(g,wood,[side*1.047,.614,dy-.171],[side*1.047,1.989,-dy-.171],.044,.044,7)
    for(let i=0;i<5;i++){
      const a=.711+i*.421,x=side*1.187*sin(a),z=1.187*cos(a)
      const h=.358+p.rand()*.33
      k.oval(g,i%2?leaf:teal,x,h-.055,z,.328,h-.155,.284,8)
      bloom(k,g,i%2?p.bloom:cream,x,2*h-.307,z+.113,.182)
    }
  }
  for(const z of [.182,-.72]){
    k.bend(g,wood,.086,[-1.049,1.954,z],[-.731,2.591,z],[0,2.909,z],[.731,2.591,z],[1.049,1.954,z])
  }
  for(let i=-5;i<=5;i++){
    const a=i*.277, x=1.159*sin(a),y=1.882+1.09*cos(a)
    const vine=group(g,x,y,-.256)
    vine.rotation.z=-a
    k.box(vine,i%2?p.main:p.light,0,0,0,.326,.172,1.403,.065)
    k.oval(vine,i%2?leaf:teal,0,.073,.622,.267,.202,.217,8)
    bloom(k,vine,i===0?gold:i%2?p.bloom:cream,0,.097,.811,i===0?.277:.174)
  }
  // A shallow stone pool, two coursing jets and a small clockwork butterfly.
  k.tube(g,p.deep,0,.32,.199,.721,.272,.574,16)
  k.tube(g,0x54bad3,0,.465,.199,.684,.042,.684,16)
  k.ring(g,cream,0,.46,.199,.692,.072,true,18)
  k.tube(g,honey,0,.702,.199,.117,.556,.239,12)
  k.tube(g,p.main,0,1.021,.199,.461,.204,.191,16)
  k.tube(g,0x8adce6,0,1.124,.199,.402,.04,.391,16)
  for(const d of [-1,1]){
    k.bend(g,0x90e1ef,.035,[0,1.139,.207],[d*.167,1.487,.207],[d*.294,1.379,.207],[d*.313,1.111,.207])
    k.bend(g,0x90e1ef,.031,[d*.32,1.127,.261],[d*.457,1.08,.261],[d*.556,.474,.261])
  }
  const bug=group(g)
  for(const d of [-1,1]){
    k.oval(bug,d===1?gold:red,d*.096,.056,0,.082,.149,.046,8).rotation.z=-d*.67
    k.oval(bug,p.bloom,d*.069,-.054,0,.076,.065,.042,7)
  }
  k.oval(bug,cocoa,0,0,0,.032,.109,.046,8)
  const phase=p.rand()*tau
  moving(k,bug,t=>{
    const a=phase+t*.925
    bug.position.set(.69*sin(a),1.892+.18*sin(a*2),.432+.287*cos(a))
    bug.rotation.y=.734*cos(a)
    bug.rotation.z=.195*sin(2.145*a)
  })
  return [3.718,1.738]
}

export function stage(k,g,p){
  k.tube(g,wood,0,.275,0,1.548,.298,1.555,24)
  k.tube(g,honey,0,.432,0,1.578,.087,1.56,24)
  for(let i=-4;i<=4;i++){
    const a=i*.267
    disc(k,group(g,0,0,0,a),p.glow,0,.32,1.538,.068,.042,9)
  }
  stair(k,g,0,1.438)
  k.box(g,navy,0,1.462,-.791,2.649,2.143,.249,.122)
  for(let i=0;i<12;i++){
    const x=(p.rand()-.5)*2.256,y=.788+1.543*p.rand()
    if(Math.abs(x)>.462||Math.abs(y-1.361)>.516)star(k,g,cream,x,y,-.647,.059+p.rand()*.054,4)
  }
  star(k,g,gold,0,1.361,-.503,.438)
  // Overlapping drapes are gathered at the columns. The fan roof is open in front.
  for(const d of [-1,1]){
    k.tube(g,wood,d*1.238,1.407,.322,.106,2.111,.129,10)
    for(let i=0;i<3;i++){
      const x=d*(1.155-i*.104)
      k.oval(g,i%2?p.deep:p.main,x,1.958,.351,.198,.639+i*.129,.205,9).rotation.z=d*(.095+i*.132)
      k.oval(g,i%2?p.deep:p.main,x,.902,.347,.162,.555,.187,9).rotation.z=d*(.071+i*.107)
    }
    k.tube(g,gold,d*1.238,1.303,.351,.274,.123,.274,12)
    k.box(g,navy,d*1.072,.732,.693,.389,.516,.308,.051)
    disc(k,g,cocoa,d*1.072,.732,.851,.143,.072,14)
    disc(k,g,ash,d*1.072,.732,.897,.068,.039,12)
  }
  for(let i=-4;i<=4;i++){
    const x=i*.325,y=2.539+.482*(1-(i/4)**2)
    const c=i%2?p.main:p.light
    k.box(g,c,x,y,-.157,.369,.194,1.777,.081)
    k.oval(g,c,x,y-.162,.659,.194,.218,.122,10)
    k.oval(g,p.glow,x,y-.207,.754,.055,.055,.056,7)
    if(p.snow)k.box(g,chalk,x,y+.12,-.158,.365,.077,1.781,.037)
  }
  k.tube(g,navy,0,.515,.474,.22,.09,.251,12)
  k.tube(g,navy,0,1.023,.474,.031,.962,.044,8)
  k.rod(g,cocoa,[0,1.452,.488],[.252,1.68,.534],.071,.041,9)
  k.oval(g,ash,.271,1.693,.536,.115,.118,.121,9)
  const pennant=group(g,0,3.091,0)
  k.tube(g,wood,0,3.282,0,.025,.428,.03,6)
  solid(k,pennant,red,0,.108,0,[[0,0],[.564,.157],[0,.334]],.041)
  const phase=p.rand()*tau
  moving(k,pennant,t=>pennant.rotation.y=.215+.278*sin(t*2.217+phase))
  return [3.841,1.851]
}
