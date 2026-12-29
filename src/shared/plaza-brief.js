// Parse a short note to a group already standing here. This module cannot
// select a recipient, submit work, choose a provider or infer a project.
const verbs=/^(?:请|帮|来|负责|先|再|写|想|给|准备|做|整理|设计|分析|找|挑|列|起草|拟|提|记录|核对|评|看|检查|补|改|读|说|说明|总结|提醒|判断|比较|问|观察)/u
const normalize=s=>s.normalize('NFKC').toLowerCase()
const trimTitle=s=>Array.from(s.trim().replace(/[，,；;。]+$/u,'')).slice(0,50).join('')
const boundary=/[，,。！？!?；;\n]/u
const quotes={'“':'”','「':'」','《':'》','（':'）','"':'"','(':')','‘':'’','【':'】'}
const ordinals='零一二三四五六七八九十'
function clauses(text,people,team){
 const out=[]
 let start=0,end=0
 const ends=[]
 for(const ch of text){
  const from=end
  end+=ch.length
  if(ends.at(-1)===ch){ends.pop();continue}
  if(quotes[ch]){ends.push(quotes[ch]);continue}
  if(ends.length)continue
  // The recognizer may omit a pause before “请第一位…” or “让范德…”.
  if((ch==='请'||ch==='让')&&from>start){
   const before=text.slice(start,from).replace(/(?:然后|接着|最后|先|再)$/u,'')
   if(before.trim()&&startOf(text.slice(from),people,team)){
    out.push(before)
    start+=before.length
   }
  }
  // Dictation appends its reviewed transcript on the next line after
  // the name chip. Treat the chip and that single line as one request.
  if(ch==='\n'&&/^\s*[@＠][^：:\n]+[：:]\s*$/u.test(text.slice(start,end))&&!/^\s*[@＠]/u.test(text.slice(end)))continue
  if(boundary.test(ch)){out.push(text.slice(start,end));start=end}
 }
 if(ends.length)throw Error('这句话里有一处引号或括号没合上，请先核对。')
 if(start<text.length)out.push(text.slice(start))
 return out
}
function startOf(piece,people,team){
 const row=piece.trimStart().replace(/^(?:然后|接着|最后|先|再)?(?:请|让|麻烦|帮我请)?\s*/u,'')
 const marked=/^[@＠]/u.test(row)
 const words=marked?row.slice(1):row
 for(const person of people){
  const n=person.name.length
  if(normalize(words.slice(0,n))!==normalize(person.name))continue
  const rest=words.slice(n)
  if(!marked&&!/^[：:\s]/u.test(rest)&&!verbs.test(rest))continue
  const work=rest.replace(/^\s*[：:]?\s*/u,'').trimEnd()
  if(!work.replace(/[，,。！？!?；;\s]/gu,''))throw Error('还没说清要请'+person.name+'做什么。')
  return {person,work}
 }
 if(marked)throw Error('请核对点名的伙伴，当前只能交给在场的人。')
 const index=row.match(/^第([一二三四五六七八九十零\d]{1,3})位\s*[：:]?\s*/u)
 if(index&&verbs.test(row.slice(index[0].length))){
  const n=Number(index[1])||ordinals.indexOf(index[1])
  if(!team[n-1])throw Error('在场只有'+team.length+'位伙伴。请核对名签上的次序。')
  return {person:team[n-1],work:row.slice(index[0].length).trimEnd()}
 }
}

export function parsePlazaBrief(text,team){
 const names=new Set(team.map(p=>normalize(p.name)))
 if(!team.length||team.length>6||names.size!==team.length)throw Error('见面的人有变化，请重新约到广场。')
 text=text.trim()
 if(!text)throw Error('先说说要做什么。')
 if(text.length>720)throw Error('请把这次的要求缩到 720 字以内。')
 const people=team.slice().sort((a,b)=>b.name.length-a.name.length)
 const work=new Map()
 let shared='',active=''
 const parts=clauses(text,people,team)
 for(const part of parts){
  const next=startOf(part,people,team)
  if(next){
   active=next.person.id
   if(work.has(active))throw Error('请把交给'+next.person.name+'的事合在一起说。')
   work.set(active,next.work)
  }else if(active)work.set(active,work.get(active)+part)
  else shared+=part
 }
 const missing=team.filter(p=>!work.has(p.id))
 if(!work.size&&team.length>1&&parts.filter(p=>/(请|让).{1,5}(写|列|起草|核对|负责|整理|设计|准备|检查)/u.test(p)).length>=2){
  throw Error('没对上在场的名字。请点头像，或按名签顺序说“第一位、第二位”。')
 }
 if(work.size&&missing.length)throw Error('还没说到'+missing.map(p=>p.name).join('、')+'的分工。也可以不点名，让大家各提一份意见。')
 const title=trimTitle(shared.split(/[。！？!?\n]/u)[0])||'广场上的委托'
 if(work.size&&team.length>1&&team.some(p=>/[：:\r\n]/u.test(p.name)))throw Error('名字里有标点或换行，请用一段共同要求。')
 // A quote may itself contain a newline. Flatten it before generating a
 // single addressed line, or the continuation could be read as shared.
 const tasks=team.map(({id,name})=>({
  id,name,work:(work.get(id)||'').trim().replace(/[，,；;]$/u,'').replace(/[\r\n]+/gu,' ')
 }))
 const goal=tasks.length>1&&work.size?tasks.map(p=>'@'+p.name+'：'+p.work).join('\n'):
  work.size?tasks[0].work:'请按自己的岗位独立回应本次要求，只给出自己负责的成果。'
 if(goal.length>800)throw Error('这次分工有点长，请缩短一点再预览。')
 return {title,shared:shared.trim().replace(/[，,；;]$/u,''),tasks,goal}
}
