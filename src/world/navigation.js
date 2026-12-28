import {Vector3 as V} from 'three'
export const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
export function navigation(free,grid=.33){
 const nodes=[],map=new Map()
 const id=(x,z)=>x*300+z
 for(let x=-42;x<=42;x++)for(let z=-40;z<50;z++){
  let p=new V(grid*x,0,grid*z)
  if(!free(p))continue
  let node={x,z,p,n:nodes.length,edges:[]};nodes.push(node);map.set(id(x,z),node)
 }
 for(let n of nodes)for(let [dx,dz] of [[0,1],[0,-1],[1,0],[-1,0],[1,1],[1,-1],[-1,1],[-1,-1]]){
  const end=map.get(id(n.x+dx,n.z+dz))
  if(!end||dx*dz&&(!map.has(id(n.x+dx,n.z))||!map.has(id(n.x,n.z+dz))))continue
  n.edges.push(end)
 }
 function nearest(p){
  let center=map.get(id(Math.round(p.x/grid),Math.round(p.z/grid)))
  if(center)return center
  let min=Infinity,result
  for(const node of nodes){const d=distance(node.p,p);if(d<min){min=d;result=node}}
  return result
 }
 const parent=new Int32Array(nodes.length),q=new Int32Array(nodes.length),sample=new V()
 function straight(from,to){
  const count=Math.ceil(distance(from,to)/.105)
  for(let i=1;i<=count;i++)if(!free(sample.lerpVectors(from,to,i/count)))return false
  return true
 }
 return (from,to)=>{
  if(straight(from,to)&&free(to))return [to.clone()]
  const start=nearest(from),end=nearest(to)
  if(!start||!end)return []
  parent.fill(-1);parent[start.n]=start.n
  let len=1;q[0]=start.n
  for(let i=0;i<len&&parent[end.n]<0;i++){
   let p=nodes[q[i]]
   for(const next of p.edges)if(parent[next.n]<0){q[len++]=next.n;parent[next.n]=p.n}
  }
  if(parent[end.n]<0)return []
  let points=free(to)&&straight(end.p,to)?[to.clone()]:[]
  for(let i=end.n;i!==start.n;i=parent[i])points.push(nodes[i].p)
  points.push(start.p)
  let last=from,route=[]
  while(points.length){
   let i=0
   while(i<points.length-1&&!straight(last,points[i]))i++
   last=points[i];route.push(last);points.length=i
  }
  return route
 }
}
export function travel(p,steps,budget,heading){
 let total=0
 while(steps.length&&budget>0){
  const last=steps[0],len=distance(last,p)
  if(len<.001){steps.shift();continue}
  const dx=(last.x-p.x)/len,dz=(last.z-p.z)/len,d=Math.min(len,budget)
  p.x+=dx*d;p.z+=dz*d
  heading.value=Math.atan2(dx,dz);budget-=d;total+=d
  if(d===len)steps.shift()
 }
 return total
}
export function turn(from,to,dt){
 const a=Math.atan2(Math.sin(to-from),Math.cos(to-from))
 return from+Math.max(-dt*6,Math.min(dt*6,a*(1-Math.exp(-dt*12))))
}

// A label uses its centre X and bottom Y, as does the CSS transform. Test the
// nearest free horizontal span at each obstacle edge. This permits small side
// steps in a crowded view instead of repeatedly stacking unrelated names.
export function placeMarks(items,avoid,w,h,dt=.04){
 const clamp=(x,lo,hi)=>Math.max(lo,Math.min(x,hi))
 const boxes=avoid.slice().sort((a,b)=>a.left-b.left)
 const keep=Math.exp(-dt*15)
 for(const m of items){
  const half=m.width*.5,L=half+5,R=w-half-5
  const top=m.height+4,bottom=m.around?h-7:Math.min(h-7,m.ay-3)
  if(top>bottom||L>R)continue
  const previous=m.last
  const connected=previous&&Math.hypot(previous.ax-m.ax,previous.ay-m.ay)<64
  // Remember the relative displacement, never a stale absolute screen point.
  const x0=m.ax+m.dx,y0=m.ay+m.dy
  // A passer-by can leave a caption trapped on the far side of a face.
  // Re-anchor only after a large displacement and a clear margin, so a
  // small edge motion never toggles between two otherwise valid positions.
  const far=connected&&Math.abs(previous.x-previous.ax-previous.dx)>Math.max(78,m.width*1.5)
  const clear=far&&x0>=L&&x0<=R&&y0>=top&&y0<=bottom&&boxes.every(a=>
    x0+half+5<=a.left||x0-half-5>=a.right||y0+2<=a.top||y0-m.height-2>=a.bottom)
  const mix=connected&&!clear?keep:0
  const x=clamp(x0+(connected?previous.x-previous.ax-previous.dx:0)*mix,L,R)
  const y=clamp(y0+(connected?previous.y-previous.ay-previous.dy:0)*mix,top,bottom)
  let best=Infinity,limit=false,px,py
  const radius=14
  function candidate(cx,cy){
   const score=(cx-x)**2+(cy-y)**2*1.13
   if(score>=best)return
   m.x=cx;m.y=cy;best=score
  }
  function scan(cy){
   if(cy<top||cy>bottom||(cy-y)**2*1.13>=best)return
   let start=L,right=R
   if(limit){
    const dx2=radius**2-(cy-py)**2
    if(dx2<0)return
    const dx=Math.sqrt(dx2)
    start=Math.max(L,px-dx);right=Math.min(R,px+dx)
    if(start>right)return
   }
   for(const a of boxes){
    // Keep strict edges for faces and controls. Captions already have a
    // 3px gap. Test their lower edge in the same coordinates as scan()
    // so subtracting the height cannot round a valid slot out of reach.
    if(cy<=a.top||(a.padded?cy>=a.bottom+m.height:cy-m.height>=a.bottom))continue
    const end=Math.min(a.left-half,right)
    if(start<=end)candidate(clamp(x,start,end),cy)
    start=Math.max(start,a.right+half)
    if(start>right)return
   }
   candidate(clamp(x,start,right),cy)
  }
  scan(y)
  if(best>.0001){
   for(const a of boxes){
    scan(a.top)
    scan(a.bottom+m.height)
   }
  }
  if(best===Infinity)continue
  // On a phone the full status badge swings around its owner's face.
  // Prefer a short, unobstructed step relative to that moving face. If the
  // entire reachable disk is blocked, keep the original collision-free slot.
  if(m.around&&connected&&!clear){
   px=m.ax+previous.x-previous.ax;py=m.ay+previous.y-previous.ay
   const d=Math.hypot(m.x-px,m.y-py)
   if(d>radius){
    const fallbackX=m.x,fallbackY=m.y
    limit=true;best=Infinity
    scan(py+(fallbackY-py)*radius/d)
    scan(py);scan(y)
    for(const a of boxes){
     scan(a.top);scan(a.bottom+m.height)
    }
    if(best===Infinity){m.x=fallbackX;m.y=fallbackY}
   }
  }
  const box={padded:true,left:m.x-half-3,right:m.x+half+3,top:m.y-m.height-3,bottom:m.y+3}
  let i=boxes.length
  while(i>0&&boxes[i-1].left>box.left)i--
  boxes.splice(i,0,box)
 }
 return items
}
