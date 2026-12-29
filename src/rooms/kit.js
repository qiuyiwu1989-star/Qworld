import * as T from 'three'
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js'

export const pi=Math.PI, tau=2*pi, V=(...args)=>new T.Vector3(...args)
export const wood=0x99563b, cocoa=0x663b31, walnut=0x753d2b, honey=0xe8a35e, ash=0xf2c180,
 cream=0xffebc5, chalk=0xfff7e9, gold=0xffbd3e, navy=0x224358, teal=0x258a78,
 red=0xe45f43, leaf=0x519d58, pink=0xfc9770, blue=0x4796ba, ink=0x352536
export const themes={
  mint:{wall:0xbcdfc4,base:0x478974,deep:0x24705b,pop:0xff8a55,pillow:0xffd552,mid:0x62b698,light:0xe6f2bb},
  sunset:{wall:0xffdcad,base:0xd16949,deep:0x973d36,pop:0x6fb09c,pillow:0xffd05c,mid:0xea845b,light:0xffe39e},
  ocean:{wall:0xbad9e1,base:0x4587aa,deep:0x254e77,pop:0xff914e,pillow:0x9edfc8,mid:0x60b4cb,light:0xecf5de}
}
const axis=V(0,1,0)
export function group(parent,x=0,y=0,z=0,yaw=0){
  const g=new T.Group()
  parent.add(g);g.position.set(x,y,z);g.rotation.y=yaw
  return g
}
export function kit(opts,{part=false}={}) {
  const scene=part?new T.Group():new T.Scene(),theme=Object.hasOwn(themes,opts.decor)?themes[opts.decor]:themes.mint,night=!!opts.night
  let seed=6417
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const frames=[],anchors=[],textures=new Set(),materials=new Map(),geometries=new Map()
  function mat(color,lit=true){
    const key=color+':'+lit
    if(!materials.has(key))materials.set(key,lit
      ?new T.MeshStandardMaterial({color,roughness:.84})
      :new T.MeshBasicMaterial({color}))
    return materials.get(key)
  }
  function geo(name,f){
    if(!geometries.has(name))geometries.set(name,f())
    return geometries.get(name)
  }
  function mesh(p,c,g,x,y,z){
    const m=new T.Mesh(g,c.isMaterial?c:mat(c))
    p.add(m);m.position.set(x,y,z)
    return m
  }
  function box(p,c,x,y,z,w,h,d,r=.025,detail=1){
    let shape
    if(r)shape=geo('b'+[w,h,d,r,detail],()=>new RoundedBoxGeometry(w,h,d,detail,r))
    else shape=geo('b',()=>new T.BoxGeometry())
    const m=mesh(p,c,shape,x,y,z)
    if(!r)m.scale.set(w,h,d)
    return m
  }
  function oval(p,c,x,y,z,w,h=w,d=w,n=14){
    const m=mesh(p,c,geo('s'+n,()=>new T.SphereGeometry(1,n,Math.ceil(n*.65))),x,y,z)
    m.scale.set(w,h,d);return m
  }
  function tube(p,c,x,y,z,r,h,b=r,n=24){
    const g=geo('t'+[r,b,n],()=>new T.CylinderGeometry(r,b,1,n))
    const m=mesh(p,c,g,x,y,z);m.scale.y=h
    return m
  }
  function ring(p,c,x,y,z,r,thick,flat=false,n=36){
    const g=geo('o'+[r,thick,n],()=>new T.TorusGeometry(r,thick,7,n)),m=mesh(p,c,g,x,y,z)
    if(flat)m.rotation.x=pi/2
    return m
  }
  function rod(p,c,a,b,r,bottom=r,n=10){
    const u=V(...a),v=V(...b),d=v.clone().sub(u)
    const m=tube(p,c,...u.lerp(v,.5).toArray(),r,d.length(),bottom,n)
    m.quaternion.setFromUnitVectors(axis,d.normalize())
    return m
  }
  function bend(p,c,r,...points){
    const curve=new T.CatmullRomCurve3(points.map(a=>V(...a)))
    return mesh(p,c,new T.TubeGeometry(curve,points.length*4,r,7),0,0,0)
  }
  function texture(w,h,draw){
    const cv=document.createElement('canvas');cv.width=w;cv.height=h
    draw(cv.getContext('2d'),w,h)
    const map=new T.CanvasTexture(cv)
    map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;textures.add(map)
    return map
  }
  function plane(p,map,x,y,z,w,h,flat=false,unlit=false){
    const props={map,transparent:true,depthWrite:false}
    const m=mesh(p,unlit?new T.MeshBasicMaterial(props):new T.MeshStandardMaterial(props),
      geo('plane',()=>new T.PlaneGeometry()),x,y,z)
    m.scale.set(w,h,1)
    if(flat)m.rotation.x=-pi/2
    return m
  }
  let falloff
  const soft=()=>falloff??=texture(128,128,g=>{
    const grad=g.createRadialGradient(64,64,0,64,64,64)
    for(const [at,op] of [[0,1],[.35,.85],[.65,.4],[.9,.08],[1,0]])grad.addColorStop(at,'rgba(255,255,255,'+op+')')
    g.fillStyle=grad;g.fillRect(0,0,128,128)
  })
  function shade(p,x,y,z,w,d,opacity=.35,color=0x643021){
    const m=plane(p,soft(),x,y+.004,z,w,d,true,true)
    m.material.color.set(color);m.material.opacity=opacity
    return m
  }
  function lamp(p,x,y,z,strength=3,distance=4,halo=.85,color=0xffb558){
    if(strength){
      const l=new T.PointLight(color,strength*(night?1:.38),distance)
      p.add(l);l.position.set(x,y,z)
    }
    const m=new T.Sprite(new T.SpriteMaterial({map:soft(),color,transparent:true,opacity:night?.39:.18,blending:T.AdditiveBlending,depthWrite:false}))
    p.add(m);m.position.set(x,y,z);m.scale.setScalar(halo)
    return m
  }
  function animate(obj,fn){
    if(obj)obj.userData.moves=true
    frames.push(fn)
    return obj
  }
  function mark(g,id,title,x,y,z){
    g.userData.action=id
    anchors.push({id,title,group:g,position:V(x,y,z)})
  }
  // Batch each static pick group independently so ray hits still identify the furniture.
  function bake(){
    scene.updateMatrixWorld(true)
    const buckets=new Map(),remove=[],dispose=new Set()
    for(const a of anchors)a.position.applyMatrix4(a.group.matrixWorld)
    scene.traverse(m=>{
      let p=m,action,dynamic=false
      while(p){
        action ||= p.userData.action
        dynamic ||= p.userData.moves
        p=p.parent
      }
      if(!m.isMesh&&!m.isSprite)return
      if(action)m.userData.action=action
      if(!m.isMesh||dynamic||m.material.transparent||m.material.map)return
      const lit=!m.material.isMeshBasicMaterial, key=(action||'')+':'+lit
      if(!buckets.has(key))buckets.set(key,{geos:[],lit,action})
      let g=m.geometry.index?m.geometry.toNonIndexed():m.geometry.clone()
      g.applyMatrix4(m.matrixWorld)
      for(const k of Object.keys(g.attributes))if(k!=='position'&&k!=='normal')g.deleteAttribute(k)
      const c=m.material.color,arr=new Float32Array(g.attributes.position.count*3)
      for(let j=0;j<arr.length;j+=3)c.toArray(arr,j)
      g.setAttribute('color',new T.BufferAttribute(arr,3))
      buckets.get(key).geos.push(g);remove.push(m);dispose.add(m.geometry)
    })
    for(const m of remove)m.removeFromParent()
    for(const {geos,lit,action} of buckets.values()){
      const m=mesh(scene,lit?new T.MeshStandardMaterial({vertexColors:true,roughness:.82}):
        new T.MeshBasicMaterial({vertexColors:true}),mergeGeometries(geos),0,0,0)
      m.userData.action=action
      for(const g of geos)g.dispose()
    }
    scene.traverse(m=>{if(m.geometry)dispose.delete(m.geometry)})
    for(const geo of dispose)geo.dispose()
    geometries.clear()
    return scene
  }
  function dispose(){
    const trash=new Set([...textures,...materials.values(),...geometries.values()])
    scene.traverse(m=>{
      if(m.geometry&&!m.isSprite)trash.add(m.geometry)
      if(m.material)trash.add(m.material)
    })
    for(const item of trash)item.dispose()
    scene.background=null;scene.clear();frames.length=anchors.length=0
  }
  const tools={scene,theme,night,opts,rand,mat,mesh,oval,box,tube,ring,rod,bend,texture,plane,shade,lamp,
    animate,frames,mark,anchors,bake,dispose}
  // A replaceable building shares the host's lighting. Keep its geometry,
  // materials, labels and callbacks isolated so removal has one owner.
  if(part)return tools
  scene.background=texture(512,512,(g,w,h)=>{
    const grad=g.createRadialGradient(.43*w,.41*h,0,.43*w,.41*h,.88*w)
    const palette=night?['#324760','#162d44','#0c1d2d']:['#fff4ce','#ebdcbd','#ceb69c']
    palette.forEach((c,i)=>grad.addColorStop(i/2,c))
    g.fillStyle=grad;g.fillRect(0,0,w,h)
    for(let i=0;i<120;i++){
      g.fillStyle='rgba(255,255,240,'+(rand()*(night?.45:.28))+')'
      g.beginPath();g.arc(rand()*w,rand()*h,.3+rand()*1.3,0,tau);g.fill()
    }
  })
  const sky=new T.HemisphereLight(night?0xabc4ff:0xfff8e7,night?0xf5a880:0xffc49a,night?1.13:1.85)
  const sun=new T.DirectionalLight(night?0x9dbeff:0xfff4db,night?.62:1.75)
  sun.position.set(4.5,7,3)
  const edge=new T.DirectionalLight(night?0xa0cfff:0xffedd6,night?.6:.8)
  edge.position.set(-3,6,-3)
  scene.add(sky,sun,edge)
  if(night){
    const bounce=new T.PointLight(0xffcc84,6.6,7.65,1.68)
    bounce.position.set(.3,3.534,1.221);scene.add(bounce)
  }
  return tools
}
