import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {navigation,travel,turn,distance,placeMarks} from '../src/world/navigation.js'

const {PI,abs,sin,cos,atan2,hypot}=Math
const delta=(a,b)=>atan2(sin(b-a),cos(b-a))
const point=(x,z)=>new Vector3(x,0,z)

test('正后方在 ±π 边界轻微波动时，只转一趟，不会每帧反向',()=>{
 for(const sign of [-1,1])for(const dt of [1/120,1/60,1/30,.1]){
   let yaw=0,reversals=0,direction=0,arc=0
   for(let j=0;j<Math.ceil(2/dt);j++){
     const target=(j%2?-sign:sign)*(PI-.0002)
     const next=turn(yaw,target,dt),d=next-yaw
     assert(abs(d)<=dt*6+.00001)
     if(abs(d)>.001){
       if(direction&&Math.sign(d)!==direction)reversals++
       direction=Math.sign(d)
     }
     arc+=abs(d);yaw=next
   }
   assert.equal(reversals,0)
   assert(arc<PI+.05)
   assert(abs(delta(yaw,PI))<.001)
 }
})
test('跨越角度边界时按最短路径转动，处理角度超出一圈的连续输入',()=>{
 for(const turns of [-3,-1,0,1,4]){
   const start=turns*2*PI+PI-.032
   let yaw=start
   for(let i=0;i<90;i++)yaw=turn(yaw,-PI+.043,1/60)
   assert(abs(yaw-start-.075)<.00001)
   assert.equal(turn(yaw,0,0),yaw)
 }
})
test('沿着几乎正北的小路行走，航向跨越 ±π 时不反复掉头',()=>{
 const pos=point(0,0)
 const steps=[point(0,-1),point(.001,-2),point(-.001,-3),point(.001,-4),point(0,-5)]
 const heading={value:0}
 let yaw=0,ticks=0,rotated=0
 while(steps.length&&ticks<500){
   const dt=[.016,.031,.055,.086][ticks++%4]
   const d=travel(pos,steps,2.35*dt,heading)
   const next=turn(yaw,heading.value,dt)
   assert(d<=2.35*dt+.00001)
   assert(abs(next-yaw)<=dt*6+.00001)
   rotated+=abs(next-yaw);yaw=next
 }
 assert.equal(steps.length,0)
 assert(rotated<PI+.05)
 assert(distance(pos,point(0,-5))<.001)
})
test('绕开栅栏走向同伴，中途改道与连续小拐角都遵守单帧转向上限',()=>{
 const free=p=>hypot(p.x,p.z)<9&&!(abs(p.x)<1.26&&abs(p.z)<1.02)
 const route=navigation(free,.24),p=point(-6,0),heading={value:PI/2}
 let yaw=heading.value,steps=route(p,point(6,.2))
 assert(steps.length>1)
 for(let i=0;i<480&&steps.length;i++){
   if(i===53)steps=route(p,point(-4,3))
   const dt=i%5===0?.1:1/60
   travel(p,steps,2.65*dt,heading)
   const next=turn(yaw,heading.value,dt)
   assert(abs(next-yaw)<=dt*6+.00001)
   assert(free(p));yaw=next
 }
 assert(distance(p,point(-4,3))<.01)
})

test('同屏六人和两处地点，状态文字变长时名签避开身体及相邻按钮',()=>{
 for(const w of [320,375,390,430]){
   const actors=[[.326,426],[.363,394],[.56,365],[.44,365],[.637,394],[.674,426]]
   const avoid=actors.map(([x,y])=>({left:x*w-9,right:x*w+9,top:y-8,bottom:y+13}))
   const captions=[[-45,31],[-43,-3],[15,-27],[-15,-27],[43,-3],[45,31]]
   for(const extra of [0,18,33]){
     const items=actors.map(([x,y],i)=>({
       width:[51,73,60,56,56,57][i]+extra,height:29,dx:captions[i][0],dy:captions[i][1],
       around:true,ax:x*w,ay:y-5
     }))
     items.push({width:56,height:29,dx:0,dy:-6,ax:.348*w,ay:470},
                {width:45,height:29,dx:0,dy:-6,ax:.605*w,ay:511})
     placeMarks(items,avoid,w,840)
     const rectangles=avoid.slice()
     for(const item of items){
       const {x,y,width,height}=item
       const left=x-width/2,right=x+width/2,top=y-height
       assert(left>=4&&right<=w-4&&top>=3&&y<837)
       for(const b of rectangles){
         const overlapX=Math.min(right,b.right)-Math.max(left,b.left)
         const overlapY=Math.min(y,b.bottom)-Math.max(top,b.top)
         assert(Math.min(overlapX,overlapY)<1e-6)
       }
       rectangles.push({left,right,top,bottom:y})
     }
   }
 }
})

test('散步伙伴让出头顶后，名签会回到本人上方，不滞留在另一侧',()=>{
 for(const dt of [.025,.033,.049,.066,.083,.1]){
  const occupant={left:699,right:765,top:156,bottom:275}
  const mark={ax:640,ay:254,dx:0,dy:-6,width:64,height:31}
  const prior={...mark,x:797,y:248}
  mark.last=prior
  for(let i=0;i<28;i++){
   placeMarks([mark],[occupant],1280,810,dt)
   assert(mark.x+32<=occupant.left||mark.x-32>=occupant.right||mark.y<=occupant.top)
   mark.last={...prior,x:mark.x,y:mark.y}
  }
  assert(abs(mark.x-mark.ax)<1,'名签仍在 '+mark.x)
  assert(abs(mark.y-248)<1)
 }
})

test('手机旋转时，工作名签在可行范围内分几帧跟随，不跳到目标或停在旧屏幕坐标',()=>{
 // A left-hand badge is moving down and to the right relative to its anchor.
 const m={width:60,height:42,around:true,ax:155,ay:382,dx:-39,dy:5,
  last:{x:111,y:369,ax:159,ay:379,dx:-48,dy:-10}}
 for(let i=0;i<5;i++){
  const p=m.last
  placeMarks([m],[],375,840,.1)
  const change=hypot(m.x-p.x-m.ax+p.ax,m.y-p.y-m.ay+p.ay)
  assert(change<17,'名签相对本人跳动 '+change)
  m.last={x:m.x,y:m.y,ax:m.ax,ay:m.ay,dx:m.dx,dy:m.dy}
 }
 assert(hypot(m.x-m.ax-m.dx,m.y-m.ay-m.dy)<.3)
})
