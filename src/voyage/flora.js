import {pi,tau,group,wood,cocoa,ash,honey,cream,gold,navy,red,pink,teal} from '../rooms/kit.js'
const {sin,cos,hypot}=Math

function fruitTree(k,x,z,s,style){
  const g=group(k.scene,x,0,z)
  g.scale.setScalar(s)
  k.shade(g,.124,.015,.166,3.4,2.688,.42,0x235224)
  k.tube(g,wood,0,.832,0,.152,1.654,.28,9)
  k.rod(g,wood,[0,.882,0],[-.462,1.492,.158],.091,.112)
  k.rod(g,wood,[0,.983,0],[.581,1.521,.023],.091,.113)
  const shades=style===1?[0xe68d38,0xf7aa35,0xffc752]:style===2?[0x318a54,0x45ab67,0x7cc44c]:[0x40984a,0x65b84b,0x94d342]
  for(let j=0;j<5;j++){
    const a=j*tau/5
    k.oval(g,shades[j%2],.497*sin(a),1.689+.093*j,.464*cos(a),.716,.783,.693,10)
    k.oval(g,style===1?red:0xff9b32,1.116*sin(a),1.771+.099*j,1.072*cos(a),.144,.161,.144,8)
  }
  k.oval(g,shades[2],0,2.512,0,.829,.796,.812,11)
}
function pine(k,x,z,s,autumn){
  const g=group(k.scene,x,0,z)
  g.scale.setScalar(s)
  k.shade(g,.176,.012,.137,2.941,1.912,.343,0x194424)
  k.tube(g,wood,0,.751,0,.178,1.481,.243,8)
  const colors=autumn?[0xc56436,0xed8746,0xffb246]:[0x28795e,0x40965d,0x61b66e]
  for(let i=0;i<3;i++){
    k.tube(g,colors[i],0,1.443+i*.665,0,.061,1.48,.997-.143*i,9).rotation.y=.34*i
  }
}
function palm(k,x,z,s,side){
  const g=group(k.scene,x,0,z,side*.215)
  g.scale.setScalar(s)
  k.shade(g,0,.021,0,2.64,1.52,.339,0x19441f)
  k.bend(g,wood,.137,[0,0,0],[side*.107,.633,0],[side*.404,1.339,0],[side*.431,2.714,.06])
  const crown=group(g,side*.427,2.594,0)
  for(let j=0;j<8;j++){
    const branch=group(crown,0,0,0,j*tau/8)
    const c=[0x298550,0x449f4c,0x74bb3a,0x5eb665][j%4]
    const h=.306+.241*k.rand()
    const start=k.oval(branch,c,.422,h*.49,0,.589,.081,.221,10);start.rotation.z=h
    const end=k.oval(branch,c,1.056,h*.254,0,.538,.077,.203,10);end.rotation.z=-.673
  }
  k.oval(crown,honey,0,-.096,.161,.216)
  k.oval(crown,0xc37037,.226,-.119,.108,.189)
}
function bush(k,x,z,s,c){
  const g=group(k.scene,x,0,z,k.rand())
  g.scale.setScalar(s)
  k.shade(g,0,.008,0,1.87,1.12,.21,0x396025)
  for(let j=-1;j<=1;j++){
    k.oval(g,j===0?c:0x5cb95f,j*.329,.271,-j*.081,.357,.436-.124*Math.abs(j),.336,9)
  }
  k.oval(g,gold,0,.59,.261,.083)
  k.oval(g,cream,.229,.496,.256,.072)
}
function flower(k,x,z,color){
  const g=group(k.scene,x,0,z,k.rand()*.271)
  k.rod(g,0x4d8948,[0,.018,0],[0,.259,0],.021)
  k.oval(g,0x46ab58,.066,.088,0,.081,.026,.044,7).rotation.z=.511
  const head=group(g,0,.268,0)
  head.rotation.x=-.686
  for(let j=0;j<5;j++){
    const a=j*tau/5
    k.oval(head,color,sin(a)*.082,cos(a)*.082,0,.067,.074,.062,7)
  }
  k.oval(head,0xffbb32,0,0,.038,.059,.058,.054,8)
}
export function lantern(k,p,x,y,z,s=1){
  const g=group(p,x,y,z)
  g.scale.setScalar(s)
  k.shade(g,0,.02,0,.671,.531)
  k.tube(g,walnutBrown,0,.801,0,.054,1.581,.075,10)
  k.tube(g,navy,0,.317,0,.087,.62,.132,10)
  k.tube(g,gold,0,1.522,0,.183,.099,.103,10)
  k.tube(g,k.mat(k.night?0xffdf7b:cream,false),0,1.813,0,.213,.51,.139,6)
  k.tube(g,teal,0,2.181,0,.047,.267,.297,6)
  k.oval(g,gold,0,2.358,0,.073)
  if(k.night)k.lamp(g,0,1.813,.036,1.854,3.816,1.431)
  return g
}
const walnutBrown=0x59382e
export function fence(k,p,x,z,n,yaw=0){
  const g=group(p,x,0,z,yaw)
  const span=n*.438
  for(const y of [.265,.581])k.box(g,wood,0,y,-.068,span,.136,.122,.024)
  for(let i=0;i<n;i++){
    const x=(i+.5)*.438-span*.5,h=.739+k.rand()*.131
    k.box(g,cream,x,h/2,0,.298,h,.136,.04)
    k.oval(g,0x984c32,x,.568,.071,.028)
  }
  k.shade(g,.114,.009,.071,span*1.129,.608,.38,0x566528)
  return g
}

