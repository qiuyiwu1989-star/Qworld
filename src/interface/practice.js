import {el,btn,primary,line,row,p,title,note,copy,time,tag,short,tab,link,select,field,input,wrap,disclose,empty,say,download} from './dom.js'
import evaluation from '../eval/report.json' with {type:'json'}
import {latest,definition} from '../shared/catalog.js'

const descriptions={question:'换一个问题',before:'先写下我的答案',dissent:'哪条异议最值得保留？',after:'对照后，我会怎样回答？',outcome:'什么证据让我坚持或改变了判断？'}
export function retest(c,a){
 const j=c.state().jobs.find(j=>j.id===a.id)
 if(!j||j.status!=='accepted'||j.trial||j.type==='chat')return c.render('复验判断',note('请先选择已采纳的正式委托。'),btn('找一份成果',()=>c.open('exhibits')))
 const v=latest(j)
 a.n??=v.n;a.count??=j.retests?.length||0
 if(a.n!==v.n||a.count!==(j.retests?.length||0))return c.render('原记录已变化',note('为避免重复，本次内容没有写入。'),copy(Object.keys(descriptions).map(k=>a[k]).filter(Boolean).join('\n')),btn('重新核对',()=>c.open('retest',{id:j.id},true)))
 const write=(key,placeholder)=>field(descriptions[key],input(a[key],placeholder,v=>{a[key]=v},3,1200))
 const submit=async()=>{
  await c.post('retest',{id:j.id,n:v.n,count:a.count,question:a.question,dissent:a.dissent,before:a.before,after:a.after,outcome:a.outcome})
  c.open('detail',{id:j.id},true);say('这次判断已留在第 '+v.n+' 稿的记录里')
 }
 const begin=()=>{
  if(!a.question?.trim()||!a.before?.trim())return say('先写一个新问题和自己的回答。',true)
  if(a.question.trim()===j.title)return say('试着换一个情境，看看原判断能否迁移。',true)
  a.compare=true;c.repaint()
 }
 c.render('复验一次判断',tag(a.compare?'第二步 · 对照':'第一步 · 独自回答'),
 note('原委托 · '+short(j.title,90)+'　/　第 '+v.n+' 稿'),
 ...(!a.compare?[p('换一个例子。暂时不看原来那份交付，试着靠自己做一次判断。'),
 write('question','哪个新情境也需要做这个判断？'),write('before','我的判断和理由是…'),primary('保留初答，打开旧稿',begin)]
 :[wrap('tinted',el('b',a.question),copy(a.before)),note('刚才的回答已保留在本页，保存前不会写入手帐。'),
 disclose('对照第 '+v.n+' 稿',copy(v.output),v.decision&&p('当时的决定　'+v.decision),j.reflection&&p('复盘　'+j.reflection)),
 write('dissent','哪些反例能让我重新考虑？'),write('after','我现在会这样处理…'),write('outcome','用什么观察说明这件事？'),
 note('完全由你记录，仅进本机手帐。不会发给模型，也不会自动写成长期记忆。'),
 row(primary('保存这次复验',submit),btn('回到初答',()=>{a.compare=false;c.repaint()}))]))
}
export function retestNotes(j,v){
 const records=j.retests?.filter(x=>x.n===v.n)||[]
 return records.length?wrap('break',title('判断复验 · '+records.length),...records.map(t=>disclose(time(t.at)+'　'+short(t.question),...Object.entries(descriptions).flatMap(([key,label])=>[note(label),copy(t[key])])))):null
}

