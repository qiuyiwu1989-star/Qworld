import * as T from 'three'
import {group,pi,tau,V,walnut,wood,honey,cream,chalk,gold,red} from '../rooms/kit.js'
import {gardenSpace} from './flora.js'

const {sin,cos}=Math
const indigo=0x383868,iris=0x6562ab,blue=0x4a68b1,aqua=0x88dcdb,brass=0xd58d44,ivory=0xfff1d1

function cutout(k,p,color,shape,x,y,z,depth=.04){
  const geom=new T.ExtrudeGeometry(shape,{depth,bevelEnabled:false})
  return k.mesh(p,color,geom,x,y,z)
}
function star(k,p,c,x,y,z,r,n=4){
  const shape=new T.Shape()
  for(let i=0;i<n*2;i++){
    const a=i*pi/n,rad=i%2?r*.415:r
    shape[i?'lineTo':'moveTo'](sin(a)*rad,cos(a)*rad)
  }
  shape.closePath()
  return cutout(k,p,c,shape,x,y,z,r*.29)
}
function moon(k,p,x,y,z,r){
  const arc=new T.Shape()
  arc.absarc(0,0,r,pi/3,pi*5/3,false)
  arc.absarc(r,0,r,pi*4/3,pi*2/3,true)
  arc.closePath()
  cutout(k,p,gold,arc,x,y,z,.096).rotation.z=.486
  star(k,p,k.mat(0xfff0a4,false),x+r*.47,y+r*.32,z,r*.48,5)
}
function arch(k,p,color,r,h,z){
  const shape=new T.Shape()
  shape.moveTo(-r,0);shape.lineTo(r,0)
  shape.absarc(0,h,r,0,pi,false);shape.closePath()
  return cutout(k,p,color,shape,0,0,z,.064)
}
function plinth(k,p,rim,r){
  k.shade(p,-.08,.049,0,r*2.94,r*2.77,.45,indigo)
  k.tube(p,rim,0,.131,0,r,.182,r,48)
  k.tube(p,ivory,0,.248,0,r-.103,.091,r-.032,48)
  k.ring(p,brass,0,.287,0,r-.197,.028,true,48)
}