export function gardenSpace(plots,obstacles){
  const plots2=[...plots,[0,6.31]]
  return (x,z,d=.5)=>{
    if(Math.abs(x)<1.15&&z>=1.31||hypot(x,z-1.31)<2.13)return false
    if(obstacles.some(([a,b,r])=>hypot(x-a,z-b)<r+d))return false
    return !plots2.some(([a,b])=>{
      const dz=b-1.31,len=Math.max(1,a*a+dz*dz)
      const f=Math.max(0,Math.min(1,(x*a+(z-1.31)*dz)/len))
      return hypot(x-f*a,z-1.31-dz*f)<.868+d
    })
  }
}

export function vegetation(k,shore,makers,plots,obstacles){
  const trees=makers?[
    [-6.344,-2.431,.939,1],[-5.243,-3.797,.823,2],[-4.01,-4.174,1.187,3],
    [1.334,-5.058,.936,3],[3.084,-4.388,1.016,0],[5.594,-2.854,1.036,1],
    [6.572,-2.029,.729,2],[6.842,.127,.731,0],[6.186,2.843,.657,3]
  ]:[
    [-6.712,-1.644,.816,4],[-5.628,-3.152,.846,0],[-4.177,-4.131,1.047,3],
    [1.58,-4.595,.973,2],[3.102,-4.527,1.022,3],[5.571,-3.447,.791,0],
    [6.597,-1.375,.714,4],[6.531,1.522,.732,4]
  ]
  for(const [x,z,s,t] of trees){
    if(t===4)palm(k,x,z,s,x>0?1:-1)
    else if(t===3)pine(k,x,z,s,makers&&x>3)
    else fruitTree(k,x,z,s,t)
    obstacles.push([x,z,.61*s])
  }
  const open=gardenSpace(plots,obstacles)
  for(let j=0;j<118;j++){
    const x=k.rand()*16-8,z=k.rand()*12-6
    if(shore.tidal(x,z)<-.061&&shore.tidal(x,z)>-.347&&open(x,z)){
      bush(k,x,z,.647+k.rand()*.435,j%3===0?0x69bc34:0x38a968)
    }
  }
  const flowers=Math.min(26,Math.max(0,Math.floor(k.opts.plants||0)))
  for(let j=0;j<420+flowers*5;j++){
    const x=k.rand()*16.4-8.2,z=k.rand()*12.5-6.21
    if(shore.tidal(x,z)>-.028||!open(x,z,.044))continue
    if(j%4===0||j>=420)flower(k,x,z,[red,gold,cream,pink][Math.floor(4*k.rand())])
    else for(const d of [-1,1]){
      const grass=k.oval(k.scene,j%2?0x67ae49:0xb8e65b,x+d*.036,.073,z,.039,.1,.028,6)
      grass.rotation.z=-d*.455
    }
  }
  for(let d of [-1,1]){
    lantern(k,k.scene,d*1.501,.018,4.43,.913)
    obstacles.push([d*1.501,4.43,.31])
    fence(k,k.scene,d*2.663,4.61,4,d*.277)
    obstacles.push([d*2.271,4.716,.431],[d*3.049,4.52,.436])
  }
  for(let i=0;i<6;i++){
    const centerX=i%2?1.31:-1.76,centerZ=i%3===0?-.295:3.78
    const g=group(k.scene,centerX,0,centerZ)
    if(k.night){
      const mote=k.oval(g,k.mat(0xffe996,false),0,0,0,.038)
      k.lamp(g,0,0,0,0,0,.552,0xffc76a)
      k.animate(g,t=>{
        const a=i+t*.577
        g.position.set(centerX+.79*sin(a),.689+.241*cos(a*2),centerZ+sin(a*.691))
        mote.scale.setScalar(.027+.008*sin(3*t+i))
      })
    }else if(i%2===0){
      const wings=[]
      for(const d of [-1,1]){
        const w=group(g)
        k.oval(w,cream,d*.096,0,-.039,.116,.032,.075)
        k.oval(w,gold,d*.077,0,.072,.094,.033,.075)
        wings.push(w)
      }
      k.oval(g,cocoa,0,0,0,.018,.032,.103)
      k.animate(g,t=>{
        const a=i+t*.73
        g.position.set(centerX+sin(a),.814+.279*cos(1.721*a),centerZ+.577*sin(a*1.37))
        g.rotation.y=a
        wings.forEach((w,j)=>w.rotation.z=(j?1:-1)*(.267+.746*sin(t*9)))
      })
    }
  }
}
