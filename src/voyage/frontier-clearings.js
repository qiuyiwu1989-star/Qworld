import {group,tau,cream,chalk,wood,honey,walnut,gold,cocoa} from '../rooms/kit.js'
import {rigid} from './batches.js'
import {prizeTree} from './frontier-flora.js'
import {stream} from './frontier-land.js'

const {sin,cos}=Math

// All of these are non-interactive and local to a single still-unbuilt lot.
// No concealed action or station survives when a clearing is built over.
function spring(k,p,plan){
  const r=stream(plan.seed+371),ice=plan.biome==='snow'
  k.shade(p,0,.017,0,4.23,3.39,.44,0x22472c)
  const basin=group(p,0,.036,.116)
  k.oval(basin,ice?0xafd6e1:0x5c9684,0,.012,0,1.624,.098,1.368,24)
  k.oval(basin,ice?0x96dfef:0x38b6bd,0,.038,0,1.469,.091,1.258,24)
  k.oval(basin,ice?0xa9ecff:0x2e99a5,0,.051,-.056,1.119,.097,.88,24)
  for(let j=0;j<21;j++){
    const a=j*tau/21,u=.228+.131*r()
    const tint=ice?chalk:[0xb6aa89,0xcab88f,0x94a58a][j%3]
    k.oval(basin,tint,1.466*sin(a),.07,1.231*cos(a),u,.16+.089*r(),u*.82,8).rotation.y=a
  }
  const rock=ice?0xb0d8e3:0x7c9584
  for(let i=-1;i<=1;i++){
    const y=i===0?.656:i<0?.44:.351
    k.oval(p,rock,i*.656,y,-.878,.617,y+.136,.584,8)
    k.oval(p,ice?chalk:0x79b746,i*.656,y*1.86+.063,-.89,.513,.165,.472,9)
  }
  const water=k.mat(ice?0xc5fcff:0x82efea,false)
  for(let i=-1;i<=1;i++){
    const x=i*.19
    k.bend(p,water,.124,[x,1.437,-.86],[x,1.384,-.507],[x,1.206,-.302],[x,.18,-.089])
    k.bend(p,k.mat(chalk,false),.026,[x,1.557,-.86],[x,1.5,-.461],[x,1.216,-.185],[x,.223,.045])
  }
  const froth=group(p,.01,.171,-.077)
  for(let i=0;i<15;i++){
    k.oval(froth,i%2?cream:0xc5fff7,r()-.5,0,r()*.426-.139,.149,.058+r()*.119,.151,7)
  }
  rigid(froth)
  k.animate(froth,t=>{froth.scale.y=.969+.169*sin(t*3.1);froth.scale.x=1+.043*cos(t*2.96)})
  for(const d of [-1,1]){
    if(ice)k.oval(basin,chalk,d*.82,.103,.466,.21,.036,.25,8)
    else{
      k.oval(basin,0x7ccf67,d*.781,.099,.466,.219,.039,.196,9)
      k.oval(basin,0xff91a8,d*.781,.172,.466,.101,.096,.097,7)
    }
    for(let i=0;i<4;i++){
      const x=d*(1.041+.166*r()),z=r()*.226-.421
      const tip=[x+d*r()*.235,.526+.341*r(),z]
      k.rod(p,0x527d37,[x,0,z],tip,.024,.039,5)
      k.oval(p,honey,...tip,.052,.131,.06,6)
    }
  }
}

