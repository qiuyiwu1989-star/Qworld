// Owner-only metadata search. Resolve the bookmarked edition, never the newest draft.
import {resumeProject} from './continuity.js'
import {tables} from './desks.js'
import {role} from './catalog.js'

const key=value=>String(value||'').normalize('NFKC').toLowerCase().replace(/[\s，,。？！、!?.「」“”《》]+/gu,'')
export function pageQuestion(message){
 // “继续写这一稿” refers to the current conversation, not a saved page.
 if(/^(?:接着|继续)/u.test(message)&&!/(?:那|上次|之前|书签)/u.test(message))return null
 const m=message.match(/^(?:找回|找一下|找找|打开|翻到|翻开|接着看|接着写|继续看|继续写|回到|接着|继续|看看|看)(?:上次|之前)?(?:在)?(.{0,64}?)(?:留下的|留的|写的|交的|的)?(?:那|这一|这|上次那)?(?:一)?(?:份稿子|份稿|篇稿子|篇稿|稿子|稿|项目书签|书签)$/u)
 if(!m)return null
 const term=key(m[1])
 return {kind:'saved',term}
}

export function savedPages(s,term){
 const needle=key(term)
 const places=new Map()
 for(const t of tables(s)){
  if(!t.project)continue
  const id=t.project.id
  if(!places.has(id))places.set(id,[])
  places.get(id).push(t.title)
 }
 const rows=[]
 for(const p of s.projects||[]){
  const {bookmark:b,version:v,job:j,latest}=resumeProject(s,p.id)
  if(!b)continue
  const title=v.brief?.title||j.title
  const by=[...new Set(v.steps.filter(step=>step.output?.trim()).map(step=>role(step.actor,s.guests)?.name).filter(Boolean))]
  const sources=[p.name,title,...by,...(places.get(p.id)||[])]
  const match=sources.find(x=>key(x).includes(needle))
  if(!match)continue
  const tag=p.status!=='open'?'已归档':latest.n!==v.n?'另有第 '+latest.n+' 稿':'项目书签'
  rows.push({id:p.id,jobId:j.id,n:v.n,by:p.name,title,tag,updated:b.updated,
   provider:match===p.name||match===title?by.join('、')||'手帐':match})
 }
 rows.sort((a,b)=>b.updated-a.updated)
 const text=!rows.length?'没找到对应的项目书签。可以换个项目名、伙伴名或地点再问，也可以去委托簿找还没留书签的稿子。':
  rows.length===1?'找到了。点开看当时留的那一稿。':
  '找到 '+rows.length+' 份书签。'+(rows.length>3?'先看最近的三份。':'')+'你想接着看哪一份？'
 return {text,rows}
}
