import {roster,role} from '../shared/catalog.js'
import {must} from '../runtime/store.js'
import {mentions} from './tools.js'

const known='M5 擅长统筹和交接；Claude 擅长设计与表达；iMac 擅长动手制作；小邱 擅长记录和整理；范德 擅长采访、查原文与执笔；Kimi 擅长找反例、校对和验收建议，最后拍板归岛主'
const fixedNames=roster.map(p=>JSON.stringify(p.name)).join(' | ')
const stringRule=(n=42)=>'[^|\\n\\r\\t<>]{1,'+n+'}'
const named=value=>roster.find(a=>a.name===value)?.id
const name=value=>role(value)?.name
const clean=(s,n)=>typeof s==='string'&&s.length<=n&&!/[\x00-\x1f|<>]/.test(s)&&s.trim()
const title=s=>s.replace(/^[「《“『"]|[」》”』"]$/g,'').trim()
const requested=s=>s.match(/(?:叫|取名(?:为)?|命名为|改名(?:叫|为)?|称为|名字(?:叫|是))\s*[「《“『"]([^」》”』"\n]{1,70})[」》”』"]/)?.[1]
const context=({prior,message})=>[
 prior&&'上一轮原话\n'+prior.message,
 prior&&'上一轮建议\n'+prior.output.slice(0,720),
 '最新要求\n'+message
].filter(Boolean).join('\n\n')
function priorFields(options,kind){
 return options.prior?.offerDraft?.kind===kind?options.prior.offerDraft.fields:undefined
}
// A quoted book or deliverable in the brief isn't necessarily the project.
// Only bind a title to a naming instruction or an adjacent project request.
function projectBrief(text){
 for(const match of text.matchAll(/[「《“『"]([^」》”』"\n]+)[」》”』"]/g)){
  const before=text.slice(0,match.index),after=text.slice(match.index+match[0].length)
  if(/(?:立项|项目(?:夹|名称?)?(?:是|为|改为|改成|就?叫)?|取名为?|命名为|改名(?:为|叫)?|称为|名字(?:是|叫)|(?:^|[，,。；;])\s*(?:就|改成|改为)?叫)[：:\s]*$/.test(before)||
   /^\s*(?:这个名字|这?个|的)?(?:单独|独立|另外)?(?:开成?|建成?|做成|设为|作为|新建)?(?:一?个)?(?:新?项目|立(?:个|一[个项])?项)/.test(after)){
   // Keep punctuation and resident names inside the title out of the brief.
   return {name:match[1],body:before+'「」'+after}
  }
 }
 const label=text.match(/(?:项目名(?:称)?(?:是|叫|为|改成|改为|[：:])|项目(?:就叫|叫|[：:])|改名(?:为|叫)|取名为)\s*([^，,。；;！!？?\n]+)/)
 if(label)return {name:title(label[1].replace(/的项目[吧呀]?$/,'')),body:text.replace(label[0],'「」')}
 return {body:text}
}
function statedGoal(text){
 // Time, quantity and the final deliverable often occupy separate clauses.
 // Remove administrative clauses, keeping the owner's wording and order.
 const kept=[]
 let explicit=false
 for(let part of text.replace(/\r?\n+/g,'。').split(/(?<=[，,。！？；;])/)){
  part=part.replace(/^.*「」(?:的?项目)?[：:]\s*/,'')
  const label=part.match(/(?:(?:目标|任务)(?:是|为|改为|改成|[：:])|要完成的事是)\s*[：:]?\s*/)
  if(label){
   const prefix=part.slice(0,label.index)
   const rest=part.slice(label.index+label[0].length)
   if(/^(?:别动|不动|不变|不改|保留|照旧|原样|别改)/.test(rest))continue
   explicit=true
   if(/(?:天|日|周|月|年|季度|前|内|底)\s*$/.test(prefix))kept.push(prefix)
   kept.push(rest)
   continue
  }
  if(/「」|立(?:个|一[个项])?项|(?:开|建|启动|发起|做|成立)(?:一?个)?(?:新的?)?项目|改名|命名|取名|^\s*(?:就?叫|名字|项目名)/.test(part))continue
  if(/牵头|主导|负责|搭档|协作|带队|配合|协助/.test(part)&&(mentions(part).length||/你来|你选|任选|负责人|挑|选人/.test(part)))continue
  if(/(?:想|拟|定|提|建议).{0,5}目标[吧呀呢，,。！？；;\s]*$/.test(part))continue
  kept.push(part)
 }
 const goal=kept.join('').trim().replace(/^[，,。；;]+|[，,。！？；;]+$/g,'').trim()
 if(!explicit&&!/(?:我(?:们)?(?:想|要|希望)|打算|专门|第一[步稿版]|完成|交付|做成|最终|最后|月底|年底|[零一二三四五六七八九十百千万两\d])/.test(goal))return
 return goal
}
const system='你为私人工作岛拟定候选方案。保留明确给定的人名、职责和数量。没有指定的才能建议。不要声称已执行；不要加字段名、解释、命令、网址或账号。'
const shared={system,temp:.15,max:245}
const chooseLead=(message,team)=>{
 const text=message.replace(/\s/g,'')
 for(const task of ['主导|牵头|担任负责人|带队|当负责人|领队|总负责','负责']){
  const pick=team.find(id=>new RegExp(name(id)+'(?:来|做)?(?:'+task+')','i').test(text)||
   new RegExp('(?:负责人|牵头人)(?:改成|改为|是|换成|由|就让)?'+name(id),'i').test(text))
  if(pick)return pick
 }
 return team[0]
}
export function grouping(message){
 return /谁.{1,28}谁|(?:现有|已有|现在|岛上).{0,12}(?:成员|伙伴|人手|同事).{0,15}(?:组合|搭配|安排|分配)|(?:选|挑|找).{0,9}(?:位|个)人.{0,14}(?:干|做|分工|搭档|组队)|谁.{0,9}(?:适合|把关|来做|能帮|负责.{1,8}(?:资料|设计|测试|审核))|推荐.{0,8}(?:伙伴|小队|成员|人选)|(?:分给|分配给|分派给|分一下工|组.{0,3}(?:队|小组)|搭.{0,4}(?:团队|小组|班子)|安排.{0,6}(?:分工|人选))/.test(message)
}
function chooseNumber(message){
 if((message.match(/谁/g)||[]).length>=3)return 3
 const number=message.match(/([两二三四五六2-6])\s*(?:位|人|个|岗)/)?.[1]
 return ({两:2,二:2,三:3,四:4,五:5,六:6})[number]||Number(number)||(/谁.{0,20}谁/.test(message)?2:3)
}
// Each non-terminal is the subset of residents who are still available.
// Names are unique by construction. The model still chooses which person
// gets which part of the job and decides what that part should be.
function seatGrammar(n,required,tasks){
 const rules=new Map()
 function next(seats,left){
  if(!left)return ''
  const key='team'+seats.join('')
  if(rules.has(key))return ' "|" '+key
  const needed=seats.filter(i=>required.includes(roster[i].id))
  const choices=needed.length===left?needed:seats
  const job=tasks?JSON.stringify(tasks[n-left]):'job'
  const options=choices.map(i=>JSON.stringify(roster[i].name)+' "|" '+job+next(seats.filter(j=>j!==i),left-1))
  rules.set(key,key+' ::= '+options.join(' | '))
  return ' "|" '+key
 }
 const top=next(roster.map((_,i)=>i),n)
 return ['root ::= '+top.split(' ').at(-1),'job ::= '+stringRule(42),...rules.values()].join('\n')
}
function tasksNamedByOwner(text,n){
 const split=text.split('谁').slice(1).map(part=>part.split(/[，,、。！？；;?]/)[0].replace(/^(?:(?:更|最)?适合|来|负责|把关的|帮我|把(?!关))+/,'').replace(/一下$|[吧呀呢]$/,'').trim())
 if(split.length===n&&split.every(t=>/^[一-龥a-zA-Z\d ]{2,17}$/.test(t)))return split
 const assigned=text.match(/(?:把|将)([^，,。；;？\n]{2,56})(?:分给|分配给|分别交给|交给不同)/)?.[1].split(/、|与|和/)
 if(assigned?.length===n&&assigned.every(t=>/^[一-龥a-zA-Z\d ]{2,17}$/.test(t)))return assigned
}
function recommend(task){
 if(/^(?:负责|做)?(?:把?(?:最后|最终)(?:这?一道)?关(?:口)?|(?:最后|最终)?(?:把关|终审|拍板|验收|采纳|批准))$/.test(task))return '最后把关，交岛主确认'
 return task.replace(/(?:全权|最终|最后)(?:验收|批准|决策|采纳)|(?:直接|替我)(?:发送|发布|验收|采纳)|拍板/g,'提出建议，交岛主确认')
}
async function lineup(options,call){
 const requested=mentions(options.message)
 const n=Math.max(chooseNumber(options.message),requested.length),message=context(options)
 const explicit=tasksNamedByOwner(options.message,n)
 const prompt='可选常住伙伴只有'+known+'。选 '+n+' 位不同的人，各自承担一件事。格式是「名字|具体分工|名字|具体分工」以此类推，不要用引号。每人只承担一件具体的事，不能交叉，完整覆盖原来的要求。分工各不超过 20 字。'+(explicit?'按「'+explicit.join('、')+'」的顺序匹配人选。':'先给最适合牵头的人。')+'\n'+message
 const text=await call(prompt,{...shared,grammar:seatGrammar(n,requested,explicit),max:400})
 const parts=text.split('|').map(x=>x.trim())
 const assignments=new Map()
 for(let i=0;i<n*2;i+=2){
  const actor=named(parts[i]),task=clean(parts[i+1],72)
  if(actor&&task&&!assignments.has(actor))assignments.set(actor,recommend(task))
 }
 const team=[...assignments.keys()]
 if(team.length<2)return {output:'我还没找到两份互补的分工。你想先解决哪一部分？'}
 const output=(team.length===n?'我建议这样分。':'暂时只找到 '+team.length+' 份不重复的分工。')+'\n'+team.map(key=>name(key)+'　'+assignments.get(key)).join('\n')
 return {output,offer:{kind:'meet',team,label:'请他们到广场'}}
}
async function project(options,call){
 const prompt='为岛主拟一份立项建议。可选伙伴只有'+known+'。用以下格式输出一行「项目名|完整项目目标|负责人|搭档」，负责人和搭档必须是两个不同的人。保留用户指定的项目名、时间、数量和最终交付要求，不得把完整目标缩成第一步。没有指定目标时才建议。目标限 65 字。\n'+context(options)
 const raw=await call(prompt,{...shared,grammar:'root ::= '+stringRule(36)+' "|" '+stringRule(95)+' "|" actor "|" actor\nactor ::= '+fixedNames})
 const [first,predicted,person,peer]=raw.split('|').map(s=>s.trim())
 const {name:specified,body:message}=projectBrief(options.message),old=priorFields(options,'project')
 const unchanged=/(?:目标|任务|要求).{0,4}(?:别动|不动|不变|不改|保留|照旧|原样|别改)|(?:不动|不用改|不改|保留|别改|不变|照旧).{0,6}(?:目标|任务|要求)/.test(message)
 const goal=(unchanged&&old?.goal)||statedGoal(message)||(!/目标|调整方向|改为做|任务|需求|要求/.test(message)&&old?.goal)||predicted
 const changingName=/改名|名字.{0,5}(?:叫|改|换)|取名|改成叫|改为叫|就叫|换个名/.test(message)
 const proposed=clean(specified||(!changingName&&old?.name)||title(first),70)
 must(proposed&&clean(goal,240)&&named(person)&&named(peer),'项目建议缺少名称、目标或负责人。换句话说，我再整理一次。')
 const who=mentions(message)
 const lead=chooseLead(message,who)||old?.lead||named(person)
 let team=!who.length&&old?[...old.team]:[...new Set([lead,...who])]
 if(team.length<2&&!/独自|一人负责|只让|不用搭档/.test(message)&&(!old||who.length)){
  const pick=[named(peer),named(person),'kimi-code','claude'].find(k=>k!==lead)
  if(pick)team.push(pick)
 }
 const output='我建议把「'+proposed+'」作为一个项目。\n'+goal+'\n'+name(lead)+'牵头'+(team.length>1?'，'+team.slice(1).map(name).join('、')+'协作。':'。')
 const invite={kind:'project',label:'建这个项目',fields:{action:'create',name:proposed,goal,team,lead}}
 return {output,invite,hint:'还没建项目。可以直接说改哪儿，确认后只建立本机项目夹。'}
}
async function guest(options,call){
 const prompt='给一位试岗的伙伴起草入职建议。格式为「简短昵称|具体岗位|试做一件什么事以及合格标准」。指定的名字必须原样保留，未指定可起一个好记的中文昵称。岗位最多12字。试做内容限65字，聚焦用户提出的任务，给出可核对的结果，不要涉及外发或真实账号。只输出一行。\n'+context(options)
 const raw=await call(prompt,{...shared,grammar:'root ::= '+stringRule(15)+' "|" '+stringRule(22)+' "|" '+stringRule(96)})
 const [first,roleName,expected]=raw.split('|').map(s=>s.trim())
 const old=priorFields(options,'guest')
 const justName=old&&/名字|改名|叫/.test(options.message)&&!/(负责|职责|核对|只用|只做|岗位|试做|验收|标准|重点|整理|制作)/.test(options.message)
 const role=justName?old.role:roleName,goal=justName?old.goal:expected
 const proposed=clean(requested(options.message)||(!/名字|取名|改名|叫/.test(options.message)&&old?.name)||title(first),18)
 must(proposed&&clean(role,42)&&clean(goal,145),'请换个说法，告诉我你希望新伙伴负责什么。')
 const output='让「'+proposed+'」试做'+role+'，你看怎么样？\n'+goal
 const invite={kind:'guest',label:'同意试岗',fields:{name:proposed,role,goal}}
 return {output,invite,hint:'尚未登记。可直接说要修改的地方。确认后只加候选，需要真实试做并由你采纳才能转正。'}
}
export function planTeam(action,options,call){
 if(action==='入职')return guest(options,call)
 if(action==='立项')return project(options,call)
 return lineup(options,call)
}
