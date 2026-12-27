import test from 'node:test'
import assert from 'node:assert/strict'
import {catalogKinds,measure,windowFor,WEEKLY} from '../src/progress/stats.js'
import {roster,dayKey} from '../src/shared/catalog.js'

// Pure fixtures. No store, HTTP server, model, browser history or island data is opened.
const today = +new Date(2028,2,2,14,30)
const previous = days => +new Date(2028,2,2-days,10)
const actor = roster[0].id
const helper = roster[1].id
function sample() {
  let id = 0
  const state = {jobs:[],events:[],usage:[],memories:[],guests:[]}
  const serial = ()=>'synthetic-'+ ++id
  const record = (ref,kind,at,by='owner',extra={})=>{
    const item = {id:serial(),ref,kind,at,actor:by,label:kind,trial:false,...extra}
    state.events.unshift(item)
    return item
  }
  function task(at,fields={}) {
    const j = {id:serial(),title:'换个问题看证据',created:at,updated:at,owner:actor,team:[actor,helper],
      provider:'local',type:'task',status:'queued',versions:[],trial:false,...fields}
    state.jobs.push(j)
    return j
  }
  function version(j,at,{status='accepted',prior='',actors=[actor],outcome='一份真实交付',title=j.title}={}) {
    const n = j.versions.length+1
    const brief = {title,prior}
    const v = {n,at,brief,status,output:outcome,steps:actors.map(a=>({
      actor:a,at:at+1,tool:'真实工具',output:'实际步骤'
    }))}
    j.versions.push(v)
    j.status = status
    j.updated = at+3
    record(j.id,'submitted',at)
    for (const step of v.steps) record(j.id,'step',step.at,step.actor)
    if (status!=='blocked') record(j.id,'ready',at+2,actor)
    if (status!=='ready') record(j.id,status,at+3,status==='blocked'?actor:'owner')
    return v
  }
  function reflect(j,at) {
    j.reflected = at
    j.reflection = '本人保留的后续判断'
    record(j.id,'reflection',at+1)
  }
  function retest(j,at,fields={}) {
    const r={id:serial(),n:j.versions.length,at,question:'另一问题',dissent:'不同意见',before:'先答',after:'对照后',outcome:'依据不足',...fields}
    j.retests??=[]
    j.retests.push(r)
    record(j.id,'retest',at+1)
    return r
  }
  const report = (days=7)=>measure(state,{days,now:today})
  return {state,task,version,record,reflect,retest,report}
}

test('本机日历包含当日和起始午夜，跨闰月、跨年、跨夏令时，不含未来',()=>{
  assert.equal(windowFor(7,today).first,'2028-02-25')
  assert.equal(windowFor(30,today).first,'2028-02-02')
  assert.equal(windowFor(90,today).first,'2027-12-04')
  const {task,version,report} = sample()
  const start = windowFor(7,today).start
  for (const at of [start-4,start,today-3,today+1]) version(task(at),at)
  const {current,previous} = report()
  assert.equal(current.created.length,2)
  assert.equal(current.accepted.length,2)
  assert.equal(previous.accepted.length,1)
  assert.equal(previous.range.end,current.range.start-1)
  const original = process.env.TZ
  try {
    process.env.TZ = 'America/New_York'
    const afterJump = +new Date(2027,2,15,0,0)
    const spring = windowFor(2,afterJump)
    assert.equal(spring.first,'2027-03-14')
    assert.equal((afterJump-spring.start)/3_600_000,23)
    const afterFall = +new Date(2027,10,8,0,0)
    assert.equal((afterFall-windowFor(2,afterFall).start)/3_600_000,25)
  } finally {
    if (original===undefined) delete process.env.TZ
    else process.env.TZ=original
  }
  assert.throws(()=>windowFor(-1,today))
  assert.throws(()=>measure({}, {days:365,now:today}))
})

test('时间窗空白时不推断增长、重要任务、复验、执行通道或资料数量',()=>{
  const {current,week,categories,roles,residents} = measure({}, {now:today})
  assert.equal(categories,null)
  assert.equal(residents.length,6)
  for (const list of [current.important,current.reflected,current.pending,current.memories,current.retests,
    current.channels,week.teams,week.days,week.accepted,roles[0].current.participated]) assert.deepEqual(list,[])
  assert.deepEqual(catalogKinds([]),[])
})

