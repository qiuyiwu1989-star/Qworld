import {role,roster,skill,suggestTeam} from '../shared/catalog.js'
import {dictate} from './dictate.js'
import {input,primary,link,note,say,wrap,p} from './dom.js'

// Only the request line influences routing. Pasted material is never a command.
function plan(s,a){
 const [first,...lines]=(a.draft||'').trim().split('\n')
 const people=[...roster,...s.guests.filter(g=>g.status==='active')]
 const prefix=first.replace(/^(?:请|让|麻烦)?\s*@?/,'')
 const named=people.filter(r=>prefix.toLowerCase().startsWith(r.name.toLowerCase())&&
  /^[，,：:\s]|^(?:帮|请|来|写|找|查|整理|核对|给|做|把|看|设计)/.test(prefix.slice(r.name.length)))
 if(named.length>1||named.length&&a.owner&&a.owner!==named[0].id)return {issue:'这句话和当前人选有冲突。请改一下称呼，或手动指定分工。'}
 const owner=a.owner||named[0]?.id
 const request=named.length?prefix.slice(named[0].name.length).replace(/^[，,：:\s]+/,''):first
 if(request.length>220||lines.join('\n').trim().length>16000)return {issue:'第一行请控制在 220 字内，材料最多 16000 字。'}
 if(!request)return {issue:'想请伙伴做什么？'}
 const suggestion=suggestTeam(request)
 const search=/找.{0,18}(资料|出处|例子|案例|方法|章节)|检索|查找|查证|查一下|搜一下/.test(request)
 const writing=/写|起草|拟一|策划|设计一|创作|翻译|润色/.test(request)
 const id=writing?'write':search?'research':suggestion.id==='research'?'write':suggestion.id
 const k=skill(id)
 const local=id!=='write'&&(!owner||owner===k.lead)
 const team=owner?[owner]:id===suggestion.id?suggestion.team:k.team
 const context=lines.join('\n').trim()
 const topic=local&&id==='research'?(request.match(/[“「《"]([^”」》"]+)[”」》"]/)?.[1]||
  request.replace(/^(?:请)?(?:帮我|给我)?(?:找找|找一下|找|检索|查找|查证|查一下|搜一下)(?:一些|几个|几条)?(?:关于)?/,'').replace(/(?:的)?(?:资料|出处|例子|案例|章节)[。！？]?$/,'').trim()):request
 if(!topic)return {issue:'想找什么主题的资料？'}
 const payload={type:'task',skill:local?id:'write',owner:team[0],team,title:topic,
  goal:local?k.goal:request,context,provider:local?'local':s.providers.find(r=>r.ready&&r.name==='qwen')?.name||s.providers.find(r=>r.ready)?.name}
 return {payload,missing:local&&id!=='research'&&!context?k.hint:null}
}

export function handoff(c,a){
 const s=c.state(),person=role(a.owner,s.guests)
 const reply=note('')
 reply.setAttribute('role','status')
 const memo=input(a.draft,person?'直接说想让对方做什么，材料可另起一行。':'比如，范德，帮我找关于「自主提问」的例子。',v=>{a.draft=v;reply.textContent=''},4,16221)
 memo.setAttribute('aria-label','给伙伴的口信')
 const mic=dictate(c,memo)
 function details(payload){
  if(mic.hasAttribute('aria-busy'))return say('先确认或取消语音输入。',true)
  c.open('compose',payload||{owner:a.owner,skill:a.skill,title:(a.draft||'').slice(0,220),context:(a.draft||'').slice(220)})
 }
 async function check(){
  if(mic.hasAttribute('aria-busy'))return say('先确认或取消语音输入。',true)
  const {payload,missing,issue}=plan(s,a)
  if(issue||missing){
   reply.textContent=issue||'还需要材料。请另起一行，'+missing
   memo.focus()
   return
  }
  if(s.settings.paused){reply.textContent='目前暂停接单，请先在设置里恢复。';return}
  if(!payload.provider){reply.textContent='还没有可用的文字通道。请在设置中连接，或在下方选择本机工具。';return}
  const raw=memo.value
  const preview=await c.post('preview',payload)
  if(!c.visible()||!memo.isConnected)return
  if(raw!==memo.value)return say('口信有改动，请重新预览。',true)
  c.open('preview',{payload,preview,origin:a})
 }
 c.render('发起委托',wrap('plazaLetter',p(person?'想请'+person.name+'做什么？':'今天想和伙伴一起做什么？'),memo,reply,
  wrap('plazaActions',mic,primary('看分工',check,'arrow')),
  note('第一行说想法，下面可以贴材料。确认前不会交办。'),
  link('自己安排分工与细节',()=>details(plan(s,a).payload))))
}
