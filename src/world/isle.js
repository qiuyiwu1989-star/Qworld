import * as T from 'three'
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import {bot} from './town-bot.js'
const $=id=>document.getElementById(id),cv=document.querySelector('canvas'),card=$('card')
const folks=[
 ['M5','跨端协调','海风邮局',-8,4,0x3284c2,'两台电脑上，你最担心哪份东西对不上？','列出设备、文件版本和时间，标出差异并给出接续建议。'],
 ['Claude','产品设计','橘子画室',-6.8,-2.1,0xe76536,'谁会第一个用它？想象他刚打开时会点哪里。','画出首次使用流程，标记一个最容易让人迷路的地方。'],
 ['iMac','技术执行','星光工场',2.55,-6.5,0x7064c5,'最想先看到哪个动作跑通？','提供可运行的小样，附复现步骤、验证结果和回退方式。'],
 ['小邱','记忆治理','薄荷花园',-2.55,-6.5,0x279a82,'哪段经历你希望保留？哪些内容只留在这次讨论里？','区分原话、推断和待确认事项，标注来源及保留期限。'],
 ['范德','知识整理','红枫书屋',6.8,-2.1,0xd44b50,'手头有哪些材料？你想以后用什么问题找到它们？','整理可追溯的材料目录，每条注明出处和适用问题。'],
 ['Kimi','专项试验','落日观测站',8,4,0xe59e25,'哪种结果会让你改变主意？我们试着找个反例。','构造正例、反例和边界样例，记录预期与实际差异。']]
const logs=LOGS,V=(...a)=>new T.Vector3(...a),pi=Math.PI,{sin,cos,hypot}=Math
let seed=102,R=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
const world=new T.Scene(),cam=new T.OrthographicCamera(),staticRoot=new T.Group()
world.add(staticRoot)
let renderer
try{renderer=new T.WebGLRenderer({canvas:cv,antialias:true})}catch{}
const hemi=new T.HemisphereLight(0xfffceb,0xffdfcd,1.84),sun=new T.DirectionalLight(0xfff3d4,2.16)
world.add(hemi,sun);sun.position.set(-8,16,8)
const wood=0x995738,milk=0xffefc2,brown=0x663e34,ink=0x312e36,leaf=0x55ac59,grass=0x8dcf60,sand=0xffda8c,red=0xeb5247
function group(p,x=0,y=0,z=0){let g=new T.Group();p.add(g);g.position.set(x,y,z);return g}
let mats=new Map()
function mesh(p,c,geo,x,y,z){
 if(!mats.has(c))mats.set(c,new T.MeshStandardMaterial({color:c,roughness:.86}))
 let m=new T.Mesh(geo,mats.get(c));p.add(m);m.position.set(x,y,z);return m
}
function ball(p,c,x,y,z,w,h=w,d=w){let m=mesh(p,c,new T.SphereGeometry(1,10,7),x,y,z);m.scale.set(w,h,d);return m}
function box(p,c,x,y,z,w,h,d,r=.04){return mesh(p,c,r?new RoundedBoxGeometry(w,h,d,1,r):new T.BoxGeometry(w,h,d),x,y,z)}
function cyl(p,c,x,y,z,r,h,b=r,n=16){return mesh(p,c,new T.CylinderGeometry(r,b,h,n),x,y,z)}
function shade(p,x,z,w,d=w){ball(p,0x70ae45,x,.007,z,w,.015,d)}
function merge(p){
 p.updateMatrixWorld(true);let arr=[]
 p.traverse(m=>{if(!m.isMesh)return
 let geo=m.geometry.index?m.geometry.toNonIndexed():m.geometry.clone()
 geo.applyMatrix4(m.matrixWorld);geo.deleteAttribute('uv')
 let rgb=new Float32Array(geo.attributes.position.count*3)
 for(let i=0;i<rgb.length;i+=3)m.material.color.toArray(rgb,i)
 geo.setAttribute('color',new T.BufferAttribute(rgb,3));arr.push(geo)})
 let m=new T.Mesh(mergeGeometries(arr),new T.MeshStandardMaterial({vertexColors:true}));p.clear();p.add(m)
}
const sea=box(world,0x36bcd1,0,-.91,0,220,.1,220,0)
function rim(a){return 11+.55*sin(5*a)+.32*cos(9*a)}
function layer(r,y,c){
 let pts=[];for(let j=0;j<128;j++){let a=j*pi/64;pts.push(new T.Vector2((rim(a)+r)*sin(a),-(rim(a)+r)*cos(a)))}
 let m=mesh(staticRoot,c,new T.ExtrudeGeometry(new T.Shape(pts),{depth:.32,bevelSegments:3,steps:1,bevelSize:.17,bevelThickness:.13}),0,y-.45,0);m.rotation.x=-pi/2}
