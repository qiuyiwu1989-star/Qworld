import test from 'node:test'
import assert from 'node:assert/strict'
import {setImmediate as nextTurn} from 'node:timers/promises'
import {recheck} from '../src/eval/replay.mjs'
import {cases} from '../src/eval/cases.mjs'
import report from '../src/eval/report.json' with {type:'json'}
import {definition} from '../src/shared/catalog.js'
import {openStore} from '../src/runtime/store.js'
import {createEngine} from '../src/runtime/engine.js'
import {createLibrary} from '../src/library/index.js'
import {evaluations} from '../src/interface/practice.js'

const {suiteHash,currentHash,shelfHash}=report.provenance
const header={suiteHash,currentHash,shelfHash}
const card=id=>cases.find(t=>t.id===id)
const select=(...ids)=>ids.map((id,i)=>({id,definition:definition(card(id)),updated:1000+i}))
const body=picks=>({...header,picks:structuredClone(picks)})
const check=(picks,stored=picks)=>recheck(body(picks),()=>stored)
const denied=async (data,stored,code=400)=>assert.rejects(recheck(data,()=>stored),e=>
  e.status===code && !/private-marker|file:\/\/|\/Users\/|https?:/i.test(e.message))

test('手动复测全部 24 道合成题。包含仅本版可测的一题，原选题和工作数字不变',async t=>{
  const store=openStore(':memory:')
  const app=createEngine({store,library:createLibrary([]),providers:[],benchmarks:report.cases,
    model:async()=>assert.fail('不应调用实际应用')})
  t.after(()=>{app.shutdown();store.close()})
  app.action('memory',{text:'private-marker',source:'演练',scope:'personal'})
  for(const row of report.cases)
    app.action('benchmark',{action:'keep',id:row.id,definition:definition(row),updated:null})
  const snapshot=structuredClone(store.state)
  const before=Date.now()
  const result=await recheck(body(snapshot.pickedCases),()=>store.state.pickedCases)
  assert.equal(result.kind,'fixed-recheck')
  assert.ok(result.startedAt>=before && result.finishedAt>=result.startedAt && result.finishedAt<=Date.now())
  assert.deepEqual(result.summary,{total:24,passed:24,failed:0})
  assert.deepEqual(result.provenance,header)
  assert.equal(result.current,report.current)
  assert.equal(result.cases.find(row=>row.id==='R05').status,'pass')
  for(const row of result.cases){
    const built=report.cases.find(t=>t.id===row.id)
    assert.equal(definition(row),definition(built))
    assert.deepEqual({status:row.status,evidence:row.evidence},built.current)
    assert.deepEqual(Object.keys(row).sort(),['id','group','question','input','expected','method','status','evidence'].sort())
  }
  const output=JSON.stringify(result)
  assert.match(result.limits,/合成题/)
  assert.doesNotMatch(output,/private-marker|\/Users\/|\/home\/|\/private\/|https?:\/\/|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}|"(?:history|memories|output|state|updated|jobs|prompt|secret|usage)"\s*:/i)
  assert.deepEqual(store.state,snapshot)
  assert.equal(store.calls,0)
})

