const glyphs={
 mail:'M3 5h18v14H3z M3 6l9 7 9-7 M3 19l6-8m12 8-6-8',
 sun:'M12 2v2m0 16v2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0',
 moon:'M20 15A9 9 0 0 1 9 3a9.3 9.3 0 1 0 11 12z M17 3v6m-3-3h6',
 settings:'M3 7h7m4 0h7M3 17h11m4 0h3M14 7a3 3 0 1 1-6 0 3 3 0 1 1 6 0M19 17a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
 mode:'M3 7l9-5 9 5v10l-9 5-9-5zM3 7l9 5 9-5M12 12v10M8 4l9 5',
 plus:'M4 12h16M12 4v16',minus:'M4 12h16',
 center:'M12 2v5m0 10v5M2 12h5m10 0h5M20 12a8 8 0 1 1-16 0 8 8 0 0 1 16 0',
 help:'M3 12a9 9 0 1 0 18 0 9 9 0 0 0-18 0M9 9a3.1 3.1 0 0 1 6 1c0 2-3 2-3 4m0 3v.2',
 people:'M5 7a4 4 0 1 0 8 0 4 4 0 0 0-8 0M2 20v-1a7 6 0 0 1 14 0v1H2ZM16 4a3 3 0 1 1 0 6m2 3c3 1 4 3 4 7h-3',
 paper:'M7 4H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2h-2M8 2h8v5H8zM7 14l3 3 6-6',
 pen:'M4 16L17 3q1.2-1.2 2.4 0L21 4.6q1.3 1.3 0 2.6L8 20l-5 1 1-5ZM14 6l4 4M4 16l4 4M12 21h10',
 book:'M12 6Q7 2 2 4v15q6-2 10 2 4-4 10-2V4q-5-2-10 2v15M6 8h2m-2 4h2m8-4h2m-2 4h2',
 home:'M2 11l10-9 10 9m-17-2v12h5v-7h4v7h5V9',
 bag:'M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M4 11q0-5 5-5h6q5 0 5 5v9a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM4 12q8 4 16 0M12 13v4',
 back:'M15 5l-7 7 7 7',close:'M5 5l14 14M5 19L19 5',
 next:'M9 5l7 7-7 7',arrow:'M4 12h16m-6-6 6 6-6 6',
 search:'M4 10a6 6 0 1 1 12 0 6 6 0 0 1-12 0m11 5 6 6',
 peoplePlus:'M9 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8M2 20a7 6 0 0 1 14 0M19 6v8m-4-4h8',
 tree:'M10 22h4M12 13v9m-3-6q-9 0-5-7 0-4 4-4 4-6 8 0 4 0 4 4 4 7-5 7h-6',
 compass:'M12 2a10 10 0 1 0 .001 0M8 16l2-6 6-2-2 6z',
 path:'M12 3a4 4 0 0 1 4 4c0 4-4 6-4 6S8 11 8 7a4 4 0 0 1 4-4zM9 14Q2 16 4 19t14 1q5-3-2-5',
 boat:'M4 14h16l-3 5H7zM12 3v11m0-11L5 11h7m3-6 4 6h-4M3 22q4-2 9-1t9 0',
 circle:'M12 2a10 10 0 1 0 .001 0M12 7v5l4 2',
 mic:'M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3M5 12a7 7 0 0 0 14 0M12 19v3M8 22h8',
 voice:'M3 9h4l6-5v16l-6-5H3zM17 8q4 4 0 8M20 5q6 7 0 14',
 flag:'M5 22V4q4-3 8-1t8 0v12q-4 2-8 0t-8 1',
 chat:'M20 11q0-8-9-8-9 0-9 8 0 4 4 6l-1 4 6-2q9 0 9-8ZM7 11h.1m4 0h.1m4 0h.1',
 star:'M12 2l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1Z',
 download:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5'
}
export const $=s=>document.getElementById(s)
export function icon(name){
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
 const pat=document.createElementNS(svg.namespaceURI,'path')
 for(const [k,v] of Object.entries({viewBox:'0 0 24 24','aria-hidden':'true',width:'22',height:'22',fill:'none',stroke:'currentColor','stroke-linecap':'round','stroke-linejoin':'round','stroke-width':'1.85'}))svg.setAttribute(k,v)
 pat.setAttribute('d',glyphs[name]||glyphs.circle);svg.append(pat);return svg
}
export function el(tag,txt='',cls=''){
 const n=document.createElement(tag);if(cls)n.className=cls
 if(typeof txt==='string'||typeof txt==='number')n.textContent=txt
 else if(txt)n.append(txt)
 return n
}
export const wrap=(cls,...children)=>{const d=el('div','',cls);d.append(...children.filter(Boolean));return d}
export const row=(...nodes)=>wrap('row',...nodes)
export const note=t=>el('p',t,'note')
export const p=t=>el('p',t)
export const title=t=>el('h2',t)
export const copy=t=>el('div',t,'copy')
export const tag=(t,cls='')=>el('span',t,'tag '+cls)
export const time=t=>t?new Date(t).toLocaleString('zh-CN',{year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false}):''
export const short=(s,n=40)=>s?.length>n?s.slice(0,n)+'…':s
let timer
export function say(text,warn=false){
 clearTimeout(timer)
 const n=$('toast');n.textContent=text;n.className=warn?'warn':'';n.hidden=false
 timer=setTimeout(()=>n.hidden=true,warn?6200:3100)
}
export const error=e=>say(e.message||'操作没有完成，请重试。',true)
export async function safely(n,action,e){
 if(n.getAttribute('aria-busy')==='true')return
 try{
  const x=action(e)
  if(x?.then){n.setAttribute('aria-busy','true');await x}
 }catch(err){error(err)}
 finally{n.removeAttribute('aria-busy')}
}
export function btn(text,fn,cls='secondary',image){
 const n=el('button',text,cls);n.type='button';n.onclick=e=>safely(n,fn,e)
 if(image)n.prepend(icon(image))
 return n
}
export const primary=(text,fn,image)=>btn(text,fn,'primary',image)
export const link=(text,fn)=>btn(text,fn,'link')
export function line(name,info,fn,image='next',prefix=''){
 const n=btn('',fn,'line')
 if(prefix)n.append(typeof prefix==='string'?icon(prefix):prefix)
 n.append(wrap('grow',el('b',name),info&&el('small',info)),icon(image))
 return n
}
export const dot=c=>{const d=el('i','','dot');d.style.background=c;return d}
export const select=(values,current,fn)=>{
 const n=el('select')
 for(const [v,label] of values)n.add(new Option(label,v))
 n.value=current;n.onchange=()=>safely(n,()=>fn(n.value));return n
}
export const input=(value,placeholder,fn,rows=0,max=200)=>{
 const n=el(rows?'textarea':'input')
 if(rows)n.rows=rows
 n.value=value??'';n.maxLength=max;n.placeholder=placeholder;n.oninput=()=>fn(n.value)
 return n
}
export function field(name,node,hint){
 const n=el('label',name)
 n.append(node);if(hint)n.append(el('small',hint));return n
}
export function external(name,url){
 const a=el('a',name,'out');a.href=url;a.target='_blank';a.rel='noopener noreferrer';return a
}
export function disclose(name,...nodes){
 const d=el('details')
 d.append(el('summary',name),...nodes.filter(Boolean));return d
}
export function download(name,body,type='text/markdown'){
 const a=el('a');a.href=URL.createObjectURL(new Blob([body],{type:type+';charset=utf-8'}));a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),20000)
}
export const tab=(text,value,fn)=>{const b=btn(text,fn,'chip');b.setAttribute('aria-pressed',String(value));return b}
export const empty=(headline,info,...actions)=>wrap('empty',title(headline),p(info),row(...actions))
export const keep=(nodes,when)=>when?nodes:null
