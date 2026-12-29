import {group,cream,wood,cocoa,honey,red,teal,gold,navy,pi,tau} from '../rooms/kit.js'

// Repeated upstairs pieces are flat-cut timber. The extra geometry stays in
// the same lit/unlit draw batches as the original walls and the ground floor.
function pane(k,g,p,x,z,w,h,trim=cream){
  k.box(g,cocoa,x,0,z,w,h,.079,0)
  k.box(g,p.glass,x,0,z+.042,w-.092,h-.094,.031,0)
  k.box(g,trim,x,0,z+.072,.043,h-.061,.03,0)
  k.box(g,trim,x,h*.141,z+.071,w-.063,.04,.029,0)
  k.box(g,honey,x,-h/2,z+.059,w+.089,.072,.153,0)
}

function timber(k,f,p,kind,level){
  const books=kind==='library',atelier=kind==='studio'
  const x=books?1.185:1.119,z=books?.949:atelier?.894:.875
  const lintel=books?wood:atelier?p.deep:honey
  k.box(f,lintel,0,-.487,0,x*2+.164,.114,z*2+.14,0)
  k.box(f,cream,0,.443,0,x*2+.138,.092,z*2+.111,0)
  for(const d of [-1,1]){
    const side=group(f,x*d,0,0,d*pi/2)
    pane(k,side,p,0,.027,atelier?1.356:1.041,.663)
    for(const a of [-1,1])k.box(f,wood,d*(x-.038),0,a*(z-.037),.119,.984,.111,0)
  }
  if(books){
    // A row of little books between the reading-room windows wraps the
    // balcony without introducing a second collision shape.
    pane(k,f,p,0,.965,1.931,.701)
    for(const d of [-1,1])k.box(f,cream,.444*d,0,1.029,.053,.68,.036,0)
    const spines=[p.main,teal,red,navy,gold,p.light]
    for(let i=0;i<11;i++){
      const h=.133+.036*((i+level)%3)
      k.box(f,spines[(i+level)%spines.length],(i-5)*.169,-.347+h/2,1.105,.15,h,.104,0)
    }
    k.box(f,wood,0,-.366,1.082,2.04,.064,.301,0)
    k.box(f,honey,0,-.115,1.151,2.051,.043,.072,0)
  }else if(atelier){
    for(let j=-1;j<=1;j++){
      pane(k,f,p,j*.661,.917,.627,.681,p.light)
      k.box(f,[red,p.main,gold][j+1],j*.661,-.269,1.002,.541,.076,.048,0)
    }
  }else{
    for(const d of [-1,1]){
      pane(k,f,p,d*.515,.896,.613,.649)
      for(const s of [-1,1])k.box(f,p.main,d*.515+s*.379,0,.913,.132,.596,.076,0)
    }
    k.box(f,honey,0,0,.895,.079,.966,.073,0)
  }
}

function round(k,f,p,height){
  k.tube(f,cream,0,0,0,1.108,height,1.108,24)
  k.tube(f,p.deep,0,-.454,0,1.209,.107,1.209,24)
  k.tube(f,p.main,0,.451,0,1.156,.094,1.187,24)
  for(let i=0;i<8;i++){
    const bay=group(f,0,0,0,tau*i/8)
    pane(k,bay,p,0,1.106,.54,.611)
    k.box(bay,i%2?p.main:p.light,0,.343,1.136,.638,.077,.189,0)
  }
}

// Insert complete storeys below one original roof. Architectural details such
// as the book, palette, shingled roof or steaming cup move up as a unit.
export function upperFloors(k,g,p,spec){
  for(const {level,base,height} of spec.tiers){
    const f=group(g,0,base+height/2,0)
    f.name='第 '+level+' 层'
    if(spec.kind==='cafe')round(k,f,p,height)
    else timber(k,f,p,spec.kind,level)
  }
  return spec.rise?group(g,0,spec.rise,0):g
}