test('返工保留逐稿证据，首次提交、采纳和各岗位只按不同委托计数',()=>{
  const {task,version,report} = sample()
  const j = task(previous(9))
  version(j,previous(9),{actors:[actor,helper],status:'changes',title:'第一稿'})
  version(j,previous(4),{actors:[actor,helper],status:'changes',title:'第二稿'})
  version(j,previous(3),{actors:[actor],status:'changes',title:'第三稿'})
  version(j,previous(2),{actors:[actor],title:'采纳稿'})
  const {current,previous:old,roles} = report()
  assert.equal(current.created.length,0)
  assert.equal(old.created.length,1)
  assert.equal(current.accepted.length,1)
  assert.equal(current.accepted[0].n,4)
  assert.equal(current.returned.length,1)
  assert.equal(current.returned[0].n,3)
  assert.equal(current.teams.length,0)
  assert.equal(roles[0].current.participated.length,1)
  assert.equal(roles[1].current.returned[0].title,'第二稿')
  assert.equal(roles[1].current.accepted.length,0)
  assert.equal(roles[1].previous.returned[0].title,'第一稿')
  assert.equal(report(30).current.created.length,1)
})

test('撤回采纳与退回修改分开，再次采纳不沿用旧稿复盘或复验',()=>{
  const {task,version,report,reflect,retest,record} = sample()
  const j = task(previous(6), {important:true})
  const v = version(j,previous(6),{prior:'首稿初判'})
  reflect(j,previous(5))
  retest(j,previous(5)+10)
  assert.equal(report().current.reflected.length,1)
  v.pastDecision = ''
  j.status=v.status='changes'
  record(j.id,'changes',previous(4))
  const a = report().current
  assert.equal(a.accepted.length,0)
  assert.equal(a.returned.length,0)
  assert.equal(a.reopened.length,1)
  version(j,previous(2),{prior:'新稿初判'})
  const b = report().current
  assert.equal(b.accepted.length,1)
  assert.equal(b.unreviewed.length,1)
  assert.equal(b.reflections.length,0)
  assert.equal(b.pending[0].prior,'新稿初判')
  assert.equal(b.retests[0].n,1)
  reflect(j,previous(1))
  assert.equal(report().current.reflected.length,1)
})

test('只有明确重要的已采纳任务进入复盘分母，更新复盘不会改变采纳发生日',()=>{
  const {task,version,report,reflect,record} = sample()
  const old = task(previous(12),{important:true})
  version(old,previous(12))
  old.updated=previous(0)
  reflect(old,previous(0))
  const latest = task(previous(4),{important:true})
  version(latest,previous(4))
  const other = task(previous(3))
  version(other,previous(3))
  reflect(other,previous(1))
  record(other.id,'importance',previous(0))
  const s = report().current
  assert.equal(s.accepted.length,2)
  assert.equal(s.important.length,1)
  assert.equal(s.unreviewed[0].id,latest.id)
  assert.equal(s.reflected.length,0)
  assert.equal(s.reflections.length,2)
  assert.equal(report(30).current.reflected.length,1)
})

test('复验只按有效记录的时间和非空结论计，不按先答、复盘或事件条数猜测',()=>{
  const {task,version,retest,report,reflect} = sample()
  const j = task(previous(4))
  version(j,previous(4),{prior:'先做访谈'})
  reflect(j,previous(2))
  retest(j,previous(1),{outcome:' \n'})
  retest(j,Number.NaN)
  retest(j,today+1000)
  retest(j,previous(5))
  assert.equal(report().current.retests.length,0)
  assert.equal(report().current.pending.length,1)
  const r = retest(j,previous(0))
  j.retests.push({...r})
  const s = report().current
  assert.equal(s.retests.length,1)
  assert.equal(s.retests[0].result.before,'先答')
  assert.equal(s.retests[0].result.after,'对照后')
  assert.equal(s.pending.length,0)
  assert.equal(report(1).current.retests.length,1)
  assert.equal(report(1).current.accepted.length,0)
})

test('试岗、测试、演示、已删除记录、系统活动和纯偏好调整不计入本人工作',()=>{
  const {state,task,version,report,record,reflect,retest} = sample()
  for (const flags of [{trial:true},{demo:true},{test:true},{simulated:true}]) {
    const j = task(previous(2),flags)
    version(j,previous(2),{actors:[actor,helper]})
    reflect(j,previous(1)); retest(j,previous(0))
    state.memories.push({id:j.id+'m',job:j.id,text:'试岗关联记忆',created:previous(1)})
    record(j.id+'m','memory',previous(1))
  }
  record('deleted','submitted',previous(1))
  record('deleted','accepted',previous(1))
  record('preferences','settings',previous(1))
  record('system','started',previous(1),'system')
  const result = report()
  for (const key of ['accepted','created','delivered','teams','days','reflections','memories','retests']) {
    assert.equal(result.current[key].length,0,key)
  }
  assert.equal(result.roles[0].current.participated.length,0)
})