test('只跑点击时有效的题，观察来自本次执行。未通过和执行中断分开处理',async t=>{
  const touched=[]
  const selected=card('A04')
  const baseline=report.cases.find(t=>t.id===selected.id).current
  for(const item of cases){
    const fn=item.run
    t.mock.method(item,'run',async api=>{
      touched.push(item.id)
      assert.throws(()=>api.openStore('file:///private-marker'))
      const original=await fn(api)
      return {...original,status:'fail',evidence:'这一次没有通过'}
    })
  }
  const picks=select('A04')
  const invalid={...select('W01')[0],definition:'老版本标准'}
  const result=await check(picks,[invalid,...picks])
  assert.deepEqual(touched,['A04'])
  assert.deepEqual(result.summary,{total:1,passed:0,failed:1})
  assert.equal(result.cases[0].evidence,'这一次没有通过')
  assert.equal(baseline.status,'pass')
  assert.notEqual(baseline.evidence,result.cases[0].evidence)
})
test('严格限定题号、选题版本和参数。拒绝路径、代码、未知输入、空集合与重复题',async t=>{
  const spy=t.mock.method(card('T01'),'run')
  const stored=select('T01')
  const pick=stored[0],payload=body(stored)
  for(const data of [undefined,null,{},[],body([]),body('T01'),body([null]),body([pick,pick]),
    body(Array(25).fill(pick)),body([{id:'T01',definition:pick.definition}]),
    {...payload,path:'file:///private-marker'},{...payload,code:'private-marker'},
    body([{...pick,run:'private-marker'}]),body([{...pick,id:'constructor'}]),
    body([{...pick,id:'https://example.invalid/private-marker'}]),body([{...pick,id:'R99'}]),
    body([{...pick,definition:{}}]),body([{...pick,updated:'1000'}]),body([{...pick,updated:-1}])])
    await denied(data,stored)
  assert.equal(spy.mock.callCount(),0)
})
test('拒绝过期构建、未选择、取消后重选、前后题意不一致和偷偷减少的范围',async t=>{
  const spy=t.mock.method(card('T01'),'run')
  const stored=select('T01'),payload=body(stored),pick=stored[0]
  for(const key of Object.keys(header))await denied({...payload,[key]:'0'.repeat(64)},stored,409)
  const changed={...pick,definition:'旧题意和旧标准'}
  await denied(body([changed]),stored,409)
  await denied(body([changed]),[changed],409)
  await denied(payload,[changed],409)
  for(const saved of [[],null,[pick,pick],select('T01','W02'),[{...pick,updated:pick.updated+1}]])
    await denied(payload,saved,409)
  assert.equal(spy.mock.callCount(),0)
  const both=select('T01','W02')
  const result=await check([...both].reverse(),both)
  assert.deepEqual(result.cases.map(t=>t.id),['W02','T01'])
})
test('另一窗口在复测开始前取消，或运行时更改选择，均丢弃失效的结果',async t=>{
  let picks=select('R01')
  const spy=t.mock.method(card('R01'),'run')
  const pending=recheck(body(picks),()=>picks)
  picks=[]
  await assert.rejects(pending,{status:409})
  assert.equal(spy.mock.callCount(),0)

  picks=select('A04','T09')
  const original=card('A04').run
  const first=t.mock.method(card('A04'),'run',async api=>{
    const result=await original(api)
    picks=picks.slice(0,1)
    return result
  })
  const second=t.mock.method(card('T09'),'run')
  await assert.rejects(recheck(body(picks),()=>picks),{status:409})
  assert.equal(first.mock.callCount(),1)
  assert.equal(second.mock.callCount(),0)

  picks=select('W02')
  const last=card('W02').run
  t.mock.method(card('W02'),'run',async api=>{
    const result=await last(api)
    picks=[{...picks[0],updated:picks[0].updated+1}]
    return result
  })
  await assert.rejects(recheck(body(picks),()=>picks),{status:409})
})
test('重复点击不会并行排队，异常不返回半份成绩或原始报错，下次须由本人重试',async t=>{
  const bad=select('R01','A05')
  const failed=t.mock.method(card('A05'),'run',async()=>{throw Error('private-marker')})
  const first=check(bad)
  await assert.rejects(check(bad),{status:409})
  await assert.rejects(first,e=>e.status===500&&e.message.includes('A05')&&!e.message.includes('private-marker'))
  await nextTurn()
  assert.equal(failed.mock.callCount(),1)
  failed.mock.restore()
  assert.equal((await check(bad)).summary.passed,2)
})

