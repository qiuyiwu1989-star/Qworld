import {el,wrap,tag,btn,primary,link,row,note,p,title,line,disclose,short,time,copy,download,field,input,select} from './dom.js'
import {latest,active,dayKey,providerName,statuses,textProviders,pairedText} from '../shared/catalog.js'

const channel=(s,key)=>s.providers.find(p=>p.name===key)
const ready=(s,key)=>textProviders.includes(key)&&channel(s,key)?.ready===true
const available=(s,except)=>textProviders.filter(k=>k!==except&&ready(s,k))
const pairs=s=>s.jobs.filter(j=>j.pair?.from==='')
const details=(s,j)=>s.jobs.filter(k=>k.pair?.from===j.id)
const label=j=>j.status==='tested'?'已答题':statuses[j.status]
const terms='两次使用相同的应用文字。各通道可能附加不同的系统上下文，也可能共用模型、资料或账户。两份答复不能证明来源独立。'
const sample={title:'书架上原有 8 本书，借出 3 本，又归还 1 本。书架上现在有几本？有哪些前提？',goal:'给出数量、成立的前提、一个反例和一种核实办法。',context:''}

const boundary=key=>key==='qwen'?'仅本机 · Qwen3-4B':'外部客户端'
const afterLocal='若要完成对照，第二次需另行确认把同一份文字交给外部客户端。'
function disclosure(key){
 if(!key)return '确认前不会调用模型。'
 return key==='qwen'
  ?'应用文字留在本机，由 Qwen3-4B 离线处理。无需登录，无外部模型费。小模型可能答错，请核实。'
  :'确认后，应用文字会交给 '+providerName[key]+' 外部客户端，可能发送至模型服务并消耗账户额度。费用以客户端和账户记录为准。'
}
function describe(j){
 const v=latest(j),step=v.steps[0],usage=step?.usage
 const elapsed=step&&v.started?Math.max(0,(step.at-v.started)/1000).toFixed(1)+' 秒':'耗时未记录'
 const charge=j.provider==='qwen'?'无外部模型费':usage?.usd==null?'费用未报告':'客户端报告 $'+usage.usd
 const tokens=usage?'输入 '+(usage.input??'未报告')+' · 输出 '+(usage.output??'未报告')+' tokens':'用量未报告'
 return [providerName[j.provider],label(j),boundary(j.provider),time(v.at),elapsed,tokens,charge]
}
function summary(c,j){
 const v=latest(j)
 return wrap('break',row(el('b',providerName[j.provider]),tag(label(j))),
  note(describe(j).slice(2).join('　·　')),v.output&&copy(v.output),
  v.flags?.length&&note(v.check),v.error&&note(v.error),v.cancellation&&note(v.cancellation),
  active(j.status)&&btn('停止这次答题',async()=>{
   await c.post('decision',{id:j.id,n:v.n,status:j.status,action:'cancelled'});c.repaint()
  },'danger'))
}
function exportPair(first,second,decision){
 const all=[first,second]
 const content=['# 同题对照',first.title,'判断标准　'+first.goal,first.context&&'本次材料\n'+first.context,terms,
  ...all.flatMap(j=>['## '+describe(j).join('　·　'),latest(j).output]),
  decision?.trim()&&'## 我的观察\n'+decision.trim()]
 return download('懿世界-通道对照-'+dayKey()+'.md',content.filter(Boolean).join('\n\n'))
}
const payload=(a,tool,id='')=>({
 type:'task',skill:'write',provider:tool,demo:true,pair:id,owner:'kimi-code',team:['kimi-code'],
 title:a.title,goal:a.goal,context:a.context
})

