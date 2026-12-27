// Tiny static model builder. Each instanced primitive has one geometry and one
// draw call, regardless of how many flowers, shutters or shingles use it.
import * as T from 'three'
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'

export const {PI: pi, sin, cos, hypot, abs, sqrt}=Math
export const V=(...v)=>new T.Vector3(...v)
export const mix=(a,b,r)=>a+(b-a)*r
export const clamp=v=>Math.min(1,Math.max(0,v))
export function smooth(t){const v=clamp(t);return v*v*(3-2*v)}
export const seed=n=>()=>((n=Math.imul(n,1664525)+1013904223>>>0)/4294967296)
export const tint=(c,r)=>typeof c==='number'?new T.Color(c).multiplyScalar(r).getHex():pal=>tint(pal[c],r)
export const ink=0x3d4545, bark=0x775041,wood=0xb7744a, honey=0xd59a61,
    ivory=0xfff2d3,cream=0xf6dda4,milk=0xfffbef, dark=0x344a4f, brass=0xf2ae45

const palettes={
  spring:{lawn:0xb9d981,moss:0x6db55d,tree:0x7dc864,light:0xbfe885,shade:0x479e62,
    pine:0x51ac85,pineShade:0x3a8971,petal:0xffbbcc,blossom:0xffdfeb,fruit:0xf89777,cap:0xaed972,hedge:0x519963},
  summer:{lawn:0xa3d873,moss:0x70b955,tree:0x6ebe55,light:0x99d75e,shade:0x439959,
    pine:0x4ca270,pineShade:0x28846c,petal:0x99ca4e,blossom:0xb5de64,fruit:0xff8440,cap:0x91c75a,hedge:0x448e53},
  autumn:{lawn:0xd3ca73,moss:0x92ad50,tree:0xeba247,light:0xf9c552,shade:0xb0683c,
    pine:0x70a674,pineShade:0x3b8062,petal:0xf5804c,blossom:0xffa74b,fruit:0xdc4e30,cap:0xb8b946,hedge:0x9b9c49},
  winter:{lawn:0xd3e7eb,moss:0x9dbec5,tree:0x91aca7,light:0xe7f7ff,shade:0x708e91,
    pine:0x67928e,pineShade:0x35636b,petal:0x8ea9ad,blossom:0xe1f2fe,fruit:0xe45436,cap:0xfdf9f3,hedge:0x547985}
}
export const seasons=Object.keys(palettes)
export const homes={
  mint:{myRoof:0x32846f,myDoor:0xe57038,myStrip:0xdd6247},
  sunset:{myRoof:0xcd5a48,myDoor:0x28746b,myStrip:0x398a7d},
  ocean:{myRoof:0x396da7,myDoor:0xe09a29,myStrip:0xeb9853}
}
export function palette(state){
  return {...palettes[state.season],...homes[state.decor],windows:state.night?0xffcd6a:0x76b4cb,
    flash:state.night?0xffeb93:0xb0dddf,lamp:state.night?0xffdc80:0xfff7ca}
}