// The view is exercised in memory. There is no server, web session, or actual download.
function view(t,pickedCases,request){
  class Node {
    constructor(tag){this.tag=tag;this.children=[];this.attrs={}}
    set textContent(s){this.text=s}
    get textContent(){return (this.text||'')+this.children.map(child=>child.textContent||'').join('')}
    append(...nodes){this.children.push(...nodes)}
    prepend(n){this.children.unshift(n)}
    getAttribute(k){return this.attrs[k]}
    setAttribute(k,v){this.attrs[k]=v}
    removeAttribute(k){delete this.attrs[k]}
  }
  const previous=globalThis.document
  globalThis.document={createElement:tag=>new Node(tag),createElementNS:(_,tag)=>new Node(tag)}
  t.after(()=>{if(previous===undefined)delete globalThis.document;else globalThis.document=previous})
  const a={},state={pickedCases},root=new Node('main'),calls=[]
  const c={
    state:()=>state,visible:()=>true,repaint:()=>evaluations(c,a),
    render:(_title,...nodes)=>{root.children=nodes.filter(Boolean)},
    request:async(route,data)=>{
      calls.push({route,data})
      assert.equal(route,'recheck')
      return request?request(data):recheck(data,()=>state.pickedCases)
    }
  }
  c.repaint()
  function find(label) {
    const queue=[root]
    while(queue.length) {
      const item=queue.shift()
      if(item.tag==='button' && item.textContent===label)return item
      queue.push(...item.children)
    }
  }
  return {find,calls,state,c,root,click:label=>find(label).onclick({})}
}

test('空选题和改版题不自动执行，筛选不缩小固定范围，记分只来自点击时的结果',async t=>{
  const ui=view(t,[])
  const action='复测我的固定题'
  assert.equal(ui.find(action).disabled,true)
  assert.equal(ui.calls.length,0)
  ui.state.pickedCases=[{...select('T09')[0],definition:'过期'}]
  ui.c.repaint()
  assert.equal(ui.find(action).disabled,true)
  assert.match(ui.root.textContent,/1 题已改版/)
  ui.state.pickedCases=select('R01','A05')
  ui.c.repaint()
  await ui.click('只看固定题')
  await ui.click('检索')
  assert.equal(ui.calls.length,0)
  assert.doesNotMatch(ui.root.textContent,/本次复测/)
  const pending=ui.click(action)
  assert.equal(ui.find('正在复测…').disabled,true)
  await pending
  assert.equal(ui.calls.length,1)
  assert.deepEqual(ui.calls[0].data,body(ui.state.pickedCases))
  assert.match(ui.root.textContent,/本次复测/)
  assert.match(ui.root.textContent,/通过 2 \/ 2 题/)
  assert.match(ui.root.textContent,/本次证据 · A05/)
  assert.match(ui.root.textContent,/本次证据 · R01/)
  assert.ok(ui.find('导出本次结果'))
  ui.state.pickedCases=select('R01')
  ui.c.repaint()
  assert.match(ui.root.textContent,/固定题已变化/)
  assert.ok(!ui.find('导出本次结果'))
  assert.equal(ui.calls.length,1)
})
test('界面不显示取消选题前的迟到响应，失败后不会静默重试',async t=>{
  let allow
  const hold=new Promise(resolve=>{allow=resolve})
  const ui=view(t,select('T08'),async data=>{
    if(ui.calls.length>1)throw Error('页面中的验收报告已过期，请刷新题库后再试。')
    const out=await recheck(data,()=>data.picks)
    await hold
    return out
  })
  const pending=ui.click('复测我的固定题')
  ui.state.pickedCases=[]
  allow()
  await pending
  assert.match(ui.root.textContent,/固定题已变化/)
  assert.doesNotMatch(ui.root.textContent,/本次复测/)
  ui.state.pickedCases=select('R03')
  ui.c.repaint()
  await ui.click('复测我的固定题')
  assert.match(ui.root.textContent,/报告已过期/)
  assert.ok(!ui.find('导出本次结果'))
  await nextTurn()
  assert.equal(ui.calls.length,2)
})
