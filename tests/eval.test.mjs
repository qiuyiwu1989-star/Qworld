import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {evaluate,serialize,summarize} from '../src/eval/run.mjs'

const saved=JSON.parse(readFileSync(new URL('../src/eval/report.json',import.meta.url),'utf8'))
const run=evaluate()
test('固定合成题逐题执行，两版有独立来源，当前引擎通过全部断言',async()=>{
  const report=await run
  const rows=report.cases
  assert.equal(report.baseline,'b8f7d22')
  assert.equal(report.provenance.commit,'b8f7d226275cac5b26ae2c75176cde0139523aa5')
  assert.notEqual(report.provenance.baselineHash,report.provenance.currentHash)
  assert.equal(rows.length,new Set(rows.map(c=>c.id)).size)
  assert.equal(rows.length,24)
  assert.deepEqual(report.groups.map(g=>g.id),['search','attribution','revision','tools'])
  for(const row of rows){
    assert(row.question&&row.input&&row.expected&&row.method)
    assert(row.baseline.evidence&&row.current.evidence)
    assert.equal(row.current.status,'pass',row.id+' '+row.current.evidence)
    assert.equal(row.replay,'node src/eval/run.mjs --case '+row.id)
  }
  assert.deepEqual(rows.filter(c=>c.baseline.status==='fail').map(c=>c.id),['A04','A05','T07','T08','T09'])
  assert.deepEqual(rows.filter(c=>c.baseline.status==='unavailable').map(c=>c.id),['R05'])
  assert.equal(report.summary.baselinePassed,18)
  assert.equal(report.summary.currentPassed,23)
  assert.equal(report.summary.improved,5)
  assert.equal(report.summary.regressed,0)
})
test('没有原生书架的基线不计零分，分组与总分只统计可比题',async()=>{
  const {summary,cases,groups}=await run
  assert.equal(summary.total,summary.comparable+summary.notComparable)
  assert.equal(summary.currentOnlyPassed,1)
  assert.deepEqual(summarize(cases),summary)
  for(const [name,total] of Object.entries(summary)){
    assert.equal(groups.reduce((n,g)=>n+g[name],0),total)
  }
  const currentOnly=summarize(cases.filter(x=>x.id==='R05'))
  assert.equal(currentOnly.comparable,0)
  assert.equal(currentOnly.currentPassed,0)
  assert.equal(currentOnly.currentOnlyPassed,1)
  assert.equal(currentOnly.improved,0)
})
test('单题可还原，未知题号不会被当作全量执行',async()=>{
  const full=await run
  for(const id of ['A05','W02','T09']){
    const single=await evaluate(id)
    assert.deepEqual(single.cases,full.cases.filter(c=>c.id===id))
    assert.equal(single.summary.total,1)
  }
  await assert.rejects(evaluate('missing'),/题号不存在/)
})
test('前端报告可独立读取，不含路径、凭据、随机工单编号和正文快照',async()=>{
  const report=await run
  assert.deepEqual(saved.cases,report.cases,'练习结果变化，请复核并重生成前端报告')
  assert.deepEqual(saved.summary,report.summary)
  assert.deepEqual(saved.groups,report.groups)
  assert.match(saved.approval,/待本人确认/)
  const json=serialize(saved)
  assert.doesNotMatch(json,/\/Users\/|\/home\/|\/private\/|local\/|https?:\/\/|@|BEGIN .*KEY|token=|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i)
  assert(!/"(?:prompts|memories|output|history|session|secret)"\s*:/.test(json))
  assert(Buffer.byteLength(json)<65536)
})