function observatory(k,p){
  plinth(k,p,indigo,2.03)
  const glass=k.mat(k.night?0xffd88b:0x95e3ed,false)
  k.tube(p,ivory,0,1.506,0,1.57,2.441,1.65,48)
  k.tube(p,iris,0,.487,0,1.662,.375,1.679,48)
  for(let j=0;j<10;j++){
    const bay=group(p,0,0,0,j*tau/10)
    const side=group(bay,0,0,0,pi/10)
    k.tube(side,0xe7c1a0,0,1.537,1.577,.093,1.757,.125,8)
    k.tube(side,ivory,0,2.28,1.599,.154,.176,.123,8)
    if(!j)continue
    const window=group(bay,0,1.045,1.57)
    arch(k,window,indigo,.338,.635,0)
    arch(k,window,brass,.281,.641,.037)
    arch(k,window,glass,.226,.64,.058)
    k.box(window,ivory,0,.42,.129,.043,.824,.045,0)
    k.box(window,ivory,0,.579,.129,.47,.042,.045,0)
    k.box(window,cream,0,0,.075,.757,.1,.238)
  }
  const porch=group(p,0,.279,1.643)
  arch(k,porch,brass,.558,1.055,-.126)
  arch(k,porch,indigo,.486,1.055,-.031)
  arch(k,porch,blue,.407,1.075,.016)
  k.tube(porch,glass,0,1.021,.078,.22,.047).rotation.x=pi/2
  k.ring(porch,gold,0,1.021,.113,.222,.041)
  star(k,porch,ivory,0,1.021,.12,.156)
  k.oval(porch,gold,.27,.5,.107,.063)
  k.box(porch,0xca8f5a,0,.026,.155,1.144,.125,.589,.05)
  k.box(porch,cream,0,-.088,.367,1.335,.113,.529,.04)
  for(const [y,r,h,c] of [[2.409,1.712,.16,brass],[2.62,1.78,.31,indigo],[2.811,1.86,.113,gold],[2.933,1.711,.17,blue]]){
    k.tube(p,c,0,y,0,r,h,r,48)
  }
  for(let j=0;j<28;j++){
    const a=j*tau/28
    k.oval(p,cream,1.784*sin(a),2.624,1.784*cos(a),.047,.058,.047,6)
  }
  const dome=group(p,0,2.998,0)
  k.mesh(dome,iris,new T.SphereGeometry(1.621,48,18,0,tau,0,pi/2),0,0,0)
  const shine=k.mat(0xffecad,false)
  for(let j=0;j<12;j++){
    const rib=group(dome,0,0,0,pi/12+j*pi/6)
    const arc=Array.from({length:7},(_,i)=>[0,1.63*sin(i*pi/12),1.63*cos(i*pi/12)])
    k.bend(rib,0x9996e4,.045,...arc)
    const sector=group(rib,0,0,0,-pi/12)
    for(const [i,a] of [.27,.65,.986].entries()){
      const glint=group(sector,0,1.626*sin(a),1.626*cos(a))
      glint.rotation.x=-a
      if(i===j%3)star(k,glint,shine,0,0,0,.156)
      else k.oval(glint,cream,.11*(i-1),0,0,.041,.041,.027,7)
    }
  }
  k.tube(dome,indigo,0,1.594,0,.299,.128,.41)
  k.tube(dome,gold,0,1.693,0,.085,.17,.21)
  const finial=group(dome,0,2.06,0)
  finial.rotation.x=-.393
  moon(k,finial,0,0,0,.345)
  const tube=group(dome)
  tube.quaternion.setFromUnitVectors(V(0,1,0),V(-.812,.551,.663).normalize())
  for(const [y,h,r,c] of [[1.671,.479,.541,indigo],[1.905,.153,.494,gold],[2.241,.635,.372,brass],
    [2.306,.325,.397,indigo],[2.626,.161,.442,gold],[2.779,.208,.455,brass],[2.901,.123,.493,gold],
    [2.976,.041,.403,indigo],[3.003,.039,.335,aqua]]){
    k.tube(tube,c,0,y,0,r,h,r,32)
  }
  k.oval(tube,k.mat(0xf3ffff,false),.095,3.021,.114,.086,.016,.072,8)
  if(k.night){
    k.lamp(p,.15,1.563,2.546,3.51,4.1,1.49)
    k.lamp(dome,0,2.085,.072,0,0,1.683,0xffcc79)
  }
}

