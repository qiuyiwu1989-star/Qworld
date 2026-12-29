import * as T from 'three'
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import {isWorkJob} from '../shared/presence.js'
export {isWorkJob}

const {sin,cos,PI}=Math
const ink=0x183654,paper=0xfff4ce,gold=0xffbe37,red=0xf24730,mint=0x19c5a0,
  blue=0x1089db,sky=0x8be8ff,wood=0xa8572b,steel=0xc2e2ee

// Each miniature has a stationary batch and at most one moving part. All of
// its dimensions are in the robot's hand space, before the island's scale.
function batch(draw,material){
  const pieces=[]
  function add(geometry,color,x,y,z,angle=0){
    const g=geometry.index?geometry.toNonIndexed():geometry
    if(g!==geometry)geometry.dispose()
    g.deleteAttribute('uv')
    if(angle)g.rotateZ(angle)
    g.translate(x,y,z)
    const attr=new T.BufferAttribute(new Float32Array(g.attributes.position.count*3),3)
    const c=new T.Color(color)
    for(let i=0;i<attr.count;i++)attr.setXYZ(i,c.r,c.g,c.b)
    g.setAttribute('color',attr)
    pieces.push(g)
  }
  const box=(c,x,y,z,w,h,d,r=0,a=0)=>add(r?new RoundedBoxGeometry(w,h,d,1,r):new T.BoxGeometry(w,h,d),c,x,y,z,a)
  const disk=(c,x,y,z,r,d,n=14)=>add(new T.CylinderGeometry(r,r,d,n).rotateX(-PI/2),c,x,y,z)
  const ring=(c,x,y,z,r,d)=>add(new T.TorusGeometry(r,d,6,16),c,x,y,z)
  draw({box,disk,ring})
  const merged=mergeGeometries(pieces)
  for(const g of pieces)g.dispose()
  return new T.Mesh(merged,material)
}

const designs={
  'codex-m5':{
    name:'版本对照卡',tilt:-.79,
    base({box}){
      box(ink,0,0,0,.641,.331,.052,.024)
      for(const j of [-1,1]){
        box(paper,j*.15,0,.036,.272,.302,.028,.012)
        box(j<0?blue:red,j*.15,.117,.055,.246,.051,.016)
        for(let i=0;i<3;i++)box(i===1&&j>0?red:ink,j*.15,.044-i*.066,.057,i===1&&j<0?.122:.198,.022,.016)
      }
    },
    tool({box}){
      box(gold,0,0,0,.579,.025,.021,.009)
      box(red,.246,0,.013,.076,.061,.032,.013)
    },
    move(m,t){m.position.set(0,-.02+.082*sin(t*2.5),.085)}
  },
  claude:{
    name:'设计画板',tilt:-.93,
    base({box,disk}){
      box(wood,0,0,0,.616,.364,.054,.023)
      box(paper,0,0,.033,.563,.322,.026,.012)
      box(ink,0,.149,.059,.156,.047,.023,.01)
      box(red,-.136,.018,.056,.177,.147,.012,.005)
      box(mint,.089,.057,.056,.182,.046,.013)
      box(ink,.068,-.003,.056,.14,.017,.012)
      disk(blue,-.205,-.096,.056,.029,.015)
      box(gold,-.101,-.096,.056,.113,.03,.013)
    },
    tool({box}){
      box(ink,0,.029,0,.032,.07,.03)
      box(gold,0,.171,0,.064,.244,.062,.014)
      box(steel,0,.275,0,.068,.042,.065)
      box(red,0,.315,0,.064,.042,.063,.012)
    },
    move(m,t){
      m.position.set(.067+.072*sin(t*2.64),-.092+.021*sin(t*7.8),.083)
      m.rotation.x=.19
      m.rotation.z=-.609+.09*cos(t*2.64)
    }
  },
  'codex-iMacm5':{
    name:'电路扳手',tilt:-.85,
    base({box,disk}){
      box(ink,0,0,0,.616,.341,.068,.024)
      box(0x148975,0,0,.038,.574,.303,.027,.012)
      for(const i of [-1,0,1])box(gold,-.059,i*.057,.061,.399,.022,.014)
      box(ink,-.094,0,.075,.174,.202,.041,.015)
      box(sky,-.094,0,.103,.123,.134,.027)
      disk(gold,.125,-.06,.068,.072,.04,6)
      disk(ink,.125,-.06,.092,.032,.026,6)
    },
    tool({box,ring}){
      ring(steel,0,0,0,.066,.025)
      box(steel,0,.129,0,.055,.174,.044,.015)
      box(blue,0,.216,0,.085,.143,.07,.022)
    },
    move(m,t){m.position.set(.125,-.06,.117);m.rotation.z=-.39+.58*sin(t*3.2)}
  },
  hermes:{
    name:'记忆索引盒',tilt:-.16,
    base({box}){
      box(ink,0,-.045,-.015,.584,.213,.258,.025)
      box(mint,0,-.045,.059,.605,.22,.15,.02)
      box(paper,0,-.046,.14,.281,.094,.025,.011)
      box(ink,0,-.046,.155,.109,.027,.016)
      for(const j of [-1,1]){
        const z=j*.072
        box(paper,0,.097,z,.509,.113,.034,.012)
        box(j===1?red:blue,.155*j,.165,z,.169,.052,.036,.013)
      }
    },
    tool({box}){
      box(gold,0,0,0,.473,.162,.029,.013)
      box(gold,0,.099,0,.134,.062,.026,.01)
      box(ink,0,.036,.018,.264,.019,.013)
    },
    move(m,t){m.position.set(0,.116+.058*sin(t*2.32),.01);m.rotation.x=.16}
  },
  fande:{
    name:'摊开的书',tilt:-1.16,
    base({box}){
      box(red,0,0,-.011,.618,.364,.064,.027)
      box(wood,0,0,-.021,.055,.372,.072,.019)
      for(const j of [-1,1]){
        box(paper,.143*j,0,.034,.271,.328,.067,.019)
        for(let i=-1;i<=1;i++)box(ink,.143*j,.067*i,.073,i===-1?.126:.191,.017,.009)
      }
      box(blue,-.213,-.173,.068,.052,.126,.024)
    },
    tool({box}){
      box(0xffdf8f,.114,0,0,.224,.283,.016)
      for(const side of [-1,1])for(const line of [-1,1])
        box(wood,.114,line*.045,side*.011,.147,.017,.01)
    },
    move(m,t){
      m.position.set(0,0,.093)
      m.rotation.y=-PI/2+1.399*cos(t*1.8)
    }
  },
  'kimi-code':{
    name:'样本放大镜',tilt:-.84,
    base({box,disk}){
      box(ink,0,0,0,.608,.328,.061,.025)
      box(paper,0,0,.036,.558,.282,.031,.014)
      disk(mint,-.128,0,.067,.078,.034)
      disk(red,.128,-.008,.067,.097,.034,3)
    },
    tool({box,ring}){
      ring(ink,0,0,0,.109,.025)
      ring(steel,0,0,.015,.102,.013)
      box(gold,.126,-.126,0,.056,.153,.05,.021,PI/4)
    },
    move(m,t){m.position.set(.13*sin(t*1.97),.023*cos(t*3.94),.121)}
  }
}