const {suiteHash,currentHash,shelfHash}=evaluation.provenance
function selection(state){
 const all=state.pickedCases||[]
 const selected=[]
 for(const t of evaluation.cases){
  const old=all.find(x=>x.id===t.id)
  if(old?.definition===definition(t))selected.push({id:t.id,definition:old.definition,updated:old.updated})
 }
 return {suiteHash,currentHash,shelfHash,picks:selected}
}
const signature=state=>JSON.stringify(selection(state))
const obsolete='固定题已变化。请核对当前选择，再手动复测。'
function liveReport(report,save){
 const {summary,cases,finishedAt,limits,current}=report
 const at=new Date(finishedAt).toLocaleString('zh-CN',{hour12:false})
 return wrap(summary.failed?'callout':'tinted',
  row(tag('本次复测'),tag(summary.failed?summary.failed+' 题未通过':'全部通过',summary.failed?'warm':'')),
  el('div','通过 '+summary.passed+' / '+summary.total+' 题','big'),
  note(at+' · '+current),
  ...cases.map(t=>disclose('本次证据 · '+t.id+' · '+(t.status==='pass'?'通过':'未通过'),
   p(t.question),note('实际观察'),copy(t.evidence),note('输入'),copy(t.input),
   note('判断标准'),copy(t.expected),note('核对方法　'+t.method))),
  note(limits),row(btn('导出本次结果',save,'secondary','download')),
  note('结果仅在这个页面保留。导出包含本次题目、标准、观察和时间。'))
}
export function evaluations(c,a){
 const {summary:s,groups,cases,scope,approval,baseline,current,rerun}=evaluation
 const currentPicks=c.state().pickedCases||[]
 const choice=t=>currentPicks.find(x=>x.id===t.id)
 const picked=t=>choice(t)?.definition===definition(t)
 const included=cases.filter(picked)
 const revised=currentPicks.length-included.length
 const payload=selection(c.state())
 const key=JSON.stringify(payload)
 const same=()=>signature(c.state())===key
 const redraw=()=>{if(c.visible())c.repaint()}
 if(a.replay && a.replay.key!==key){
  delete a.replay
  a.message=obsolete
 }
 const mark=async t=>{
  try{
   await c.post('benchmark',{id:t.id,action:picked(t)?'remove':'keep',definition:definition(t),updated:choice(t)?.updated??null})
   a.message=''
  }catch(e){a.message=e.message}
  redraw()
 }
 const run=async()=>{
  if(a.running||!included.length)return
  if(!same()){a.message=obsolete;redraw();return}
  a.running=true
  a.message=''
  delete a.replay
  redraw()
  try{
   const report=await c.request('recheck',payload)
   if(!same())a.message=obsolete
   else a.replay={key,report}
  }catch(e){a.message=e.message||'复测中断。请核对选题后手动重试。'}
  finally{a.running=false;redraw()}
 }
 const save=()=>{
  if(!same()||a.replay?.key!==key){a.message=obsolete;redraw();return}
  const result=a.replay.report
  download('懿世界-固定题复测-'+result.finishedAt+'.json',JSON.stringify(result,null,2)+'\n','application/json')
 }
 const replay=primary(a.running?'正在复测…':'复测我的固定题',run,'flag')
 replay.disabled=!!a.running||!included.length
 const visible=cases.filter(t=>(!a.mine||choice(t))&&(!a.group||a.group===t.group)&&(!a.change||a.change===t.change))
 const set=(k,v)=>{a[k]=v;c.repaint()}
 const feedback=wrap('')
 feedback.setAttribute('aria-live','polite')
 if(a.message)feedback.append(wrap('callout',p(a.message)))
 if(a.replay)feedback.append(liveReport(a.replay.report,save))
 c.render('验收题库',
 wrap('tinted',el('b','我的固定验收题 · '+included.length+' / '+cases.length),
  included.length?note('构建时通过 '+included.filter(t=>t.current.status==='pass').length+' / '+included.length+' 题。复测会运行全部有效固定题，不受下方筛选影响。'):
   note('展开下方题目，对照输入和判断标准，点「纳入固定验收题」后再复测。'),
  revised>0&&note(revised+' 题已改版或下架，本次跳过。改版后请重新确认标准。'),
  row(replay,tab('只看固定题',!!a.mine,()=>set('mine',!a.mine))),
  note('只在点击时用合成材料运行。不调用模型，不计入手帐统计。')),
 feedback,
 title('构建时的报告'),
 el('div','同题对照 '+s.baselinePassed+' → '+s.currentPassed+' / '+s.comparable,'big'),
 note('基线 '+baseline+'　·　'+current),p(scope),!currentPicks.length&&note(approval),
 row(...[{id:'',title:'全部'},...groups].map(g=>tab(g.title,(a.group||'')===g.id,()=>set('group',g.id)))),
 row(...[['','所有结果'],['improved','改善 '+s.improved],['regressed','退步 '+s.regressed],['unavailable','单列 '+s.notComparable]].map(([key,name])=>tab(name,(a.change||'')===key,()=>set('change',key)))),
 note('当前 '+visible.length+' 题 · 展开看两版证据'),
 !visible.length&&link('查看全部题目',()=>{a.mine=false;a.group='';a.change='';c.repaint()}),
 ...visible.map(t=>disclose(t.id+'　'+t.question+(picked(t)?' · 已选':choice(t)?' · 需重新确认':''),p(t.conclusion),note('输入'),copy(t.input),note('目标'),copy(t.expected),note('基线'),copy(t.baseline.evidence),note('构建时'),copy(t.current.evidence),note('重跑单题　'+t.replay),choice(t)&&!picked(t)&&note('题意或标准已经调整，需重新确认。'),btn(picked(t)?'移出固定验收题':'纳入固定验收题',()=>mark(t)))),
 title('复现'),p('以上同题对照来自构建报告。手动复测只检查当前程序，成绩另列。可在项目目录用下列命令重新比较两版。'),copy(rerun))
}