layer(3.3,-.82,0x51d9d3);layer(2,-.77,0x84e8da);layer(1.44,-.72,0xfff6ce);layer(1.17,-.6,sand);layer(.09,-.27,0xc48a4d);layer(0,0,grass)
let waves=group(world)
for(let i=0;i<420;i++){
 let a=R()*pi*2,r=rim(a)+1.4+R()*16
 let q=ball(waves,R()<.4?0xc4ffef:0x75e3eb,r*sin(a),r<14.3?-.714:-.837,r*cos(a),.12+R()*.53,.024,.048);q.rotation.y=a
}
merge(waves)
let hubs=[],spinners=[],obstacles=[]
const center=V(0,0,1.2)
function path(x,z){
 let len=hypot(x,z-1.2),g=group(staticRoot,x/2,.013,(z+1.2)/2);g.rotation.y=Math.atan2(x,z-1.2)
 box(g,0xf1c980,0,0,0,1.52,.024,len,0)
 for(let j=0;j<len;j+=.45)ball(g,0xffdf9e,R()*.64-.32,.012,j-len/2,.16+R()*.22,.018,.13)
}
path(0,10.8)
cyl(staticRoot,0xf3c67e,0,.016,1.2,2.7,.034,2.7,48)
for(let j=0;j<32;j++){let a=j*pi/16;box(staticRoot,0xffe2a1,sin(a)*2.33,.043,1.2+cos(a)*2.33,.41,.05,.28).rotation.y=a}
for(let [i,[name,role,house,x,z,c]] of folks.entries()){
 let a=Math.atan2(-x,1.2-z),g=group(staticRoot,x,0,z)
 g.rotation.y=a*.64;obstacles.push([x,z,1.86])
 let hx=x+sin(a)*(i===2||i===3?2.63:3.16),hz=z+cos(a)*(i===2||i===3?2.63:3.16);path(x,z);hubs.push(V(hx,.05,hz))
 shade(g,0,0,2.34,1.83)
 box(g,wood,0,.2,0,3.53,.38,2.86,.13)
 box(g,i%2?0xffeaaf:0xfff3d4,0,1.17,0,3.2,1.88,2.55,.12)
 box(g,wood,0,.21,1.53,1.55,.3,.58)
 box(g,c,0,.92,1.32,.8,1.36,.13);ball(g,c,0,1.56,1.32,.4,.35,.068)
 ball(g,0xffce46,.23,.98,1.43,.07)
 for(let s of [-1,1]){
  box(g,wood,s*1.04,1.2,1.28,.77,.83,.13)
  box(g,0x64b7ce,s*1.04,1.2,1.36,.62,.67,.04)
  box(g,milk,s*1.04,1.2,1.4,.65,.06,.05);box(g,milk,s*1.04,1.2,1.4,.06,.65,.05)
  box(g,wood,s*1.04,.78,1.46,.82,.2,.3)
  for(let j=-1;j<=1;j++)ball(g,j?leaf:0xff9b7c,s*1.04+j*.23,.96,1.5,.15)
  box(g,wood,s*1.61,1.21,0,.08,1.04,.83)
  box(g,0x68bcca,s*1.66,1.21,0,.04,.85,.68)
 }
 if(i===2||i===5){
  cyl(g,c,0,2.81,0,.18,1.73,2.55,8);ball(g,0xffc23b,0,3.78,0,.22)
 }else{
 for(let s of [-1,1]){
  for(let j=-4;j<=4;j++){
    box(g,c,j*.427,2.55,s*.82,.46,.24,2.13,.09).rotation.x=s*.58
  }
 }
 box(g,wood,0,2.57,0,3.98,.32,.34,.13).position.y=3.19
 box(g,0xbc6644,.97,3.05,-.54,.45,1.15,.46);box(g,milk,.97,3.63,-.54,.57,.17,.56)
 }
 if(i===5){
 let w=group(world,x+sin(a*.64)*1.8,2.86,z+cos(a*.64)*1.8);w.rotation.y=a*.64
 let rotor=group(w);spinners.push(rotor)
 for(let k=0;k<4;k++){let arm=group(rotor);arm.rotation.z=k*pi/2;box(arm,milk,0,.74,0,.27,1.2,.12);box(arm,wood,-.13,.72,.08,.055,1.27,.08)}
 ball(rotor,0xf37d32,0,0,.12,.24)
 }
 for(let s of [-1,1]){let f=group(g,s*2,0,1.7)
 for(let j=-1;j<=1;j++)box(f,0xffe1a3,j*.35,.34,0,.2,.76,.16)
 box(f,wood,0,.36,.02,1.24,.16,.1)}
}
function tree(x,z,size,type){
 const g=group(staticRoot,x,0,z);g.scale.setScalar(size)
 shade(g,0,0,1.18,.91);cyl(g,wood,0,.78,0,.19,1.55,.31,9)
 if(type===1){for(let j=0;j<3;j++)cyl(g,[0x278863,0x38a565,0x7cca50][j],0,1.51+j*.65,0,.08,1.6,1.08-j*.14,9)}
 else{
 const pal=type?[0xdf722b,0xffaa37,0xffd653]:[0x339f53,0x65bb3e,0xa0d942]
 for(let j=0;j<5;j++)ball(g,pal[j%2],sin(j*1.26)*.57,1.63+j*.12,cos(j*1.26)*.57,.75,.83,.73)
 ball(g,pal[2],0,2.46,0,.91,.92,.83)
 for(let j=0;j<5;j++)ball(g,type?red:0xff9344,sin(j*1.26)*1.19,1.89+j*.1,cos(j*1.26)*1.19,.157)
 }
 obstacles.push([x,z,.58*size])
}
for(let j=0;j<30;j++){let a=j*pi/15,r=rim(a)-.89,x=r*sin(a),z=r*cos(a)
 if(z>6&&Math.abs(x)<4||obstacles.some(([u,v,d])=>hypot(x-u,z-v)<d+.78))continue
 tree(x,z,.69+R()*.52,j%4===1?2:j%3?0:1)}