// Use the same application text and whitespace normalization as the pair protocol.
// Never shorten the user's draft to fit a model, or silently switch its destination.
function promptLength(body){
 return pairedText({title:body.title?.trim()||'',goal:body.goal?.trim()||'',context:body.context?.trim()||''}).length
}
function localLimit(s){
 const max=channel(s,'qwen')?.maxChars
 return Number.isSafeInteger(max)&&max>0?max:4800
}
function reason(s,body,count){
 const {provider:key,pair}=body
 if(s.queueFault)return s.queueFault
 if(s.settings.paused)return '当前暂停接单，请先在设置中恢复。'
 if(!pair&&available(s).length<2)return '还缺可用的第二条通道。可以先准备题目。'
 if(!key)return '请选择一条已就绪的通道。'
 if(!ready(s,key))return providerName[key]+' 暂不可用，请重新核对或手动改选。'
 if(pair){
  const first=s.jobs.find(j=>j.id===pair)
  if(first?.status!=='tested'||first.provider===key)return '第二次须使用另一条通道。'
  if(details(s,first).some(j=>active(j.status)||j.status==='tested'))return '这组对照已经发出或完成。'
 }
 const pending=s.jobs.filter(j=>active(j.status)&&textProviders.includes(j.provider))
  .reduce((n,j)=>n+j.team.length-(latest(j).startedCalls||0),0)
 if(s.settings.limit-s.calls-pending<(pair?1:2))return pair?'今日模型调用额度不足一次。':'今日模型调用额度不足两次。'
 if(count>localLimit(s)){
  const extra=count-localLimit(s)
  if(key==='qwen')return pair?'本机千问装不下完整试题。请手动改选其他通道，或重新起题后缩短 '+extra+' 字。':'本机千问装不下完整试题。请缩短 '+extra+' 字或手动改选。'
  if(!pair&&available(s,key).every(k=>k==='qwen'))return '第二次只能使用本机千问。请先缩短 '+extra+' 字，确保两次都能收到完整试题。'
 }
 if(!body.title?.trim()||!body.goal?.trim())return '填好题目和判断标准后可预览。'
 return ''
}
function picker(c,s,name,chosen,choose,exclude){
 const options=textProviders.filter(k=>k!==exclude).map(k=>[
  k,providerName[k]+' · '+(k==='qwen'?'仅本机':'外部客户端')+(ready(s,k)?'':' · 未就绪')
 ])
 if(!chosen)options.unshift(['','请选择已就绪的通道'])
 const box=select(options,chosen||'',v=>{choose(v);c.repaint()})
 box.setAttribute('aria-label',name)
 for(const option of box.options)option.disabled=!ready(s,option.value)
 return field(name,box)
}
function recheck(c){
 return row(btn('重新核对登录',async()=>{await c.post('probe');if(c.visible())c.repaint()}),link('查看通道与费用',()=>c.open('channels')))
}
function previewControl(c,makeBody){
 const counter=note(''),message=p('')
 message.setAttribute('role','status')
 const preview=primary(makeBody().pair?'预览第二次发送':'预览第一次发送',async()=>{
  const body=makeBody()
  if(update())return
  const result=await c.post('preview',body)
  if(!c.visible()||JSON.stringify(body)!==JSON.stringify(makeBody()))return
  if(result.provider!==body.provider)throw Error('通道已变化，请重新预览。')
  c.open('pairPreview',{body,result})
 })
 function update(){
  const s=c.state(),body=makeBody(),count=promptLength(body),max=localLimit(s)
  const showLimit=body.provider==='qwen'||ready(s,'qwen')&&(!body.pair||s.jobs.find(j=>j.id===body.pair)?.provider!=='qwen')
  counter.textContent='完整应用文字共 '+count+' 字（含应用说明）'+(showLimit?' · 本机千问上限 '+max+' 字'+(count>max?'，超出 '+(count-max)+' 字。不会截短。':''):'')
  const issue=reason(s,body,count)
  if(message.textContent!==issue)message.textContent=issue
  message.hidden=!issue
  preview.disabled=!!issue
  return issue
 }
 update()
 return {counter,message,preview,update}
}
function pairPreview(c,{body,result}){
 const count=body.pair?'第二次':'第一次',key=body.provider,prompt=result.prompts[0].prompt
 const blocked=reason(c.state(),body,prompt.length)
 const size='共 '+prompt.length+' 字'+(key==='qwen'?'，本机千问上限 '+localLimit(c.state())+' 字':'')
 const destination=key==='qwen'?'本次文字留在本机。':'本次文字交给 '+providerName[key]+' 外部客户端。'
 const scope=body.pair?'未附第一份答复、私人判断或记忆。':key==='qwen'?afterLocal:'第二次需另行选择并确认。'
 const send=primary('发给 '+providerName[key]+' 一次',async()=>{
  const issue=reason(c.state(),body,prompt.length)
  if(issue)throw Error(issue)
  const {id}=await c.post('submit',{...body,confirmation:result.key})
  c.first('pairDetail',{id:body.pair||id})
 })
 send.disabled=!!blocked
 c.render('核对'+count+'发送',row(tag(providerName[key]),tag(boundary(key)),tag('计入今日限次 · 1 次','warm')),
  wrap('callout',p(disclosure(key)),note('以下是本次交给该通道的全部应用文字，'+size+'。对照练习不计入正式成果。')),
  copy(prompt),note(destination+scope),
  blocked&&p(blocked),row(send,btn('返回',c.pop)))
}

