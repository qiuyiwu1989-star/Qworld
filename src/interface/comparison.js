import {el,wrap,tag,btn,primary,link,row,note,p,title,line,disclose,short,time,copy,download,field,input,select} from './dom.js'
import {latest,active,dayKey,providerName,statuses} from '../shared/catalog.js'
const tools=['codex','claude']
const other=tool=>tools.find(k=>k!==tool)
const ready=(s,key)=>s.providers.some(p=>p.name===key&&p.ready)
const pairs=s=>s.jobs.filter(j=>j.pair?.from==='')
const details=(s,j)=>s.jobs.filter(k=>k.pair?.from===j.id)
const label=j=>j.status==='tested'?'已答题':statuses[j.status]
const terms='两次发送的应用文字完全相同。客户端会附加各自的系统上下文。不同客户端可能使用相同的模型、资料或账户，不能据此证明独立性。'
const sample={title:'书架上原有 8 本书，借出 3 本，又归还 1 本。书架上现在有几本？有哪些前提？',goal:'给出数量、成立的前提、一个反例和一种核实办法。',context:''}
function describe(j){
 const v=latest(j),step=v.steps[0],usage=step?.usage
 const elapsed=step&&v.started?Math.max(0,(step.at-v.started)/1000).toFixed(1)+' 秒':'耗时未记录'
 const charge=usage?.usd==null?'费用未报告':'客户端报告 $'+usage.usd
 const tokens=usage?'输入 '+usage.input+' · 输出 '+usage.output+' tokens':'用量未报告'
 return [providerName[j.provider],label(j),time(v.at),elapsed,tokens,charge]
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
async function examine(c,body){
 const result=await c.post('preview',body)
 if(c.visible())c.open('pairPreview',{body,result})
}
function pairPreview(c,{body,result}){
 const count=body.pair?'第二次':'第一次'
 c.render('核对'+count+'发送',row(tag(providerName[body.provider]),tag('1 次模型调用','warm')),
 note('下方是本次会交给客户端的全部应用文字。对照练习不计入正式成果。每次单独消耗账户额度。'),
 copy(result.prompts[0].prompt),note(body.pair?'未附第一份答复、私人判断或记忆。':'这次只问第一条通道。第二次要重新确认。'),
 row(primary('发给 '+providerName[body.provider]+' 一次',async()=>{
  const {id}=await c.post('submit',{...body,confirmation:result.key})
  c.first('pairDetail',{id:body.pair||id})
 }),btn('返回',c.pop)))
}
export function pairDetail(c,a){
 const s=c.state(),found=s.jobs.find(j=>j.id===a.id)
 const first=found?.pair?.from?s.jobs.find(j=>j.id===found.pair.from):found
 if(!first?.pair)return c.render('未找到这组对照',btn('查看所有对照',()=>c.first('comparisons')))
 const attempts=details(s,first),second=attempts[0]
 const complete=second?.status==='tested'
 const candidate=other(first.provider)
 const next=first.status==='tested'&&!complete&&!active(second?.status)
 const test=next&&primary('预览第二次发送',()=>examine(c,payload(first,candidate,first.id)))
 if(test)test.disabled=!ready(s,candidate)||s.settings.paused||s.calls>=s.settings.limit
 c.render('本次同题对照',tag(complete?'已收到两份答复':'尚未完成两次答题'),p(first.title),
 disclose('查看共同材料与判断标准',p(first.goal),first.context&&copy(first.context)),note(terms),
 summary(c,first),second&&summary(c,second),
 attempts.length>1&&disclose('以往尝试',...attempts.slice(1).map(j=>summary(c,j))),
 next&&wrap('tinted',p('第二条通道　'+providerName[candidate]),note('只带相同题目、材料和标准，第一份答复不会发给它。'),
  test,test.disabled&&line('第二次发送尚未就绪','检查登录、暂停状态或当日额度。不会自动重发。',()=>c.open('channels'))),
 complete&&wrap('tinted',title('哪一点值得再查？'),
 field('我的观察',input(a.decision,'两份回答的分歧是什么？用什么证据核对？',v=>a.decision=v,3,1600)),
 note('这段观察只放进本次下载文件。两份完整答复和题目都在文件内，分享前请检查。'),
 primary('下载这组对照',()=>exportPair(first,second,a.decision),'download')),
 row(link('所有对照',()=>c.first('comparisons')),link('重新起题',()=>c.open('comparisons',{title:first.title,goal:first.goal,context:first.context}))))
}
function comparisons(c,a){
 const s=c.state(),available=tools.filter(k=>ready(s,k)),all=pairs(s)
 a.tool??=available[0]||tools[0]
 const first=primary('预览第一次发送',()=>examine(c,payload(a,a.tool)))
 first.disabled=available.length!==2||s.settings.paused||s.settings.limit-s.calls<2
 c.render('同题对照',note('用同一个问题，分别问两条文字通道。由 Kimi 岗登记为演练，两次各确认一次。只在你确认的那一步调用。'),
  wrap('tinted',row(tag('已登录 '+available.length+' / 2'),tag('今日 '+s.calls+' / '+s.settings.limit)),
   ...tools.map(k=>note(providerName[k]+'　'+(s.providers.find(p=>p.name===k)?.reason||'尚不可用'))),
   first.disabled&&p(available.length<2?'还缺可用的第二条通道。先准备题目，不会发出请求。':'请检查是否暂停或今日额度不足两次。'),
   row(btn('重新核对登录',async()=>{await c.post('probe');c.repaint()}),link('查看通道与费用',()=>c.open('channels')))),
  field('先问哪一条',select(tools.map(k=>[k,providerName[k]]),a.tool,k=>a.tool=k)),
  field('题目',input(a.title,'尽量使用可查证、没有私人信息的问题',v=>a.title=v,2,220)),
  field('判断标准',input(a.goal,'事先写清什么算答对',v=>a.goal=v,2,800)),
  field('共同材料 · 可选',input(a.context,'只有这一段材料会进入两次预览',v=>a.context=v,3,12000)),
  row(first,link('填入书架练习题',()=>{
   if([a.title,a.goal,a.context].some(v=>v?.trim())&&!confirm('替换正在编辑的题目、判断标准和材料？'))return
   Object.assign(a,sample);c.repaint()
  })),note('费用和等待时间以客户端回执与实际测量为准。登录不保证可调用。'),
  all.length>0&&title('以前的对照'),
  ...all.map(j=>line(short(j.title,58),time(j.created)+'　·　'+providerName[j.provider]+' '+label(j)+'　·　'+providerName[other(j.provider)]+' '+(details(s,j)[0]?label(details(s,j)[0]):'未发送'),()=>c.open('pairDetail',{id:j.id}))))
}
export const comparisonViews={comparisons,pairPreview,pairDetail}
