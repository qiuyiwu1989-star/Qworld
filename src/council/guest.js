import * as T from 'three'
import {group,gold,cream,chalk} from '../rooms/kit.js'
import {rigid} from '../voyage/batches.js'

const ink=0x34283e,rose=0xee9675

// A small stitched writing journal with a folded corner and a ribbon bookmark.
// Its materials belong to the hall, unlike the residents' shared robot rigs.
export function journal(k,seat){
  const root=group(k.scene),{coat,index}=seat
  root.userData.guestId=seat.guestId
  const body=group(root)
  k.tube(body,coat,0,.412,0,.284,.482,.343,16)
  k.tube(body,gold,0,.271,0,.352,.052,.345,16)
  k.tube(body,cream,0,.645,0,.274,.091,.304,16)
  k.oval(body,ink,0,.488,.282,.067,.069,.047)
  k.oval(body,gold,0,.488,.318,.042,.044,.018)
  for(const d of [-1,1]){
    k.oval(body,ink,.158*d,.096,.125,.128,.101,.193,10)
    k.rod(body,coat,[d*.248,.521,.013],[d*.394,.338,.227],.112,.137)
    k.oval(body,chalk,d*.389,.343,.281,.123,.127,.121,11)
  }
  rigid(body)
  const cover=group(root,0,1.186,.05)
  k.box(cover,coat,0,0,-.134,1.012,.977,.284,.118,2)
  k.box(cover,cream,0,.016,.017,.962,.925,.139,.067,2)
  k.box(cover,coat,0,.017,.084,1.011,.964,.073,.036)
  k.box(cover,chalk,.028,.012,.135,.886,.833,.089,.043,2)
  k.box(cover,coat,-.442,.011,-.002,.154,.968,.396,.069)
  for(const y of [-.282,0,.282]){
    k.ring(cover,gold,-.49,y,.053,.158,.031,true,13)
  }
  const fold=new T.Shape()
  fold.moveTo(.237,.435);fold.lineTo(.464,.207);fold.lineTo(.237,.207);fold.closePath()
  k.mesh(cover,gold,new T.ExtrudeGeometry(fold,{depth:.025,bevelEnabled:false}),0,0,.18)
  k.box(cover,coat,-.198,.362,.199,.119,.306,.038,.014)
  k.box(cover,coat,-.198,.516,.04,.119,.034,.329,.014)
  k.oval(cover,gold,-.198,.263,.222,.041,.041,.017,8)
  for(const d of [-1,1])k.oval(cover,rose,d*.29,-.149,.184,.078,.036,.012,9)
  k.bend(cover,ink,.017,[-.068,-.13,.193],[0,-.161,.202],[.068,-.13,.193])
  rigid(cover)
  const eyes=group(cover,.02,-.028,.194)
  for(const d of [-1,1]){
    k.oval(eyes,ink,d*.185,0,0,.059,.087,.018,12)
    k.oval(eyes,chalk,d*.185-.013,.031,.016,.019,.02,.009,7)
  }
  rigid(eyes)
  root.userData.tick=(t,_walking,working)=>{
    const a=t*.934+index*.86
    cover.rotation.set(-.434+.051*Math.sin(a*(working?3.13:1.7)),.078*Math.sin(a),.049*Math.cos(a*1.7),'YXZ')
    cover.position.y=1.186+.012*Math.sin(2.3*a)
    eyes.scale.y=1-.895*Math.max(0,1-Math.abs(a%4.816-2.38)/.1)
  }
  return root
}

// Fit measured glyphs into each seat's arc. Keep the beginning and end of long
// labels on small phones. The focusable name target always retains the full text.
function linesFor(ctx,name,max){
  if(ctx.measureText(name).width<=max)return [name]
  const glyphs=typeof Intl.Segmenter==='function'?
    [...new Intl.Segmenter('zh',{granularity:'grapheme'}).segment(name)].map(x=>x.segment):[...name]
  const lines=['','']
  let left=0,right=glyphs.length-1
  while(left<=right){
    const a=ctx.measureText(lines[0]).width,b=ctx.measureText(lines[1]).width
    const i=a<=b?0:1
    const line=i?glyphs[right]+lines[1]:lines[0]+glyphs[left]
    if(ctx.measureText(line).width>max){
      while(lines[0]&&ctx.measureText(lines[0]+'…').width>max){
        lines[0]=glyphs.slice(0,--left).join('')
      }
      lines[0]+='…'
      break
    }
    lines[i]=line
    if(i)right--;else left++
  }
  return lines.filter(Boolean)
}

export function sizeGuestPlaque(plate,seat,px){
  const texture=plate.material.map
  const cv=texture.image,ctx=cv.getContext('2d')
  const limit=Math.min(162,px*1.764)
  const name=seat.name.replace(/\s+/g,' ')
  let size=T.MathUtils.clamp(px*.373,10.5,14)
  let icon,padding,lines
  do{
    icon=limit>53?size:0
    padding=icon?7:4
    ctx.font='bold '+size+'px system-ui, sans-serif'
    lines=linesFor(ctx,name,limit-icon-padding*2)
    if(lines.join('')===name||size<=11)break
    size-=.5
  }while(true)
  const textWidth=Math.max(...lines.map(q=>ctx.measureText(q).width))
  const width=Math.min(limit,Math.ceil(textWidth+2*padding+icon))
  const height=Math.ceil(lines.length*(size+1.5)+5)
  ctx.setTransform(cv.width/width,0,0,cv.height/height,0,0)
  ctx.clearRect(0,0,width,height)
  ctx.fillStyle=seat.retired?'#554950':'#402851'
  ctx.beginPath();ctx.roundRect(0,0,width,height,Math.min(8,height*.46));ctx.fill()
  ctx.strokeStyle='#ffe8ac';ctx.lineWidth=.87
  ctx.beginPath();ctx.roundRect(.61,.61,width-1.22,height-1.22,Math.min(7,height*.42));ctx.stroke()
  if(icon){
    const x=padding+size*.329,y=height*.5,r=size*.327
    ctx.fillStyle='#'+seat.coat.toString(16).padStart(6,'0')
    ctx.beginPath();ctx.roundRect(x-r,y-r,r*2,r*2.116,1.5);ctx.fill()
    ctx.fillStyle='#ffdf88'
    ctx.beginPath();ctx.moveTo(x,y-r);ctx.lineTo(x+r,y);ctx.lineTo(x,y);ctx.fill()
  }
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#fff8de'
  lines.forEach((text,i)=>ctx.fillText(text,(width+icon)*.5,height*.5+(i-(lines.length-1)/2)*(size+1.5),
    width-padding*2-icon))
  texture.needsUpdate=true
  plate.scale.set(width/px,height/px,1)
  plate.position.y=2.832+Math.max(0,(height-14)/(1.635*px))
}