// Four original travel prints. No text or images from a person's private diary
// are turned into textures or retained by the island.
function postcard(k,index){
  return k.texture(384,512,(g,w,h)=>{
    function rect(c,...box){g.fillStyle=c;g.fillRect(...box)}
    function circle(c,x,y,r){g.fillStyle=c;g.beginPath();g.arc(x,y,r,0,tau);g.fill()}
    function polygon(c,...points){
      g.fillStyle=c;g.beginPath()
      for(const [x,y] of points)g.lineTo(x,y)
      g.closePath();g.fill()
    }
    const ink='#61538b',sun='#ffac46',paper='#fff5d5',white='#fffbe8',coral='#db6254'
    const ocean=index%2===0,dusk=index>=2
    rect(paper,0,0,w,h)
    g.save();g.translate(191,198);g.rotate(ocean?-.059:.062)
    rect('#e7bf8f',-157,-150,318,322)
    rect(white,-161,-159,320,318)
    g.beginPath();g.rect(-147,-141,294,270);g.clip()
    rect(dusk?'#474578':ocean?'#82d9eb':'#ffbf7f',-147,-141,294,270)
    circle(dusk?white:'#ffeb94',ocean?-66:70,-64,46)
    if(dusk){
      circle('#474578',ocean?-46:90,-82,46)
      for(let i=0;i<19;i++)circle(white,i*71%279-138,-i*33%137,2+i%4)
    }
    if(ocean){
      rect('#398fbe',-147,6,294,145)
      for(let i=0;i<8;i++)rect('#81ebe1',i*52%231-148,i*71%103+28,46,6)
      polygon('#44816f',[147,-28],[-34,31],[-72,66],[147,89])
      polygon(white,[24,32],[39,-55],[73,-55],[87,32])
      rect(coral,21,-53,69,13);rect(coral,32,-20,48,15)
      rect(ink,36,-88,41,37);rect('#ffd86b',45,-82,23,27)
      polygon(coral,[23,-87],[57,-117],[91,-87])
      polygon(white,[-109,56],[-76,56],[-76,12]);rect(coral,-111,63,59,11)
    }else{
      polygon(ink,[-182,92],[-59,-94],[67,78],[142,-48],[196,117])
      polygon(white,[-104,-26],[-59,-94],[-7,-24],[-36,-38],[-49,-19],[-71,-44])
      circle('#4b9388',143,239,238)
      circle('#76ad73',-77,264,227)
      for(const [x,y] of [[-119,23],[-79,51],[93,29],[61,49]]){
        polygon('#24696c',[x-28,y+38],[x,y-32],[x+28,y+38]);rect(ink,x-4,y+38,8,16)
      }
    }
    g.restore()
    rect('#efb259',124,20,139,26)
    for(let i=0;i<3;i++)rect(i?ink:coral,43,390+i*33,[109,207,155][i],i?7:12)
    g.lineWidth=8;g.strokeStyle=coral
    g.beginPath();g.arc(296,435,42,0,tau);g.stroke()
    polygon(sun,[296,402],[306,426],[326,435],[305,444],[296,466],[287,444],[266,435],[286,426])
    const shade=g.createLinearGradient(0,0,w,0)
    for(const [at,a] of [[0,.15],[.132,0],[.872,0],[1,.15]])shade.addColorStop(at,'rgba(138,69,31,'+a+')')
    rect(shade,0,0,w,h)
  })
}
function pages(k,book){
  const w=1.532,h=2.092
  const prints=Array.from({length:k.opts.motion===false?2:4},(_,i)=>postcard(k,i))
  const material=(map,side=T.FrontSide)=>new T.MeshStandardMaterial({map,side,roughness:.91})
  const left=k.mesh(book,material(prints[0]),new T.PlaneGeometry(w,h),-w/2,0,.132)
  const right=k.mesh(book,material(prints[1]),new T.PlaneGeometry(w,h),w/2,0,.132)
  if(k.opts.motion===false)return
  const page=group(book,0,0,.143)
  page.name='翻动的旅行页'
  const geometry=new T.PlaneGeometry(w,h,20,4)
  // Each side has independent UVs so the scene on the reverse never reads backwards.
  const reverse=geometry.clone(),uv=reverse.attributes.uv
  for(let j=0;j<uv.count;j++)uv.setX(j,1-uv.getX(j))
  reverse.setAttribute('position',geometry.attributes.position)
  reverse.setAttribute('normal',geometry.attributes.normal)
  const front=k.mesh(page,material(prints[1]),geometry,0,0,0)
  const back=k.mesh(page,material(prints[2],T.BackSide),reverse,0,0,0)
  const shade=k.texture(128,8,(g,width,height)=>{
    const fade=g.createLinearGradient(0,0,width,0)
    for(const [x,a] of [[0,0],[.24,.68],[.54,1],[.84,.77],[1,0]])fade.addColorStop(x,'rgba(91,51,28,'+a+')')
    g.fillStyle=fade;g.fillRect(0,0,width,height)
  })
  const shadow=k.mesh(page,new T.MeshStandardMaterial({map:shade,transparent:true,depthWrite:false}),
    new T.PlaneGeometry(w,h),0,0,-.005)
  front.frustumCulled=back.frustumCulled=false
  const pos=geometry.attributes.position
  let resting=-1
  k.animate(page,t=>{
    const spread=Math.floor(t/8)%2*2,next=(spread+2)%4
    const f=Math.max(0,(t%8-6)/2)
    if(f===0&&resting===spread)return
    resting=f>0?-1:spread
    page.visible=f>0
    left.material.map=prints[spread];right.material.map=prints[(page.visible?next:spread)+1]
    front.material.map=prints[spread+1];back.material.map=prints[next]
    const phase=pi*f*f*(3-2*f),lift=sin(phase)
    shadow.material.opacity=lift*.34
    shadow.position.x=w*.5*cos(phase)
    shadow.scale.x=.871-.357*lift
    for(let i=0;i<pos.count;i++){
      const u=geometry.attributes.uv.getX(i),v=geometry.attributes.uv.getY(i)
      // Lift the lower corner first. The spine stays fixed and both end poses lie flat.
      const a=phase+lift*((.5-v)*.556-.426*u)
      const r=w*u*(1-.042*lift*u)
      pos.setXYZ(i,r*cos(a),h*(v-.5)+.099*lift*u*u,r*sin(a))
    }
    pos.needsUpdate=true
    geometry.computeVertexNormals()
    geometry.computeBoundingSphere();reverse.boundingSphere=geometry.boundingSphere
  })
}
function album(k,p){
  plinth(k,p,iris,1.859)
  k.tube(p,indigo,0,.406,0,1.028,.256,1.215)
  k.tube(p,brass,0,.648,0,.566,.295,.846)
  k.tube(p,blue,0,.914,0,.527,.277,.527)
  k.box(p,walnut,0,1.077,-.111,2.612,.296,1.384,.119)
  k.box(p,honey,0,1.186,-.11,2.738,.132,1.515,.063)
  const book=group(p,0,1.958,.183)
  book.rotation.x=-.737
  k.tube(book,indigo,0,0,-.11,.162,2.469)
  for(const s of [-1,1]){
    k.box(book,indigo,s*.875,0,-.138,1.75,2.496,.178,.068)
    for(let i=0;i<4;i++){
      k.box(book,i%2?ivory:0xe4b784,s*.817,0,-.032+.044*i,1.636-.022*i,2.343-.022*i,.046,.013)
    }
    for(const y of [-1,1]){
      k.box(book,gold,s*1.626,y*1.173,-.044,.24,.152,.067)
      k.box(book,gold,s*1.688,y*1.119,-.044,.116,.217,.067)
    }
  }
  k.box(book,red,.77,-1.298,.061,.176,.48,.037,0)
  star(k,book,gold,.77,-1.568,.101,.135,5)
  pages(k,book)
  k.ring(p,brass,0,1.402,-.568,1.516,.094)
  if(k.night)k.lamp(p,.35,3.27,1.561,6.04,5.46,1.128,0xffd68c)
}

