import * as T from 'three'
import {V,pi,sin,cos,abs,hypot,seed,group,box,loaf,ball,pebble,rod,post,drum,cone,hoop,honey,cream,milk,wood,brass,dark,bark,ink} from './model.js'
import {rim,groundY,streamY,streamWidth,streamDistance} from './terrain.js'

function tree(raw,wind,x,z,size,kind,R){
  const g=group(raw,x,0,z),leaves=group(wind,x,0,z)
  g.scale.setScalar(size);leaves.scale.setScalar(size)
  post(g,bark,0,.797,0,.172,1.59)
  for(let i=0;i<3;i++){
    let a=i*2.094+.5
    rod(g,bark,[0,.31,0],[sin(a)*.347,.044,cos(a)*.347],.073)
    rod(g,wood,[0,.7,0],[sin(a)*.393,1.38,cos(a)*.393],.104)
  }
  if(kind===1){
    for(let j=0;j<3;j++){
      const y=1.51+j*.564,r=1.104-j*.197
      cone(leaves,['pineShade','pine','cap'][j],0,y,0,r,1.54)
      ball(leaves,['pineShade','pine','cap'][j],0,y-.691,0,r*.97,.177,r*.97)
    }
  }else{
    const pal=kind===2?['tree','petal','blossom']:['shade','tree','light']
    const phase=R()*pi
    for(let j=0;j<5;j++){
      const a=j*pi*.4+phase,dx=sin(a),dz=cos(a)
      const y=1.484+R()*.25
      ball(leaves,pal[j%2],dx*.492,y,dz*.492,.711,.73,.721)
      ball(leaves,pal[1],dx*.352,y+.5,dz*.352,.739,.722,.742)
      if(kind===0||j===3){
        const fruit=group(leaves,dx*1.133,y+.05,dz*1.133,a)
        ball(fruit,'fruit',0,0,0,.158,.172,.156)
        pebble(fruit,'hedge',-.045,.165,0,.096,.04,.063).rotation.z=-.44
      }else{
        const cluster=group(leaves,dx*1.112,y+.16,dz*1.112,a)
        for(let n=0;n<3;n++)pebble(cluster,'blossom',.096*sin(n*2.09),.096*cos(n*2.09),.093,.087)
      }
    }
    ball(leaves,pal[2],0,2.421,0,.85,.785,.842)
    for(let j=0;j<6;j++){
      const a=j*1.046+phase
      pebble(leaves,pal[2],.59*sin(a),2.58,.59*cos(a),.334,.238,.316)
    }
  }
}
function lamp(p,x,z,small){
  const g=group(p,x,0,z)
  if(small)g.scale.setScalar(.7)
  post(g,dark,0,.756,0,.059,1.512)
  post(g,ink,0,.138,0,.147,.273)
  post(g,brass,0,.336,0,.077,.156)
  post(g,dark,0,1.33,0,.187,.089)
  post(g,'lamp',0,1.57,0,.154,.405)
  for(let s of [-1,1])post(g,dark,s*.124,1.576,.065,.018,.43)
  cone(g,dark,0,1.88,0,.274,.245)
  ball(g,brass,0,2.033,0,.073)
}
function bridge(p){
  const n=14,start=4.885,L=3.69
  const at=z=>groundY({x:0,z})
  for(let i=0;i<n;i++){
    const z=start+L*(i+.5)/n
    loaf(p,i%3===0?0xbe774d:0xcf8a54,0,at(z)-.066,z,2.166,.118,L/n-.006).rotation.x=-Math.atan2(at(z+.11)-at(z-.11),.22)
  }
  for(let s of [-1,1]){
    let last
    for(let i=0;i<=6;i++){
      const z=start+L*i/6,x=s*1.022,y=at(z)
      if(!(i%2)){
        post(p,0x984f3b,x,y+.222,z,.095,.773)
        post(p,cream,x,y+.614,z,.095,.077)
        ball(p,brass,x,y+.692,z,.102,.094,.102)
      }else post(p,0xa76047,x,y+.235,z,.044,.482)
      if(last){
        rod(p,0x984f3b,[x,last.y+.529,last.z],[x,y+.529,z],.064)
        rod(p,honey,[x,last.y+.252,last.z],[x,y+.252,z],.037)
      }
      last={y,z}
    }
  }
}
function pier(p){
  for(let j=0;j<15;j++){
    const z=10.35+j*.39
    loaf(p,j%2?0xc68345:0xdd9957,0,.07,z,2.22,.19,.375)
    for(let s of [-1,1])post(p,0x88543b,s*.8,.17,z,.031,.014)
  }
  for(let z of [10.6,12.8,15.55])for(let x of [-1.07,1.07]){
    post(p,bark,x,-.07,z,.135,1.45)
    post(p,honey,x,.649,z,.129,.041)
    for(let j=0;j<3;j++)post(p,cream,x,.47+j*.048,z,.154,.042)
  }
  const ring=group(p,-1.07,.635,12.8,-.28)
  hoop(ring,0xe75a38,0,0,0,.354,.354,1.049)
  for(let j=0;j<4;j++){
    const a=j*pi/2
    box(ring,milk,.35*sin(a),.35*cos(a),0,.163,.174,.198).rotation.z=-a
  }
}
function plaza(raw,paths,R){
  const g=group(raw,0,0,1.2)
  for(let i=0;i<38;i++){
    let a=i*2*pi/38
    box(g,i%3===0?0xffe2ad:0xffe7b8,sin(a)*2.39,.018,cos(a)*2.39,.346,.026,.219).rotation.y=a
  }
  // Eight-point wind rose inlaid under the little traveller.
  drum(g,0xd7a368,0,.015,0,1.32,.012)
  drum(g,0xffe5ae,0,.023,0,1.273,.007)
  drum(g,0xf6d699,0,.028,0,1.13,.003)
  for(let j=0;j<8;j++){
    const a=pi*j/4
    const b=group(g,0,.032,0,a)
    const len=j%2?.68:.935
    box(b,j%2?0xe0ad6b:0xb9905e,0,0,.55*len,j%2?.077:.128,.01,len).rotation.y=0
    pebble(b,j%2?0xe0ad6b:0xb9905e,0,.005,len,.112,.011,.11)
  }
  drum(g,0xf4ca85,0,.043,0,.345,.013)
  for(let [i,[x,z]] of paths.entries()){
    const len=hypot(x,z-1.2),a=Math.atan2(x,z-1.2)
    const lane=group(g,0,0,0,a)
    for(let k=2.9;k<len-1.27;k+=.38){
      if(i===6&&k>3.47&&k<7.44)continue
      const dx=R()-.5
      pebble(lane,R()>.4?0xfadfa1:0xecc181,dx,.006,k,.116+.118*R(),.015,.115).rotation.y=R()
    }
  }
}
function trailFoliage(wind,paths,obstacles,R){
  const stems=[0xffefce,0xff7885,0xffae33,0xef998b,0xd9ade0]
  const roads=paths.map(([x,z])=>new T.Line3(V(0,0,1.2),V(x,0,z)))
  const test=V(),closest=V()
  for(let j=0;j<510;j++){
    const x=R()*21-10.5,z=R()*21-10.5
    test.set(x,0,z)
    if(x<0&&x> -4.66&&abs(z-9.08+.496*sin(x*1.25))<.52)continue
    if(hypot(x,z)>rim(Math.atan2(x,z))-.14||hypot(x,z-1.2)<2.99||abs(x)<1.3&&z>2.8)continue
    if(obstacles.some(([u,v,d])=>hypot(x-u,z-v)<d+.1))continue
    if(abs(x)<5.2&&streamDistance(x,z)<.172)continue
    if(roads.some(road=>road.closestPointToPoint(test,true,closest).distanceTo(test)<.922))continue
    if(j%4!==0){
      pebble(wind,j%2?'tree':'light',x,.048,z,.058,.084,.048).rotation.z=.47
      pebble(wind,'moss',x+.083,.054,z,.046,.124,.044).rotation.z=-.488
    }else{
      const y=.164+R()*.13,c=stems[j%5]
      post(wind,'hedge',x,y*.5,z,.018,y)
      for(let n=0;n<5;n++)pebble(wind,c,x+sin(n*1.257)*.079,y,z+cos(n*1.257)*.079,.074,.051,.074)
      pebble(wind,0xf7ba31,x,y+.037,z,.056)
    }
  }
}
function banks(raw,wind,R){
  for(let i=0;i<122;i++){
    const a=pi*i/61,x=5.24*cos(a),z=streamY(x)+Math.sign(sin(a))*streamWidth(x)
    if(abs(x)<1.28)continue
    const r=.056+R()*.124
    if(i%3)pebble(raw,[0x869a95,0xc4b391,0x94a5a2][i%5%3],x,.031,z,r,r*.76,r*.94)
    else for(let j=-1;j<=1;j++){
      const y=.195+R()*.283
      pebble(wind,j===0?'hedge':'tree',x+j*.085,.32*y,z,.044,y*.66,.073).rotation.z=-j*.43
    }
  }
  for(let x of [-3.71,-3.32,2.7,3.19,4.52]){
    const z=streamY(x)+streamWidth(x)*.721
    drum(raw,'shade',x,.05,z,.236,.016,.169)
    for(let k=0;k<4;k++)pebble(raw,0xffacc3,x+.052*sin(k*pi/2),.123,z+.052*cos(k*pi/2),.064,.102,.064)
  }
  for(let j=0;j<6;j++){
    const x=-5.14+.219*j,z=5.487-.099*sin(j)
    ball(raw,j%2?0x6c9386:0x8da398,x,.166,z,.391,.467+.27*R(),.382)
  }
  for(let j=0;j<7;j++){
    const x=-4.711+j*.064
    ball(raw,j%3===0?0x8ce1da:0xcff4ed,x,.314,5.936,.076,.391,.136).rotation.x=-.566
    ball(raw,milk,x,.061,6.164,.11,.073,.11)
  }
}
export function garden(raw,wind,paths,obstacles){
  const R=seed(4841)
  plaza(raw,paths,R);pier(raw);bridge(raw)
  for(let s of [-1,1]){
    lamp(raw,s*1.43,4.92,false);lamp(raw,s*1.422,9.66,true)
    obstacles.push([s*1.43,4.92,.276],[s*1.422,9.66,.239])
  }
  function plant(x,z,r,k){
    tree(raw,wind,x,z,r,k,R)
    obstacles.push([x,z,.59*r])
  }
  for(let j=0;j<32;j++){
    const a=j*pi/16,r=rim(a)-.82,x=r*sin(a),z=r*cos(a)
    if(z>5.2||obstacles.some(([u,v,d])=>hypot(x-u,z-v)<d+1.03))continue
    plant(x,z,.69+R()*.358,j%4===1?2:j%3?0:1)
  }
  for(let [x,z,s,k] of [[-5.78,5.963,.558,1],[5.768,6.013,.536,1],[3.02,9.021,.641,1],[0,-5.51,.637,0]]){
    plant(x,z,s,k)
  }
  for(let sign of [-1,1]){
    for(let j=0;j<3;j++){
      const x=sign*(6.383+j*.36),z=7.71-.41*j
      ball(wind,j===1?'tree':'hedge',x,.257,z,.481,.366,.439)
      for(let k=0;k<4;k++)pebble(wind,j%2?0xf299aa:0xfff2ca,x+sin(k*1.59)*.238,.56,z+cos(k*1.59)*.238,.106,.093,.114)
    }
  }
  for(let i=0;i<7;i++){
    const x=-.33-i*.42,z=9.08-.496*sin(x*1.25)
    pebble(raw,i%2?0xeec48d:0xffdf9f,x,.017,z,.19,.012,.086)
  }
  banks(raw,wind,R)
  for(let i=0;i<61;i++){
    let a=R()*pi*2,r=rim(a)+.478+.408*R()
    const c=[0xfff2d3,0xf09b70,0xe0ba7d,0xf0d9a1][i%4]
    pebble(raw,c,r*sin(a),-.50,r*cos(a),.072+R()*.083,.061,.07+R()*.072)
  }
  trailFoliage(wind,paths,obstacles,R)
}