test('使用日按本机日期去重，记忆需有效且有本人操作，聊天不用于推断能力',()=>{
  const {state,task,version,report,record} = sample()
  const j = task(previous(3),{type:'chat',provider:'codex'})
  version(j,previous(3),{status:'ready'})
  for (const [id,extra] of [['valid',{}],['expired',{until:dayKey(previous(1))}],['withdrawn',{withdrawn:true}]]) {
    const at=previous(id==='valid'?1:2)
    state.memories.push({id,text:'一项记忆',created:at,until:dayKey(today),...extra})
    record(id,'memory',at)
    record(id,'memory',at+1)
  }
  state.memories.push({id:'without-event',created:previous(0),text:'没有操作凭据'})
  const {current,roles} = report()
  assert.deepEqual(current.days.map(d=>d.day),[dayKey(previous(1)),dayKey(previous(3))])
  assert.equal(current.memories.length,1)
  assert.equal(current.created.length,0)
  assert.equal(roles[0].current.participated.length,0)
  assert.equal(current.channels.length,0)
})

test('多人需同一采纳稿留下不同成员实际非空步骤，共用文字通道只算一次',()=>{
  const {state,task,version,report} = sample()
  const at=previous(2)
  for (const members of [[actor,actor],[actor,helper],[actor,helper],[actor,'outside']]) {
    const j=task(at,{provider:'codex'})
    version(j,at,{actors:members})
    state.usage.push({id:j.id,provider:'codex',job:j.id,at,usage:null})
  }
  const empty = task(at)
  version(empty,at,{actors:[actor,helper]}).steps[1].output=' '
  for (const provider of ['codex','codex','claude','local']) {
    const j=task(at,{type:'chat',provider})
    version(j,at,{status:'ready'})
    state.usage.push({id:j.id,provider,job:j.id,at,usage:null})
  }
  const pending=task(at,{type:'chat',provider:'claude'})
  version(pending,at,{status:'ready'})
  state.usage.push({id:pending.id,provider:'claude',job:pending.id,at})
  const {current} = report()
  assert.equal(current.teams.length,2)
  assert.equal(current.teamChannels.length,1)
  assert.equal(current.channels.length,2)
  assert.equal(current.channels.find(r=>r.provider==='codex').items.length,2)
  assert.equal(current.channels.find(r=>r.provider==='claude').items.length,1)
  assert.equal(current.accepted.length,5)
  assert.equal(current.days.length,1)
})

test('30 / 90 天累计不会被误判为本周达标，阻塞只取发生时间，当前状态不能补无证据采纳',()=>{
  const {state,task,version,report} = sample()
  for (let i=0;i<10;i++) version(task(previous(10)),previous(10))
  const resolved=task(previous(2))
  version(resolved,previous(2),{status:'blocked',actors:[],outcome:''})
  version(resolved,previous(1))
  version(task(previous(14)),previous(14),{status:'blocked',actors:[],outcome:''})
  const missing=task(previous(1))
  version(missing,previous(1))
  state.events=state.events.filter(e=>!(e.kind==='accepted' && e.ref===missing.id))
  const before=structuredClone(state)
  const r=report(30)
  assert.equal(r.current.accepted.length,11)
  assert.equal(r.week.accepted.length,1)
  assert.equal(r.current.blocked.length,2)
  assert.equal(r.week.blocked.length,1)
  assert.equal(r.week.gaps.length,1)
  assert.equal(r.weeks[1].accepted.length,WEEKLY.accepted)
  assert.equal(r.weeks.length,4)
  assert.equal(report(90).weeks.length,12)
  assert.deepEqual(WEEKLY,{accepted:10,teams:3,days:5,retests:1})
  assert.deepEqual(state,before)
})

test('馆藏按当前可定位来源的独立类别计，不把目录里的重复条目或无效链接算进来',()=>{
  const item = {id:'book1',kind:'书章',title:'章节一',source:'一本书',url:'https://qiuyiwu.com/book/#1'}
  const kinds=catalogKinds([item,item,{...item,id:'book2'},{...item,id:'method',kind:'方法',catalog:true},
    {...item,id:'outside',kind:'其他',url:'https://example.org/'},{...item,id:'file',kind:'文件',url:'file:///tmp'},
    {...item,id:'missing',kind:'无出处',source:''}])
  assert.deepEqual(kinds.map(k=>[k.kind,k.count]),[['书章',2],['方法',1]])
  assert.equal(kinds[1].example.catalog,true)
})

test('同一毫秒跨两稿时按事件写入顺序还原经办人与具体稿件',()=>{
  const {state,task,version,report} = sample()
  const at=previous(1)
  const j=task(at)
  version(j,at,{status:'changes',actors:[actor,helper],title:'旧稿'})
  version(j,at,{actors:[actor],title:'新稿'})
  for (const event of state.events) event.at=at
  for (const v of j.versions) for (const step of v.steps) step.at=at
  const {current,roles}=report()
  assert.equal(current.returned[0].n,1)
  assert.equal(current.accepted[0].n,2)
  assert.equal(current.created[0].title,'旧稿')
  assert.equal(current.teams.length,0)
  assert.equal(roles[1].current.returned.length,1)
  assert.equal(roles[1].current.accepted.length,0)
  assert.equal(current.days.length,1)
})