function amberTree(k,p){
  plinth(k,p,brass,1.752)
  k.tube(p,wood,0,.39,0,1.267,.233,1.228,32)
  k.tube(p,0xd68b45,0,.559,0,1.321,.177,1.344,32)
  k.ring(p,cream,0,.647,0,1.244,.037,true)
  k.tube(p,0x8daf71,0,.634,0,.92,.085,.92,28)
  k.bend(p,walnut,.279,[0,.594,0],[-.167,1.166,0],[.078,2.26,0],[-.118,3.672,-.162])
  for(let j=0;j<8;j++){
    const root=group(p,0,0,0,j*pi/4)
    k.rod(root,wood,[0,1.362,0],[0,.667,.762],.065,.186)
  }
  const crowns=[
    [-1.149,2.553,-.335,.946,0xf59036],[1.205,2.756,.043,.918,0xf88830],
    [.674,3.286,-.596,1.038,0xffb42c],[-.642,3.548,.016,1.102,0xffb82a],
    [-.315,2.986,.91,.784,0xf69730],[.718,3.823,.509,.867,0xffcd43],
    [-.041,4.362,-.148,1.011,0xffd959]
  ]
  for(const [i,[x,y,z,r,c]] of crowns.entries()){
    k.bend(p,wood,.139,[0,1.487+y*.14,0],[x*.805,y-.677,z*.579],[x,y,z])
    const crown=group(p,x,y,z,i*1.977)
    k.oval(crown,c,0,0,0,r,.658*r,.855*r,11)
    for(let j=0;j<4;j++){
      const a=tau*j/4
      k.oval(crown,j===1?0xffc740:c,.613*r*sin(a),.121*cos(i+j),.572*r*cos(a),.443*r,.435*r,.481*r,8)
    }
  }
  for(const [j,[x,y,z,len]] of [[-1.44,2.68,.112,.99],[-.742,3.213,.879,1.238],
    [.06,2.926,1.124,.699],[.75,3.481,.888,1.625],[1.443,2.86,.483,.869]].entries()){
    k.tube(p,brass,x,y-len*.5,z,.016,len,.016,6)
    const charm=group(p,x,y-len,z)
    charm.rotation.z=j%2?.1:-.14
    charm.rotation.x=-.474
    if(j%2){
      k.box(charm,ivory,0,0,0,.397,.458,.048)
      k.box(charm,j===1?blue:0x5fa692,0,.033,.029,.319,.289,.021,0)
      k.oval(charm,cream,.058,.085,.05,.056,.056,.012,8)
      k.oval(charm,0x88c499,-.011,-.059,.049,.138,.054,.013,8)
    }else star(k,charm,k.mat(0xffef96,false),0,0,0,.235,5)
    k.oval(p,gold,x,y-len+.206,z,.041)
    if(k.night&&j%2===0)k.lamp(p,x,y-len,z,0,0,1.027)
  }
  for(const [x,y,z,r] of [[-.69,3.917,.811,.109],[.851,3.958,1.297,.137],
    [-.31,4.618,.663,.127],[-1.306,2.714,.651,.141],[1.48,2.954,.794,.139],[-.235,3.143,1.761,.108]]){
    const gem=star(k,p,k.mat(0xfff0a7,false),x,y,z,r)
    gem.rotation.x=-.562
  }
  if(k.night){
    k.lamp(p,-.318,5.435,2.523,4.591,6.061,1.187,0xffcd73)
    k.lamp(p,.046,2.055,1.727,5.74,5.862,2.531,0xffb444)
  }
}