const delivery={
  name:'交付信笺',tilt:-.46,
  base({box,disk}){
    box(wood,0,0,0,.605,.351,.07,.03)
    box(paper,0,.004,.031,.576,.332,.061,.023)
    for(const j of [-1,1]){
      box(wood,j*.136,.066,.068,.296,.019,.017,.006,j*.518)
      box(gold,j*.184,-.084,.068,.209,.018,.013,0,-j*.608)
    }
    disk(red,0,-.021,.087,.077,.053,20)
    disk(gold,0,-.021,.119,.035,.023,6)
  }
}
const blocked={
  name:'遇阻提示牌',tilt:-.34,
  base({box,disk}){
    box(ink,0,.032,-.069,.608,.067,.067,.023)
    for(const j of [-1,1])box(gold,.22*j,.032,-.069,.085,.082,.084,.021)
    box(ink,0,-.117,0,.501,.089,.079,.026)
    disk(ink,0,-.023,0,.266,.084,3)
    disk(gold,0,-.023,.052,.221,.051,3)
    box(ink,0,.067,.092,.052,.122,.039,.018)
    disk(ink,0,-.048,.092,.03,.032)
  }
}

function choose(id,{job,badge,busy}={}){
  if(!isWorkJob(job)||job.type==='chat'||!Object.hasOwn(designs,id))return null
  if(job.status==='running'&&busy)return designs[id]
  if(job.status==='ready'&&badge==='交付')return delivery
  if(job.status==='blocked'&&badge==='需处理')return blocked
  return null
}

// Keep only a fixed design choice. No task, text, filename or client data is
// retained in a mesh, even while it is waiting to come back into the frame.
export function workProps(resident,id){
  let design=null,root=null,tool=null,material=null,near=false,closed=false
  function release(){
    if(!root)return
    root.removeFromParent()
    root.traverse(o=>o.geometry?.dispose())
    material.dispose()
    root=tool=material=null
  }
  function set(duty){
    if(closed)return
    const next=choose(id,duty)
    if(next===design)return
    release()
    design=next
  }
  function build(){
    root=new T.Group()
    root.name=design.name
    const face=new T.Group()
    face.rotation.x=design.tilt
    root.add(face)
    material=new T.MeshStandardMaterial({vertexColors:true,roughness:.56,emissive:0x191309})
    face.add(batch(design.base,material))
    if(design.tool){
      tool=batch(design.tool,material)
      face.add(tool)
    }
  }
  function hold(t,unit,hide=false,still=false){
    // Hysteresis in CSS pixels prevents a breathing lens or a slowly passing
    // camera from repeatedly switching between detail and distance poses.
    near=unit>=(near?12:15)
    if(!design||hide||!near){
      // Invisible meshes still intersect Three's Raycaster. Unparent them
      // while stowed so clicks on the ground do not select an absent tool.
      root?.removeFromParent()
      return null
    }
    if(!root)build()
    if(!root.parent)resident.add(root)
    if(tool)design.move(tool,still?.9:t)
    return root
  }
  function dispose(){closed=true;release();design=null}
  return {set,hold,dispose,get kind(){return design?.name||''}}
}