for(let [x,z] of [[-4.7,6],[4.7,6],[-2.5,8],[3.4,8.5],[0,-4.75]])tree(x,z,.8,x===4?2:0)
for(let j=0;j<490;j++){
 let x=R()*20-10,z=R()*20-10
 if(hypot(x,z)>10.2||hypot(x,z-1.2)<2.85||Math.abs(x)<.95&&z>0||hubs.some(h=>new T.Line3(center,h).closestPointToPoint(V(x,0,z),true,V()).distanceTo(V(x,0,z))<1))continue
 if(j%3){ball(staticRoot,j%2?0x7ec341:0xb3e450,x,.037,z,.09,.106,.06);continue}
 let c=[milk,red,0xffbd19,0xf598b3][j%4]
 cyl(staticRoot,0x52943b,x,.12,z,.027,.24)
 for(let k=0;k<5;k++)ball(staticRoot,c,x+sin(k*1.26)*.09,.23,z+cos(k*1.26)*.09,.079,.06,.079)
 ball(staticRoot,0xffd01d,x,.277,z,.07)
}
for(let j=0;j<15;j++)box(staticRoot,j%2?0xc68345:0xdd9957,0,.07,10.35+j*.39,2.22,.19,.365)
for(let z of [10.6,12.8,15.55])for(let x of [-1.07,1.07]){cyl(staticRoot,wood,x,-.07,z,.146,1.45);cyl(staticRoot,milk,x,.5,z,.16,.1)}
let boat=group(world,3,-.48,14.5);boat.rotation.y=-.48
ball(boat,red,0,0,0,1.56,.48,.69);ball(boat,milk,0,.18,0,1.58,.36,.71)
cyl(boat,wood,0,1.6,0,.055,2.7)
for(let s of [-1,1]){let q=new T.Shape();q.moveTo(.08*s,.67);q.lineTo(1.21*s,.67);q.lineTo(.08*s,s===1?2.76:2.24);q.closePath();mesh(boat,s===1?milk:0xffb234,new T.ExtrudeGeometry(q,{depth:.05,bevelEnabled:false}),0,0,0)}
for(let j=0;j<54;j++){let a=j*.9,r=11.77+R()*.8;ball(staticRoot,j%3?milk:0xe9906a,r*sin(a),-.58,r*cos(a),.14,.078,.1)}
for(let x of [-1.38,1.38])for(let z of [5,9.35]){
 let lamp=group(staticRoot,x,0,z);shade(lamp,0,0,.25)
 cyl(lamp,brown,0,.68,0,.056,1.36,.085)
 cyl(lamp,wood,0,.16,0,.12,.32)
 cyl(lamp,0xfff8bf,0,1.46,0,.169,.39,.13,6)
 cyl(lamp,0x276b64,0,1.735,0,.025,.22,.27,6)
 ball(lamp,0xffd444,0,1.88,0,.062)
}
merge(staticRoot)
if(renderer){
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap
 renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=true
 sun.castShadow=true;sun.shadow.mapSize.set(2048,2048)
 Object.assign(sun.shadow.camera,{left:-16,right:16,top:16,bottom:-16,near:.1,far:48})
 sun.shadow.camera.updateProjectionMatrix();sun.shadow.normalBias=.037;sun.shadow.bias=-.00023
 staticRoot.children[0].castShadow=staticRoot.children[0].receiveShadow=true
}
const hero=group(world),feet=[]
for(let s of [-1,1]){
 let f=group(hero,s*.166,.47,0);feet.push(f);ball(f,0x4a6774,0,-.16,0,.154,.206,.144);ball(f,brown,0,-.346,.04,.162,.131,.214)
 ball(hero,0xffcb90,s*.358,.677,0,.126,.216,.128)
}
ball(hero,0xee6835,0,.69,0,.377,.36,.293)
box(hero,0x714b33,0,.703,-.29,.52,.574,.26,.11)
ball(hero,brown,0,1.27,-.035,.585,.555,.54)
ball(hero,0xffcf94,0,1.229,.071,.562,.489,.52)
for(let s of [-1,1]){
 ball(hero,ink,s*.209,1.24,.559,.05,.081,.044);ball(hero,0xff9683,s*.344,1.153,.474,.077,.044,.04)
 ball(hero,brown,s*.435,1.46,.296,.14,.19,.104)
}
ball(hero,brown,0,1.108,.587,.064,.026,.024)
cyl(hero,0xffd462,0,1.666,0,.793,.106,.805,30)
cyl(hero,0xf5b843,0,1.86,0,.414,.37,.54,26);cyl(hero,0x267765,0,1.764,0,.521,.122,.554,26)
ball(hero,red,.51,1.84,.16,.118)
hero.position.set(0,.055,2.15)
function shadow(p){let sh=mesh(p,0,new T.CircleGeometry(.57,20),0,.032,0);sh.material=new T.MeshBasicMaterial({color:0x352e20,transparent:true,opacity:.22,depthWrite:false});sh.rotation.x=-pi/2}
shadow(hero)
let visited=[],team=[],buddy=-1,topic='',notes={},stamps=[],saved=true
try{({visited=[],team=[],topic='',notes={},stamps=[]}=JSON.parse(localStorage.getItem('yi-island-v1')||'{}'))}catch{saved=false}
function save(){try{localStorage.setItem('yi-island-v1',JSON.stringify({visited,team,topic,notes,stamps}))}catch{saved=false}}
const E=(tag,txt='',cls='')=>{let n=document.createElement(tag);n.textContent=txt;n.className=cls;return n}
function btn(txt,fn,cls=''){let n=E('button',txt,cls);n.onclick=fn;return n}
const chars=folks.map((r,i)=>{
 let m=bot(world,[0,1,2,3,5,6][i]);m.position.copy(hubs[i]);m.scale.setScalar(.84);shadow(m)
 let b=btn(r[0],()=>visit(i));let dot=E('i');dot.style.setProperty('--tone','#'+r[5].toString(16).padStart(6,'0'));b.prepend(dot);$('labels').append(b)
 return {m,b,stride:0,walking:false}
})
let zoom=1,angle=0,focus=center.clone(),dest=null,pending=-1,current=-1,night=false,timer,keys=new Set(),drag,near=-1
const ray=new T.Raycaster(),plane=new T.Plane(V(0,1,0),0)
function say(text){clearTimeout(timer);$('toast').textContent=text;$('toast').hidden=false;timer=setTimeout(()=>$('toast').hidden=true,3000)}
function close(){card.hidden=true;current=-1;keys.clear();if(!renderer)directory()}
function panel(title,who=-1){
 current=who;dest=null;pending=-1;keys.clear();card.replaceChildren(btn('×',close),E('h2',title));card.firstChild.id='close';card.hidden=false
}
function add(...els){card.append(...els)}
function row(...els){let n=E('div','','row');n.append(...els);return n}
function directory(){
 panel('风铃岛 · 岛民册')
 add(E('small','已拜访 '+visited.length+' / 6　·　点名字去找他'))
 folks.forEach(([n,r,h],i)=>add(row(btn(n+'　'+r,()=>visit(i),visited.includes(i)?'green':''),E('small',h+(buddy===i?' · 同行中':'')))))
 add(row(btn('我的手帐',book),btn('怎么玩',help)))
 if(!renderer)add(E('small','此浏览器未能启动 3D，可直接使用岛民册。'))
}
function help(){
 panel('欢迎上岛，懿武')
 add(E('p','点地面散步，点名字或小屋去拜访。也可以用 WASD 或方向键移动，按 E 和身边的居民交流，按 Esc 返回。拖动转动视角，滚轮缩放。'),
 E('p','试试邀请一位居民到南边码头吹风，或者集齐六枚拜访印记。手帐里能邀请大家一起讨论一件事。'),
 E('small','岛上对白和追问为本地预设。往来取自你的历史交接索引，不代表在线状态。手帐存在当前浏览器中，导出后可自行转交。'),row(btn('认识岛民',directory,'green')))
}
function visit(i){
 if(!renderer)return chat(i)
 close();pending=i
 dest=chars[i].m.position.clone();dest.y=.055
 if(dest.distanceTo(hero.position)<1.6){chat(i);return}
 say('去找 '+folks[i][0]+' · '+folks[i][2])
}
function chat(i){
 const [n,r,h]=folks[i]
 if(!visited.includes(i)){visited.push(i);save();say(visited.length===6?'集齐六枚岛民印记！':'收集到 '+n+' 的岛民印记　'+visited.length+' / 6')}
 panel(n+'　·　'+h,i)
 add(E('small',r+'　/　岛上角色对白 · 离线'),E('p',[
 '懿武，今天想把哪件事从一台设备接到另一台？我可以帮你理清交接清单。',
 '来画室坐坐！如果懿世界只能留一个你最喜欢的体验，你会留下什么？',
 '我正在工场试做新东西。先挑一件最小的事，看看能不能跑起来吧。',
 '风铃响了，我就知道你来了。今天有什么值得记住的小事？',
 '书屋里刚晒过太阳。带个关键词来吧，一起翻翻以前的交接记录。',
 '站在这里能看见整片海。要不要拿一个你很确定的想法，来做个小实验？'][i]),
 row(btn('一起想件事',()=>talk(i),'green'),btn('查往来 · '+logs[i].length,()=>historyOf(i)),btn(buddy===i?'结束同行':'一起散步',()=>{
  buddy=buddy===i?-1:i;close();say(buddy<0?n+' 回家了':n+' 正跟着你 · 一起去南边码头吧')
 }),btn(team.includes(i)?'退出小队':'加入小队',()=>{gathering=false;team=team.includes(i)?team.filter(j=>j!==i):team.concat(i);save();chat(i)}),btn('手帐',book)))
}
function historyOf(i){
 panel(folks[i][0]+' · 往来',i)
 let q=E('input'),list=E('div');q.placeholder='按关键词或单号查找'
 function filter(){
 let rows=logs[i].filter(r=>r.join(' ').toLowerCase().includes(q.value.trim().toLowerCase()))
 list.replaceChildren(E('small','截至 2026-12-27 · 关联 '+rows.length+' 条，含收发及经办'))
 rows.forEach(([d,t,id,k])=>list.append(E('div',d+'　'+k+' · '+t),E('small',id)))
 }
 q.oninput=filter;filter();add(row(btn('返回',()=>chat(i))),q,list)
}
function talk(i){
 panel(folks[i][0]+' · 一起想件事',i)
 let q=E('input'),a=E('textarea');q.value=topic;q.placeholder='你想和大家讨论什么？';a.rows=3;a.value=notes[i]||'';a.placeholder='写下你的想法…'
 add(E('small','小队共用一个议题 · 本地引导，不发送消息'),q,E('p',folks[i][6]),a,row(btn('记入手帐',()=>{
  if(!q.value.trim())return say('先给议题起个名字')
  if(topic&&q.value.trim()!==topic&&Object.keys(notes).length){
   if(!confirm('更换议题会清空上一议题的回答，继续吗？'))return
   notes={}
  }
  topic=q.value.trim();notes[i]=a.value.trim();if(!team.includes(i))team.push(i);save();book()
 },'green'),btn('返回',()=>chat(i))))
}
function brief(){
 return ['# '+(topic||'风铃岛 · 小队委托'),'本地草稿，尚未派发',...team.map(i=>'## '+folks[i][0]+' · '+folks[i][1]+'\n'+folks[i][6]+'\n'+(notes[i]||'待补充')+'\n交付建议　'+folks[i][7])].join('\n\n')
}
function book(){
 panel('岛上手帐　'+visited.length+' / 6')
 add(E('small',(visited.map(i=>folks[i][0]).join(' · ')||'还没拜访居民')+(stamps.length?'　✦ 码头纪念章':'')+(saved?'　· 仅本机':'　· 仅本页')),
 row(btn('去拜访',directory),btn('玩法',help),btn('真实协作区 ↗',()=>window.open('https://qiuyiwu.com/admin/collaboration.html','_blank','noopener'))))
 add(E('p',topic||'点选居民加入小队，再和他们一起想件事。'),row(...folks.map(([n],i)=>btn((team.includes(i)?'✓ ':'＋ ')+n,()=>{gathering=false;team=team.includes(i)?team.filter(k=>k!==i):team.concat(i);save();book()},team.includes(i)?'green':''))))
 if(team.length){
 add(row(btn(gathering?'各自回家':'广场集合',()=>{
 gathering=!gathering;buddy=-1;close();if(gathering){dest=center.clone();angle=0;zoom=1.5;say('小队正赶来广场 · 点成员交流')}else{zoom=1;say('小队回家了')}
 },'green'),btn('导出委托草稿',()=>{
 let a=E('a');a.href=URL.createObjectURL(new Blob([brief()],{type:'text/markdown'}));a.download='懿世界-小队委托.md';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)
 })),E('small','点击下方成员补充想法。未派发给真实账号。'))
 team.forEach(i=>add(row(btn(folks[i][0]+'　'+folks[i][1],()=>talk(i),'green')),E('p',notes[i]||folks[i][6]),E('small','交付建议　'+folks[i][7])))
 }
}
$('list').onclick=directory;$('book').onclick=book
$('light').onclick=()=>{night=!night;hemi.color.set(night?0x92aeff:0xfffceb);hemi.intensity=night?1.18:1.84;sun.color.set(night?0xa8c4ff:0xfff3d4);sun.intensity=night?.48:2.16;sea.material.color.set(night?0x184478:0x36bcd1);$('light').textContent=night?'白昼':'月夜';lights.forEach(l=>l.visible=night)}
const lights=[...hubs,center].map(h=>{let l=new T.PointLight(0xffac3d,9,5);l.position.copy(h);l.position.y=h===center?2.95:1.85;l.visible=false;world.add(l);return l})
function magnify(n){zoom=T.MathUtils.clamp(zoom*n,.7,2.75)}
$('plus').onclick=()=>magnify(1.22);$('minus').onclick=()=>magnify(.82)
$('reset').onclick=()=>{zoom=Math.min(.91,innerWidth/innerHeight*.74);angle=0;focus.copy(center)}
$('go').onclick=()=>near<0?visit(visited.length%6):chat(near)
function resize(){if(!renderer)return;renderer.setPixelRatio(Math.min(1.7,devicePixelRatio));renderer.setSize(innerWidth,innerHeight,false)}
addEventListener('resize',resize)
cv.onwheel=e=>magnify(Math.exp(-e.deltaY*.0011))
cv.onpointerdown=e=>{if(!card.hidden){close();return}drag=[e.clientX,e.clientY,0];cv.setPointerCapture(e.pointerId)}
cv.onpointermove=e=>{if(!drag)return;let d=e.clientX-drag[0];angle-=d*.008;drag[0]=e.clientX;drag[2]+=Math.abs(d)}
cv.onpointercancel=()=>drag=null
cv.onpointerup=e=>{
 if(!drag||drag[2]>6){drag=null;return}drag=null
 ray.setFromCamera({x:e.clientX/innerWidth*2-1,y:1-e.clientY/innerHeight*2},cam)
 let hit=ray.intersectObjects(chars.map(c=>c.m),true)[0]
 if(hit){let m=hit.object;while(m.parent!==world)m=m.parent;return visit(chars.findIndex(c=>c.m===m))}
 const pt=ray.ray.intersectPlane(plane,V());if(!pt)return
 for(let [i,r] of folks.entries())if(hypot(pt.x-r[3],pt.z-r[4])<1.92)return visit(i)
 if(!walkable(pt))return say('试试点草地、小路或木栈桥')
 pending=-1;dest=pt;dest.y=.055
}
addEventListener('keydown',e=>{
 if(e.key==='Escape'){close();return}
 if(!card.hidden)return
 let k=e.key.toLowerCase()
 if(k==='e'&&near>=0)return chat(near)
 if(['w','a','s','d','arrowup','arrowdown','arrowright','arrowleft'].includes(k)){keys.add(k);dest=null;pending=-1;e.preventDefault()}
})
addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()));addEventListener('blur',()=>keys.clear())
function walkable(p){return Math.abs(p.x)<.93&&p.z>9&&p.z<15.75||hypot(p.x,p.z)<rim(Math.atan2(p.x,p.z))-.22}
function free(p){return walkable(p)&&!obstacles.some(([x,z,r])=>hypot(p.x-x,p.z-z)<r)}
const grid=.38
function route(from,to){
 const id=(x,z)=>x*200+z,queue=[[Math.round(from.x/grid),Math.round(from.z/grid),null]],seen=new Set()
 let best=null,d=Infinity
 for(let j=0;j<queue.length;j++){
 let [x,z,prev]=queue[j],p=V(x*grid,.055,z*grid),dd=p.distanceTo(to)
 let cur={p,prev};if(dd<d){d=dd;best=cur;if(dd<.29)break}
 for(let [u,v] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]){
 let a=x+u,b=z+v,k=id(a,b);if(seen.has(k))continue;seen.add(k)
 if(free(V(a*grid,0,b*grid)))queue.push([a,b,cur])
 }}
 let result=[];while(best?.prev){result.push(best.p);best=best.prev}return result
}
let gathering=false,view=0,lens=1,last=0,trail=[],prevDest,stepTime=0
const marker=mesh(world,0xfff6bc,new T.RingGeometry(.25,.34,24),0,.11,0);marker.rotation.x=-pi/2
function turn(model,yaw,dt){
 const d=yaw-model.rotation.y
 const a=Math.atan2(sin(d),cos(d))
 model.rotation.y+=T.MathUtils.clamp(a*(1-Math.exp(-12*dt)),-dt*6,dt*6)
}
function frame(ms){
 requestAnimationFrame(frame)
 let dt=Math.min(.1,(ms-last)/1000),t=ms/1000;last=ms
 let h=hero.position,moving=false
 const pressed=(k,l)=>Number(keys.has(k)||keys.has(l))
 let move=V(pressed('d','arrowright')-pressed('a','arrowleft'),0,pressed('s','arrowdown')-pressed('w','arrowup')).applyAxisAngle(V(0,1,0),angle)
 if(dest){
 if(prevDest!==dest){trail=route(h,dest);prevDest=dest}
 if(!trail.length||pending>=0&&h.distanceTo(dest)<1.73){
 let i=pending;dest=null;pending=-1;if(i>=0)chat(i)
 }else{
 move.copy(trail.at(-1)).sub(h);move.y=0
 if(move.length()<dt*5+.01)trail.pop()
 }
 }
 marker.visible=!!dest;if(dest)marker.position.set(dest.x,.192+sin(t*5)*.035,dest.z)
 if(move.length()>.001){
 turn(hero,Math.atan2(move.x,move.z),dt)
 move.setLength(Math.min(dt*5.2,move.length()))
 let next=h.clone().add(move)
 if(free(next)||dest){h.copy(next);moving=true}
 }
 if(moving)stepTime+=dt*12
 feet.forEach((f,i)=>f.rotation.x=moving?sin(stepTime+i*pi)*.62:0)
 h.y=(h.z>10.2?.17:.056)+(moving?Math.abs(sin(stepTime))*.07:.013*sin(t*2.8))
 if(buddy>=0&&h.z>13&&!stamps.includes(buddy)){stamps.push(buddy);save();say('和 '+folks[buddy][0]+' 一起看海 · 获得码头纪念章')}
 lens+=((current>=0?2.38:zoom)-lens)*(1-Math.exp(-dt*5));let ratio=innerWidth/innerHeight,size=(ratio<1?Math.max(9.7,6.38/ratio):10.9)/lens
 let facing=angle
 if(current>=0){
  const d=chars[current].m.position.clone().sub(h)
  let side=Math.atan2(-d.z,d.x)
  if(cos(side-angle)<0)side+=pi
  facing=side
  turn(hero,Math.atan2(d.x,d.z),dt)
 }
 view+=Math.atan2(sin(facing-view),cos(facing-view))*(1-Math.exp(-dt*6))
 let follow=zoom>1.02||ratio<1&&zoom>.65||h.z>8&&zoom>.7||Math.abs(h.x)>size*ratio*.67||current>=0
 let look=follow?h.clone():center.clone()
 if(current>=0){look.lerp(chars[current].m.position,.53);look.add(V(sin(view),0,cos(view)).multiplyScalar(size*.32))}
 focus.lerp(look,1-Math.exp(-dt*5))
 Object.assign(cam,{left:-size*ratio,right:size*ratio,top:size,bottom:-size,near:.1,far:160})
 cam.position.copy(focus).add(V(sin(view)*30,27,cos(view)*30));cam.lookAt(focus);cam.updateProjectionMatrix();cam.updateMatrixWorld()
 near=-1;let closest=1.86
 chars.forEach(({m,b},i)=>{
 const state=chars[i],p=m.position
 let yaw=m.rotation.y
 const following=buddy===i,meeting=gathering&&team.includes(i)
 const watching=current===i||pending===i||(!following&&!meeting&&p.distanceTo(h)<1.22)
 if(watching){
  state.walking=false
  if(hypot(h.x-p.x,h.z-p.z)>.1)yaw=Math.atan2(h.x-p.x,h.z-p.z)
 }else{
  const target=hubs[i].clone()
  if(meeting){
   const a=(team.indexOf(i)+.5)*pi*2/team.length
   target.set(2.66*sin(a),.055,1.2+2.66*cos(a))
  }
  if(following)target.copy(h)
  const dir=target.sub(p);dir.y=0
  const distance=dir.length(),stop=following?1.2:.025,start=following?1.55:.12
  state.walking=distance>(state.walking?stop:start)
  if(state.walking){
   yaw=Math.atan2(dir.x,dir.z)
   const step=Math.min(dt*(following?5.8:meeting?2.6:1.21),distance-stop)
   p.addScaledVector(dir,step/distance)
  }else if(meeting&&!following)yaw=Math.atan2(-p.x,1.2-p.z)
  else if(following)yaw=Math.atan2(h.x-p.x,h.z-p.z)
  else yaw=.24*sin(i+t*.5)
 }
 turn(m,yaw,dt)
 p.y=p.z>10.2?.17:.055
 state.stride+=((state.walking?1:0)-state.stride)*(1-Math.exp(-dt*14))
 m.userData.tick(t,state.stride,false,current===i?1:0)
 let dist=p.distanceTo(h);if(dist<closest){closest=dist;near=i}
 let pt=p.clone().add(V(0,1.72,0)).project(cam)
 b.style.transform='translate('+Math.round((1+pt.x)*innerWidth/2)+'px,'+Math.round((1-pt.y)*innerHeight/2)+'px) translate(-50%,-100%)'
 b.hidden=!card.hidden||Math.abs(pt.x)>.98||Math.abs(pt.y)>.96
 })
 const label=near>=0?'和 '+folks[near][0]+' 聊聊':'去逛逛'
 if($('go').textContent!==label)$('go').textContent=label
 spinners.forEach(s=>s.rotation.z=-t*.67)
 boat.position.y=-.48+.1*sin(t*1.7);boat.rotation.z=.09*sin(t)
 waves.position.x=.18*sin(t);waves.position.z=.09*cos(t)
 renderer.render(world,cam)
}
if(renderer){resize();frame(0)}else directory()