export function pairDetail(c,a){
 const s=c.state(),found=s.jobs.find(j=>j.id===a.id)
 const first=found?.pair?.from?s.jobs.find(j=>j.id===found.pair.from):found
 if(!first?.pair)return c.render('未找到这组对照',btn('查看所有对照',()=>c.first('comparisons')))
 const attempts=details(s,first),second=attempts[0]
 const complete=second?.status==='tested'
 const next=first.status==='tested'&&!complete&&!active(second?.status)
 let follow
 if(next){
  const choices=available(s,first.provider)
  // Retain the attempted destination, including an offline local model. A
  // replacement is a new explicit selection and a new preview.
  a.secondTool??=second?.provider||(choices.length===1?choices[0]:undefined)
  const pick=picker(c,s,'第二次问哪一条',a.secondTool,k=>a.secondTool=k,first.provider)
  const test=previewControl(c,()=>payload(first,a.secondTool,first.id))
  follow=wrap('tinted',pick,p(!a.secondTool&&first.provider==='qwen'?afterLocal:disclosure(a.secondTool)),note('只带相同题目、材料和标准，第一份答复不会发给它。'),
   test.counter,test.message,test.preview,recheck(c))
 }
 c.render('本次同题对照',tag(complete?'已收到两份答复':'尚未完成两次答题'),p(first.title),
 disclose('查看共同材料与判断标准',p(first.goal),first.context&&copy(first.context)),note(terms),
 summary(c,first),second&&summary(c,second),
 attempts.length>1&&disclose('以往尝试',...attempts.slice(1).map(j=>summary(c,j))),
 follow,
 complete&&wrap('tinted',title('哪一点值得再查？'),
 field('我的观察',input(a.decision,'两份回答的分歧是什么？用什么证据核对？',v=>a.decision=v,3,1600)),
 note('这段观察只放进本次下载文件。两份完整答复和题目都在文件内，分享前请检查。'),
 primary('下载这组对照',()=>exportPair(first,second,a.decision),'download')),
 row(link('所有对照',()=>c.first('comparisons')),link('重新起题',()=>c.open('comparisons',{title:first.title,goal:first.goal,context:first.context,tool:first.provider}))))
}
function comparisons(c,a){
 const s=c.state(),usable=available(s),all=pairs(s)
 a.tool??=usable[0]
 const start=previewControl(c,()=>payload(a,a.tool))
 const edit=key=>value=>{a[key]=value;start.update()}
 c.render('同题对照',note('同一道题，依次问两条不同的文字通道。由 Kimi 岗登记为演练，每次都要单独确认，合计占用今日 2 次模型额度。'),
  wrap('tinted',row(tag('已就绪 '+usable.length+' / '+textProviders.length),tag('今日 '+s.calls+' / '+s.settings.limit)),
   ...textProviders.map(k=>note(providerName[k]+'　'+(channel(s,k)?.reason||'尚不可用'))),recheck(c)),
  picker(c,s,'先问哪一条',a.tool,k=>a.tool=k),note(disclosure(a.tool)+(a.tool==='qwen'?afterLocal:'')),
  field('题目',input(a.title,'尽量使用可查证、没有私人信息的问题',edit('title'),2,220)),
  field('判断标准',input(a.goal,'事先写清什么算答对',edit('goal'),2,800)),
  field('共同材料 · 可选',input(a.context,'只有这一段材料会进入两次预览',edit('context'),3,12000)),
  start.counter,start.message,
  row(start.preview,link('填入书架练习题',()=>{
   if([a.title,a.goal,a.context].some(v=>v?.trim())&&!confirm('替换正在编辑的题目、判断标准和材料？'))return
   Object.assign(a,sample);c.repaint()
  })),
  note('每次调用都计入今日限次。通道就绪后仍可能执行失败，失败不会自动重发。'),
  all.length>0&&title('以前的对照'),
  ...all.map(j=>{
   const sent=details(s,j)[0]
   const second=sent?providerName[sent.provider]+' '+label(sent):'第二次未发送'
   return line(short(j.title,58),time(j.created)+'　·　'+providerName[j.provider]+' '+label(j)+'　·　'+second,()=>c.open('pairDetail',{id:j.id}))
  }))
}
export const comparisonViews={comparisons,pairPreview,pairDetail}