export function group(p,x=0,y=0,z=0,rot=0){
  const q=new T.Group()
  q.position.set(x,y,z);q.rotation.y=rot
  p.add(q)
  return q
}
function shape(type,p,c,x,y,z,w,h,d){
  const node=group(p,x,y,z)
  node.userData={type,c};node.scale.set(w,h,d)
  return node
}
export const box=(p,c,x,y,z,w,h,d)=>shape('box',p,c,x,y,z,w,h,d)
export const loaf=(p,c,x,y,z,w,h,d)=>shape('loaf',p,c,x,y,z,w,h,d)
export const ball=(p,c,x,y,z,w,h=w,d=w)=>shape('ball',p,c,x,y,z,w,h,d)
export const pebble=(p,c,x,y,z,w,h=w,d=w)=>shape('pebble',p,c,x,y,z,w,h,d)
export const post=(p,c,x,y,z,w,h,d=w)=>shape('post',p,c,x,y,z,w,h,d)
export const drum=(p,c,x,y,z,w,h,d=w)=>shape('drum',p,c,x,y,z,w,h,d)
export const cone=(p,c,x,y,z,w,h,d=w)=>shape('cone',p,c,x,y,z,w,h,d)
export const pot=(p,c,x,y,z,w,h,d=w)=>shape('pot',p,c,x,y,z,w,h,d)
export const disk=(p,c,x,y,z,w,h=.08,d=w)=>{let q=drum(p,c,x,y,z,w,h,d);q.rotation.x=Math.PI/2;return q}
export const arc=(p,c,x,y,z,w,h=.08,d=w)=>{let q=shape('arch',p,c,x,y,z,w,h,d);q.rotation.x=-Math.PI/2;return q}
export const gable=(p,c,x,y,z,w,h,d)=>shape('gable',p,c,x,y,z,w,h,d)
export const hoop=(p,c,x,y,z,w,h=w,d=w)=>shape('hoop',p,c,x,y,z,w,h,d)
export function rod(p,c,a,b,r){
  const delta=V(...b).sub(V(...a)),mid=V(...a).addScaledVector(delta,.5)
  const m=post(p,c,...mid.toArray(),r,delta.length())
  m.quaternion.setFromUnitVectors(V(0,1,0),delta.normalize())
  return m
}
const make={
  gable:()=>{
    const outline=new T.Shape()
    outline.moveTo(-.5,0);outline.lineTo(0,1);outline.lineTo(.5,0);outline.closePath()
    return new T.ExtrudeGeometry(outline,{depth:1,bevelEnabled:false}).translate(0,0,-.5)
  },
  loaf:()=>new RoundedBoxGeometry(1,1,1,1,.12),
  box:()=>new T.BoxGeometry(1,1,1),
  ball:()=>new T.SphereGeometry(1,10,7),
  pebble:()=>new T.SphereGeometry(1,5,4),
  post:()=>new T.CylinderGeometry(1,1,1,7),
  drum:()=>new T.CylinderGeometry(1,1,1,20),
  pot:()=>new T.CylinderGeometry(1,.71,1,11),
  cone:()=>new T.CylinderGeometry(.05,1,1,12),
  arch:()=>new T.CylinderGeometry(1,1,1,16,1,false,-pi/2,pi),
  hoop:()=>new T.TorusGeometry(1,.086,5,24)
}
const seasonColor=(ink,pal)=>typeof ink==='number'?ink:typeof ink==='function'?ink(pal):pal[ink]
// The extra shadow layer deliberately excludes the moving robots. Otherwise a
// static shadow map leaves ghost silhouettes behind when they go for a walk.
// A depth-aware cutaway follows the player only through nearer scenery.
// View-space units keep the opening the same size as the traveller at any
// zoom. No alpha dithering, sorting or visibility toggles on moving edges.
function cutaway(material,focus){
  const compile=material.onBeforeCompile,key=material.customProgramCacheKey()
  material.onBeforeCompile=(shader,renderer)=>{
    compile.call(material,shader,renderer)
    shader.uniforms.traveller=focus
    shader.vertexShader='uniform vec4 traveller; varying vec3 playerDelta;\n'+shader.vertexShader.replace('#include <fog_vertex>',`
      playerDelta = traveller.w>0. ? mvPosition.xyz - (viewMatrix * traveller).xyz : vec3(0.);
      #include <fog_vertex>`)
    shader.fragmentShader='varying vec3 playerDelta;\n'+shader.fragmentShader.replace('#include <clipping_planes_fragment>',`
      #include <clipping_planes_fragment>
      vec2 offset = playerDelta.xy * vec2(1.1, .89);
      float radius = 1.129 * smoothstep(.423,1.204,playerDelta.z);
      float margin=dot(offset,offset)-radius*radius;
      if(margin < 0.) discard;
      float cutRim=radius*(1.-smoothstep(.012,.164,margin));
    `).replace('#include <opaque_fragment>',`
      outgoingLight = mix(outgoingLight,vec3(1.,.9,.65),cutRim*.34);
      #include <opaque_fragment>`)
  }
  material.customProgramCacheKey=()=> 'traveller-v2'+key
}
export function instances(raw,parent,{wind,focus,cast=true,receive=true}={}){
  const bank=new Map(), material=new T.MeshStandardMaterial({roughness:.9}), glass=new T.MeshBasicMaterial()
  if(wind){
    material.onBeforeCompile=shader=>{
      shader.uniforms.isleWind=wind
      shader.vertexShader='uniform vec2 isleWind;\n'+shader.vertexShader.replace('#include <project_vertex>',`
        vec4 islePos = instanceMatrix * vec4(transformed,1.);
        float phase = islePos.x * .85 + islePos.z * .38 + isleWind.x;
        float w = clamp(islePos.y * .7, 0., 1.);
        float swing = (sin(phase) + .28 * sin(phase * 3.1)) * isleWind.y * w;
        islePos.xz += vec2(swing, swing*.36);
        vec4 mvPosition = modelViewMatrix * islePos;
        gl_Position = projectionMatrix * mvPosition;`)
    }
    material.customProgramCacheKey=()=> 'waving-leaves-v2'
  }
  if(focus){cutaway(material,focus);cutaway(glass,focus)}
  raw.updateMatrixWorld(true)
  raw.traverse(o=>{
    const {type,c}=o.userData
    if(!type)return
    const lit=c==='windows'||c==='flash'||c==='lamp'
    const key=type+(lit?'-light':'')
    if(!bank.has(key))bank.set(key,{type,lit,parts:[]})
    bank.get(key).parts.push([o.matrixWorld,c])
  })
  const meshList=[],col=new T.Color()
  for(let [name,{type,parts,lit}] of bank){
    const mesh=new T.InstancedMesh(make[type](),lit?glass:material,parts.length)
    mesh.name=name
    mesh.castShadow=cast&&!lit;mesh.receiveShadow=receive&&!lit
    mesh.layers.enable(2)
    const colors=parts.map(([matrix,c],i)=>{mesh.setMatrixAt(i,matrix);return c})
    mesh.computeBoundingSphere()
    parent.add(mesh)
    meshList.push({mesh,colors})
  }
  raw.clear()
  return pal=>{
    for(let {mesh,colors} of meshList){
      colors.forEach((c,i)=>mesh.setColorAt(i,col.set(seasonColor(c,pal))))
      mesh.instanceColor.needsUpdate=true
    }
  }
}