function swing(k,p,plan,lot){
  const post=plan.biome==='snow'?chalk:honey
  prizeTree(k,plan,lot.x-.71,lot.z-.557)
  k.shade(p,.293,.019,.119,3.256,2.016,.329,0x244532)
  for(const d of [-1,1]){
    k.rod(p,wood,[1.337,0,d*.54],[1.34,1.956,-.157],.089,.104,8)
    k.rod(p,wood,[-.301,0,d*.47],[-.292,1.956,-.157],.089,.104,8)
  }
  k.rod(p,walnut,[-.588,1.954,-.164],[1.559,1.954,-.164],.106,.108,8)
  const seat=group(p,.516,1.949,-.158)
  for(let d of [-1,1]){
    k.rod(seat,cream,[d*.473,0,0],[d*.473,-1.36,0],.024,.024,7)
    k.oval(seat,gold,d*.475,-1.309,0,.05,.08,.05,8)
    k.box(seat,wood,d*.479,-1.291,0,.09,.147,.452,.024)
  }
  k.box(seat,post,0,-1.36,0,1.183,.117,.487,.037)
  k.box(seat,0xf07f5b,0,-1.268,0,.845,.103,.461,.051)
  rigid(seat)
  k.animate(seat,t=>seat.rotation.x=-.143+.143*sin(t*1.51))
}
function picnic(k,p){
  k.shade(p,0,.026,0,3.762,2.847,.26,0x23382c)
  const blanket=group(p,.099,.047,.216,-.164)
  for(let i=-3;i<=3;i++)for(let j=-2;j<=2;j++){
    k.box(blanket,(i+j)%2?cream:0xf08c68,i*.343,0,j*.343,.343,.031,.343,0)
  }
  const basket=group(blanket,-.479,.019,-.255,.151)
  k.box(basket,wood,0,.227,0,.86,.46,.601,.103)
  for(let i=0;i<=3;i++)k.box(basket,honey,0,.082+i*.109,0,.896,.068,.615,.031)
  k.bend(basket,cocoa,.038,[-.382,.362,0],[-.32,.725,0],[0,.833,0],[.32,.725,0],[.382,.362,0])
  for(let i=-1;i<=1;i++)k.oval(basket,i?0xf56038:gold,i*.231,.481,i?.076:-.106,.154,.15,.151,8)
  k.tube(blanket,cream,.41,.048,.05,.303,.04,.296)
  k.oval(blanket,honey,.41,.118,.05,.239,.084,.156,10)
  k.oval(blanket,0xdd6048,.287,.192,.037,.074)
  k.tube(blanket,0x387d82,.786,.252,-.405,.16,.465,.161,10)
  k.tube(blanket,cream,.786,.513,-.405,.127,.09,.118,10)
  k.oval(p,0x74ac64,.31,.108,-1.011,.919,.276,.481,9)
  k.oval(p,0x9aba45,-.568,.118,-1.054,.552,.345,.421,9)
}
function fire(k,p,ice){
  k.shade(p,0,.017,0,3.574,2.958,.362)
  for(let i=0;i<9;i++){
    const a=i*tau/9
    k.oval(p,ice?0x8e969e:0x6b697d,.68*sin(a),.084,.68*cos(a),.234,.189,.222,8)
  }
  for(const d of [-1,1]){
    k.rod(p,walnut,[-.498,.189,.317*d],[.498,.193,-.317*d],.117,.119,8)
    k.rod(p,wood,[d*1.239,.248,-.75],[d*1.239,.248,.75],.218,.23,9)
    k.oval(p,honey,d*1.239,.248,.759,.163,.164,.018,9)
    if(ice)k.oval(p,chalk,d*1.239,.434,0,.229,.081,.79,8)
  }
  const flame=group(p,0,.248,0)
  for(const d of [-1,0,1]){
    const h=d?.661:1.046
    k.tube(flame,k.mat(0xff8734,false),d*.161,h*.45,0,.031,h,.216,8).rotation.z=-d*.385
  }
  k.oval(flame,k.mat(0xffeb82,false),0,.239,.185,.236,.347,.164,9)
  k.animate(flame,t=>{
    flame.scale.y=1+.047*sin(t*5.438)+.036*sin(t*3.812)
    flame.rotation.z=.061*cos(t*3.3)
  })
  k.lamp(p,0,.73,.051,2.4,3.617,2.024)
}

export function clearings(k,plan,obstacles){
  for(const lot of plan.vacant){
    const {x,z,yaw,slot}=lot,p=group(k.scene,x,0,z,yaw)
    p.name='空地 · '+slot
    if(slot==='center')spring(k,p,plan)
    else if(slot==='left')swing(k,p,plan,lot)
    else if(plan.biome==='snow'||plan.biome==='night')fire(k,p,plan.biome==='snow')
    else picnic(k,p)
    obstacles.push([x,z,slot==='center'?1.854:1.679])
  }
}
