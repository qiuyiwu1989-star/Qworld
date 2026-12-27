// Windbell has a tidal shelf, a spring-fed stream running under the timber
// bridge, and a slightly scalloped sand bank. X/Z here are also used by
// navigation, so the visible shoreline and walkable land share one outline.
import * as T from 'three'
import {V,pi,sin,cos,hypot,abs,sqrt,clamp,smooth,mix,seed} from './model.js'

export const rim=a=>11+.55*sin(5*a)+.32*cos(9*a)+1.823*Math.exp(-(((Math.atan2(sin(a),cos(a))+.443)/.211)**2))
export const streamY=x=>6.63+.36*sin(x*1.06-.2)+.12*cos(x*.6)
export const streamWidth=x=>sqrt(Math.max(0,1-(x/5.2)**2))*(1.24-.27*cos(1.19*x)+.12*sin(2.1*x))
export const streamDistance=(x,z)=>abs(streamY(x)-z)-streamWidth(x)
export function walkable(p){
  const {x,z}=p
  if(abs(x)<.93&&z>9&&z<15.75)return true
  if(hypot(x,z)>=rim(Math.atan2(x,z))-.22)return false
  return abs(x)<.97||abs(x)>5.2||streamDistance(x,z)>.13
}
export function groundY(p){
  if(p.z>10.2&&abs(p.x)<1.13)return .17
  if(abs(p.x)<1.08&&p.z>4.86&&p.z<8.6)return .057+.23*sin(pi*(p.z-4.86)/3.74)
  return .055
}
function surface(p,points,indices,colors,uv,mat){
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(points,3))
  if(colors)geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  if(uv)geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.setIndex(indices);geo.computeVertexNormals()
  const mesh=new T.Mesh(geo,mat)
  mesh.receiveShadow=true
  p.add(mesh)
  return mesh
}
function coast(p){
  // A smoothly rounded grass lip over a band of ochre soil and warm quartz.
  const idx=[],pos=[],colors=[],n=180
  const rings=[
    [-.29,-.04,0x7fac48],[.011,-.002,0x89bb55],[.09,-.06,0x7caa54],[.14,-.16,0x81ab58],
    [.12,-.19,0x698e48],[.1,-.23,0x976142],[.12,-.45,0xc1855b],[.2,-.49,0xc18758],
    [.2,-.47,0xe3ae73],[.46,-.47,0xf6d690],[1.08,-.55,0xffe3a3],[1.28,-.65,0xfce5ac],[1.69,-.87,0xffd691]
  ]
  const color=new T.Color()
  rings.forEach(([r,y,c],j)=>{
    for(let i=0;i<n;i++){
      const a=i*2*pi/n
      const drift=r>.24?.11*sin(12*a)+.08*cos(17*a):0
      const len=rim(a)+r+drift
      pos.push(len*sin(a),y,len*cos(a))
      color.set(c).multiplyScalar(.965+.035*cos(25*a)).toArray(colors,colors.length)
      if(j){
        const a=(j-1)*n+i,b=(j-1)*n+(i+1)%n
        idx.push(a,a+n,b,b,a+n,b+n)
      }
    }
  })
  surface(p,pos,idx,colors,null,new T.MeshStandardMaterial({vertexColors:true,roughness:1}))
}
function mask(paths,obstacles){
  // Assemble grass, stamped footpaths, ground contact and little patches of
  // clover once. Seasonal changes only recolour this small atlas.
  const size=544,n=size*size,lanes=new Uint8Array(n),leaves=new Uint8Array(n),shade=new Uint8Array(n)
  const R=seed(341),step=24/size
  const roads=paths.map(([x,z],i)=>{
    const dx=x,dz=z-1.2,len=hypot(dx,dz)
    return [dx/len,dz/len,len,i===6?0:i%2?.105:-.105]
  })
  for(let j=0,k=0;j<size;j++){
    const z=(j+.5)*step-12,rz=z-1.2
    for(let i=0;i<size;i++,k++){
      const x=(i+.5)*step-12
      let distance=8
      for(let a=0;a<roads.length;a++){
        const [ux,uz,len,bend]=roads[a]
        const along=x*ux+rz*uz
        if(along<0||along>len)continue
        const width=a===6?.92:.73
        const r=abs(x*uz-rz*ux-bend*sin(pi*along/len))
        distance=Math.min(distance,r-width)
      }
      const patches=.49+.18*sin(x*2.24+z*.52)+.2*sin(x*.94-z*2.08)+.09*cos(8*x+z)+.05*cos(x*5-z*8)
      distance+=.097*cos(z*4.8+x*4.8)+.06*sin(x*2.6-z*3.1)+.043*(R()-.5)
      if(x<0&&x> -4.1)distance=Math.min(distance,abs(z-9.08+.496*sin(x*1.25))-.46)
      let road=1-smooth((distance+.1)*5)
      const r=hypot(x,rz)
      if(r<2.76)road=1
      if(abs(x)<5.36)road=Math.max(road,1-smooth((streamDistance(x,z)-.04)*5))
      lanes[k]=Math.round(road*255)
      leaves[k]=Math.round(255*clamp((patches-.11)*.68+(R()-.5)*.085))
      shade[k]=Math.round(238+(R()-.4)*12+3*sin(x*5+2*z))
    }
  }
  for(let [u,v,size0] of obstacles){
    const radius=size0>1.5?size0+.7:size0+.59
    const minX=Math.max(0,Math.floor((u-radius+12)/step))
    const maxX=Math.min(size,Math.ceil((u+radius+12)/step))
    const minZ=Math.max(0,Math.floor((v-radius+12)/step))
    const maxZ=Math.min(size,Math.ceil((v+radius+12)/step))
    for(let j=minZ;j<maxZ;j++)for(let i=minX;i<maxX;i++){
      const x=(i+.5)*step-12,z=(j+.5)*step-12
      const t=hypot(x-u,z-v)/radius
      shade[j*size+i]*=.58+.42*smooth(t)
    }
  }
  const tex=new T.DataTexture(new Uint8Array(n*4),size,size,T.RGBAFormat)
  tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipmapLinearFilter;tex.generateMipmaps=true
  const sand=new T.Color(0xf5ce8c)
  return [tex,pal=>{
    const base=new T.Color(pal.lawn),moss=new T.Color(pal.moss),pixels=tex.image.data
    for(let key of ['r','g','b']){
      let k={r:0,g:1,b:2}[key],a=base[key],b=moss[key],c=sand[key]
      for(let i=0;i<n;i++){
        let col=mix(mix(a,b,leaves[i]/255),c,lanes[i]/255)
        pixels[i*4+k]=Math.round(col*shade[i])
      }
    }
    for(let i=0;i<n;i++)pixels[4*i+3]=255
    tex.needsUpdate=true
  }]
}
export function terrain(root,paths,obstacles){
  coast(root)
  const pos=[0,0,0],idx=[],uv=[.5,.5],n=180
  for(let i=0;i<n;i++){
    const a=i*2*pi/n,r=rim(a)+.015
    const x=r*sin(a),z=r*cos(a)
    pos.push(x,0,z);uv.push(x/24+.5,z/24+.5)
    idx.push(0,i+1,1+(i+1)%n)
  }
  const [map,paint]=mask(paths,obstacles)
  surface(root,pos,idx,null,uv,new T.MeshStandardMaterial({map,roughness:1}))
  return paint
}
export function stream(root){
  const pos=[],uv=[],idx=[],n=120
  for(let i=0;i<=n;i++){
    const a=pi*i/n,x=-cos(a)*5.2,z=streamY(x),w=streamWidth(x)
    pos.push(x,.018,z-w,x,.018,z+w)
    uv.push(i/n,0,i/n,1)
    const j=i*2
    if(i>0)idx.push(j-2,j-1,j,j-1,j+1,j)
  }
  const mesh=surface(root,pos,idx,null,uv,new T.MeshStandardMaterial({color:0x50bdc8,roughness:.36}))
  return mesh
}
