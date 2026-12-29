import * as T from 'three'
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js'

export const colors=[0x03afef,0xff741e,0x4964ee,0x11c3a8,0x913ff2,0xff4d53,0xffbd13]
const pi=Math.PI,cache=new Map(),V=(...p)=>new T.Vector3(...p)
function shared(key,fn){if(!cache.has(key))cache.set(key,fn());return cache.get(key)}
const enamel=(color,roughness=.27,clearcoat=.66)=>new T.MeshPhysicalMaterial({color,roughness,metalness:.065,clearcoat,clearcoatRoughness:.235})
const graphite=new T.MeshStandardMaterial({color:0x18243f,roughness:.50,metalness:.12})
const porcelain=enamel(0xf4faff,.27,.49)
const display=new T.MeshPhysicalMaterial({color:0x0b1230,emissive:0x050b1a,metalness:.09,roughness:.285,clearcoat:.39,clearcoatRoughness:.22,envMapIntensity:.27})
const frost=new T.MeshBasicMaterial({color:0xe1ffff,toneMapped:false})
const ice=new T.MeshBasicMaterial({color:0x51e6ff,toneMapped:false})
const beam=new T.MeshBasicMaterial({color:0x2f789d,toneMapped:false})
function part(p,geo,m,x,y,z){
  const o=new T.Mesh(geo,m);o.position.set(x,y,z);p.add(o);return o
}
function group(p,x=0,y=0,z=0){
  const o=new T.Group();o.position.set(x,y,z);p.add(o);return o
}
function box(p,m,x,y,z,w,h,d,r,seg=1){
  return part(p,shared('b'+[w,h,d,r,seg],()=>new RoundedBoxGeometry(w,h,d,seg,r)),m,x,y,z)
}
function oval(p,m,x,y,z,w,h=w,d=w,n=14){
  const o=part(p,shared('o'+n,()=>new T.SphereGeometry(1,n,Math.round(n*.65))),m,x,y,z)
  o.scale.set(w,h,d);return o
}
function wheel(p,m,x,y,z,r,h,axis='y',n=22){
  const o=part(p,shared('d'+[r,h,n],()=>new T.CylinderGeometry(r,r,h,n)),m,x,y,z)
  if(axis==='x')o.rotation.z=pi/2
  if(axis==='z')o.rotation.x=pi/2
  return o
}
function link(p,m,a,b,r){
  const u=V(...a),v=V(...b),delta=v.clone().sub(u)
  const o=wheel(p,m,...u.lerp(v,.5).toArray(),r,delta.length(),'y',10)
  o.quaternion.setFromUnitVectors(V(0,1,0),delta.normalize())
  return o
}
// Continuous convex, softly squared display. The eye elements sit on its dome.
function panel(p,m,y,z,w,h,depth){
  const geo=shared('p'+[w,h,depth],()=>{
    const pts=[0,0,depth],idx=[],N=64,sign=x=>Math.sign(x)*Math.sqrt(Math.abs(x))
    for(let j=0;j<7;j++){
      const theta=(j+1)*pi/14,r=Math.sin(theta)
      for(let i=0;i<N;i++){
        const a=i*2*pi/N,ii=1+j*N+i,jj=1+j*N+(i+1)%N
        pts.push(w*r*sign(Math.cos(a)),h*r*sign(Math.sin(a)),depth*Math.cos(theta))
        if(!j)idx.push(0,ii,jj)
        else idx.push(ii-N,ii,jj,ii-N,jj,jj-N)
      }
    }
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pts,3));g.setIndex(idx);g.computeVertexNormals();return g
  })
  return part(p,geo,m,0,y,z)
}
// Keep pivots for walking and gestures separate and bake static details locally.
function bake(g){
  const buckets=new Map()
  for(const o of [...g.children]){
    if(!o.isMesh)continue
    if(!buckets.has(o.material))buckets.set(o.material,[])
    const geo=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone()
    o.updateMatrix();geo.applyMatrix4(o.matrix)
    for(const k of Object.keys(geo.attributes))if(k!=='position'&&k!=='normal')geo.deleteAttribute(k)
    buckets.get(o.material).push(geo)
    g.remove(o)
  }
  for(const [m,arr] of buckets){
    const q=part(g,arr.length===1?arr[0]:mergeGeometries(arr),m,0,0,0)
    q.castShadow=!m.isMeshBasicMaterial;q.receiveShadow=!m.isMeshBasicMaterial
  }
}
export function bot(parent,index=0){
  index=((index%7)+7)%7
  const coat=shared('c'+index,()=>enamel(colors[index],.24,.72))
  const root=group(parent),body=group(root,0,.34,0),head=group(body,0,.696,.01)
  const eyes=group(head,0,-.04,.412),arms=[],legs=[]
  // Helmet, inset OLED surround, headphones and a rear service panel.
  box(head,coat,0,.01,-.032,.917,.711,.672,.241,4)
  box(head,graphite,0,.001,-.348,.45,.225,.05,.024,2)
  box(head,coat,0,.001,-.371,.427,.202,.035,.017)
  for(let i=-1;i<=1;i++)box(head,graphite,0,.002+i*.041,-.389,.223,.015,.011,.005)
  panel(head,graphite,-.033,.228,.435,.274,.192)
  panel(head,display,-.033,.267,.419,.257,.162)
  for(const j of [-1,1]){
    wheel(head,graphite,j*.448,.009,-.018,.171,.097,'x',32)
    wheel(head,porcelain,j*.496,.009,-.018,.129,.018,'x',28)
    oval(head,coat,j*.507,.009,-.018,.043,.12,.12,20)
    if(index===2||index===3||index===6)wheel(head,graphite,j*.55,.009,-.018,.042,.009,'x',18)
    oval(eyes,beam,.158*j,.003,.006,.056,.096,.013)
    oval(eyes,ice,.158*j,.005,.013,.052,.093,.019,18)
    oval(eyes,frost,.158*j,.008,.021,.048,.085,.017,18)
    if(index===1||index===4)box(head,ice,j*.235,-.115,.405,.052,.009,.009,.004)
  }
  function aerial(j,h,r,z=-.085){
    const x=j*.217,end=x+j*.066
    wheel(head,graphite,x,.352,z,.043,.038)
    link(head,graphite,[x,.356,z],[end,h,z],.016)
    oval(head,coat,end,h,z,r)
    oval(head,porcelain,end-j*.016,h+r*.4,z+r*.82,r*.26,r*.21,r*.15,10)
  }
  switch(index){
    case 0: // short forward peak and split route marker
      box(head,coat,0,.225,.309,.86,.071,.282,.035,3).rotation.x=.07
      box(head,porcelain,0,.369,.008,.259,.021,.061,.01)
      break
    case 1: // single antenna and miniature boom mic
      aerial(1,.49,.059)
      link(head,graphite,[.502,-.084,.015],[.386,-.217,.306],.014)
      link(head,graphite,[.386,-.217,.306],[.266,-.194,.380],.016)
      box(head,graphite,.26,-.195,.377,.117,.066,.059,.028)
      break
    case 2: // raised navigation camera
      box(head,coat,0,.372,.01,.285,.162,.275,.065,2)
      box(head,graphite,0,.387,.137,.212,.096,.038,.018)
      wheel(head,ice,0,.389,.161,.037,.011,'z')
      wheel(head,display,0,.389,.168,.024,.014,'z')
      box(head,porcelain,0,.452,.014,.135,.014,.091,.007)
      break
    case 3: // twin gimbal transceivers
      for(const j of [-1,1]){
        link(head,graphite,[.457*j,.053,-.079],[.47*j,.29,-.13],.017)
        oval(head,coat,.47*j,.289,-.13,.043,.081,.046)
      }
      box(head,porcelain,0,.362,-.005,.079,.026,.281,.012)
      break
    case 4: // asymmetric swept fins
      for(const j of [-1,1])oval(head,coat,.059*j,.368,-.06,.052,.052,j===1?.186:.128,18).rotation.x=j===1?.55:.32
      break
    case 5: // twin signal stems on a narrow headband
      aerial(-1,.443,.048);aerial(1,.467,.048)
      box(head,porcelain,0,.369,-.075,.352,.019,.062,.009)
      break
    case 6: // inspection lamp on a ridged safety helmet
      box(head,coat,0,.334,-.012,.126,.116,.482,.055,2)
      wheel(head,graphite,0,.297,.21,.099,.113,'z',28)
      wheel(head,porcelain,0,.297,.272,.081,.02,'z')
      wheel(head,frost,0,.297,.291,.059,.023,'z')
      box(head,coat,0,.226,.288,.814,.068,.233,.034,2)
      break
  }
  // Layered chest, neck joint and removable tool pack.
  wheel(body,graphite,0,.348,0,.17,.099)
  box(body,graphite,0,.154,-.179,.389,.239,.173,.062,2)
  box(body,coat,0,.16,-.236,.31,.198,.106,.049,2)
  box(body,coat,0,.154,.008,.518,.37,.388,.14,3)
  box(body,porcelain,0,.146,.187,.319,.189,.065,.032,2)
  box(body,graphite,0,.171,.215,.172,.055,.028,.014)
  box(body,ice,-.028,.172,.232,.083,.022,.008,.004)
  wheel(body,coat,.073,.092,.221,.023,.009,'z',14)
  for(const j of [-1,1]){
    const leg=group(root,.144*j,.328,0)
    legs.push(leg)
    wheel(leg,graphite,0,-.089,-.01,.075,.163)
    box(leg,coat,0,-.131,-.005,.178,.107,.188,.041,2)
    box(leg,graphite,0,-.265,.041,.252,.122,.333,.058,2)
    box(leg,coat,0,-.224,.048,.261,.144,.335,.069,2)
    box(leg,porcelain,0,-.22,.211,.12,.021,.016,.008)
    const shoulder=group(body,.283*j,.269,0),fore=group(shoulder,.042*j,-.181,0)
    arms.push({shoulder,fore})
    oval(shoulder,graphite,0,-.019,0,.097,.101,.102)
    box(shoulder,coat,.033*j,-.086,0,.172,.199,.198,.082,2)
    wheel(shoulder,porcelain,.114*j,-.071,0,.05,.011,'x')
    wheel(fore,graphite,0,-.026,0,.071,.117)
    box(fore,coat,0,-.093,0,.157,.132,.182,.062,2)
    wheel(fore,graphite,0,-.156,0,.069,.043)
    oval(fore,porcelain,0,-.218,.004,.098,.092,.097,16)
    oval(fore,porcelain,-.074*j,-.212,.026,.044,.054,.049)
    bake(shoulder);bake(fore);bake(leg)
  }
  bake(eyes);bake(head);bake(body)
  function tick(t,walking=false,working=false,greet=0,held=null){
    const phase=t+index*.793, stride=t*9.4+index, wave=Math.sin(stride)
    const blend=(walk,idle)=>idle+(walk-idle)*Number(walking)
    const bob=blend(.032*Math.abs(wave),.009*Math.sin(phase*2.31))
    body.position.y=.34+bob
    body.rotation.z=blend(.044*wave,.011*Math.sin(phase*1.43))
    body.rotation.x=blend(.094,working?.095:0)
    head.rotation.x=blend(.04*Math.sin(stride*2),working?.099+.041*Math.sin(phase*3.73):.036*Math.sin(phase*1.18))
    head.rotation.y=(blend(.028,working?.077:.116))*Math.sin(phase*1.31)
    head.rotation.z=.029*Math.sin(phase*1.71)
    // A two-handed grip follows the same chest pivot as the shoulders. The
    // tool stays on the resident root so it need not be baked into the suit.
    if(held){
      held.position.set(0,.162,.471).applyQuaternion(body.quaternion).add(body.position)
      held.quaternion.copy(body.quaternion)
      if(working)head.rotation.x+=.059
    }
    const blink=phase%(3.68+.106*index)
    eyes.scale.y=1-.942*Math.max(0,1-Math.abs(blink-2.14)/.095)
    for(let i=0;i<2;i++){
      const j=i===0?-1:1,leg=legs[i],{shoulder,fore}=arms[i]
      leg.rotation.x=blend(.53*j*wave,0)
      leg.position.y=.328+(blend(.047*Math.max(0,-Math.cos(stride)*j)+.033*Math.max(0,j*wave),0))
      shoulder.rotation.z=blend(.13*j,working?-.134*j:.12*j)
      shoulder.rotation.x=blend(-.44*j*wave-.069,working?-1.26+.16*j*Math.sin(t*10.7+index):-.127+.055*j*Math.sin(phase*1.7))
      fore.rotation.x=blend(-.31,working?-.51-.115*j*Math.sin(t*10.7+index):-.348)
      if(held){
        shoulder.rotation.z=-.098*j
        shoulder.rotation.x=-1.076+(working?.041*j*Math.sin(phase*3.27):0)
        fore.rotation.x=-.569
      }
      if(i===1&&greet>0){
        shoulder.rotation.z+=greet*(1.99+.16*Math.sin(t*6))
        shoulder.rotation.x-=.32*greet
        fore.rotation.z=greet*(.76+.45*Math.sin(t*6))
        head.rotation.z-=.08*greet
      }else fore.rotation.z=0
    }
  }
  root.userData.tick=tick
  tick(0)
  return root
}