function cypress(k,x,z,scale,pale){
  const tree=group(k.scene,x,0,z)
  tree.scale.setScalar(scale)
  k.shade(tree,0,.065,0,2.241,1.926,.496,indigo)
  k.tube(tree,wood,0,.526,0,.097,1.071,.131,8)
  const colors=pale?[0x3a838a,0x44a59d,0x6bbba2]:[0x2c626e,0x377689,0x47958f]
  for(let i=0;i<3;i++){
    const row=group(tree,0,1.063+.83*i,0,-i*.377)
    const r=.813-.101*i
    k.oval(row,colors[i],0,0,0,r,.633,r,10)
    k.tube(row,colors[i],0,.681,0,.056,1.297,r,10)
    for(let j=0;j<3;j++){
      const angle=j*2.094
      k.oval(row,colors[i],.664*r*sin(angle),.072,.664*r*cos(angle),.415*r,.493,.451*r,7)
    }
  }
  k.oval(tree,colors[2],0,4.019,0,.066,.081,.066,7)
}
function moonlight(k,x,z,side){
  const lamp=group(k.scene,x,0,z,side*.263)
  k.shade(lamp,0,.038,0,1.091,.81,.39,indigo)
  k.tube(lamp,indigo,0,.173,0,.138,.313,.24,8)
  k.tube(lamp,brass,0,.318,0,.166,.084,.166,8)
  k.tube(lamp,blue,0,.906,0,.063,1.142,.114,8)
  k.tube(lamp,brass,0,1.442,0,.232,.187,.097,8)
  k.oval(lamp,k.mat(0xffedaa,false),0,1.783,0,.291,.284,.291,12)
  k.ring(lamp,brass,0,1.764,0,.379,.035,true,24).rotation.y=.375*side
  k.tube(lamp,indigo,0,2.082,0,.055,.115,.193,8)
  k.oval(lamp,gold,0,2.171,0,.068)
  if(k.night)k.lamp(lamp,0,1.783,0,2.483,4.56,1.882)
}
function lupine(k,x,z,color,scale){
  const p=group(k.scene,x,0,z)
  p.scale.setScalar(scale)
  k.tube(p,0x38846b,0,.318,0,.022,.636,.027,5)
  for(const d of [-1,1]){
    k.oval(p,0x448b6c,d*.083,.129,0,.069,.159,.071,6).rotation.z=-d*.613
  }
  for(let i=0;i<4;i++){
    const r=.142-.024*i
    k.oval(p,i===3?chalk:color,i%2?.031:-.017,.313+i*.114,0,r,.115,r,7)
  }
}
function flowers(k,coast,plots,obstacles){
  const clear=gardenSpace(plots,obstacles)
  const shades=[0x8a66c7,0x4767b9,0xbd89ce,ivory]
  const extra=Math.min(26,Math.max(0,Math.floor(k.opts.plants||0)))
  for(let j=0;j<388+extra*4;j++){
    const x=k.rand()*16-8,z=k.rand()*12.8-6.4
    if(coast.tidal(x,z)>-.04||!clear(x,z,.109))continue
    if(j%5===0||j>=388){
      lupine(k,x,z,shades[j%4],.626+.534*k.rand())
    }else if(j%4===1){
      const r=.188+.147*k.rand()
      k.shade(k.scene,x,.018,z,4.073*r,2.996*r,.278,indigo)
      for(const d of [-1,1]){
        k.oval(k.scene,d<0?0x429783:0x66b67e,x+r*d*.496,r*.562,z,r,r*.828,r*.856,7)
        k.oval(k.scene,j%3?cream:gold,x+r*d*.392,r*1.297,z+.076,.064,.067,.07,6)
      }
    }else{
      for(const d of [-1,1]){
        k.oval(k.scene,j%3?0x51a667:0xb8da84,x+d*.044,.077,z,.053,.114,.039,5).rotation.z=-d*.566
      }
    }
  }
}
function garden(k,coast,plots,obstacles){
  const groves=[[-6.829,-1.466,.693],[-5.598,-3.333,.816],[-4.427,-4.217,.631],
    [-3.28,-4.257,.929],[2.677,-4.548,.773],[3.956,-4.107,.913],[5.463,-3.14,.711],
    [6.721,-1.521,.914],[6.921,.228,.579]]
  for(const [i,[x,z,scale]] of groves.entries()){
    cypress(k,x,z,scale,i%2===0)
    obstacles.push([x,z,.617*scale])
  }
  for(const s of [-1,1]){
    moonlight(k,s*1.53,4.603,s)
    obstacles.push([s*1.53,4.603,.33])
    for(let i=0;i<9;i++){
      const x=s*(2.054+.271*i),z=4.853-i*.132
      lupine(k,x,z,[0x8368cf,0x7473cb,ivory][i%3],.874+.225*sin(i))
    }
  }
  flowers(k,coast,plots,obstacles)
}
export function memoryIsle(k,coast,plots,places,obstacles){
  const settings={
    timeline:[album,.178,1.946,3.804],
    memory:[amberTree,-.14,1.854,5.655],
    progress:[observatory,-.064,2.196,6.194]
  }
  for(const [i,{id,title}] of places.entries()){
    const [build,yaw,r,height]=settings[id]
    const [x,z]=plots[i],p=group(k.scene,x,0,z,yaw)
    p.name=title;build(k,p)
    k.mark(p,id,title,0,height,0)
    obstacles.push([x,z,r])
  }
  garden(k,coast,plots,obstacles)
}
