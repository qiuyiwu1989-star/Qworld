// Build only in an isolated directory. Never publish or change live plan files.
import test from 'node:test'
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {copyFileSync,cpSync,mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'

const root=fileURLToPath(new URL('../',import.meta.url))
test('建设手帐 · Qworld 计划与原路线可重复生成，错误任务不能覆盖有效计划',t=>{
 const dir=mkdtempSync(join(tmpdir(),'qworld-plan-'))
 t.after(()=>rmSync(dir,{recursive:true,force:true}))
 const file=path=>join(dir,path)
 for(const d of ['scripts','src/interface/assets'])mkdirSync(file(d),{recursive:true})
 cpSync(join(root,'src/plan'),file('src/plan'),{recursive:true})
 for(const f of ['scripts/roadmap.mjs','src/interface/assets/fallback.webp'])copyFileSync(join(root,f),file(f))
 const run=()=>spawnSync(process.execPath,['scripts/roadmap.mjs'],{cwd:dir,encoding:'utf8',timeout:15000})
 const source='src/plan/qworld.json',read=f=>JSON.parse(readFileSync(file(f),'utf8'))
 const save=data=>writeFileSync(file(source),JSON.stringify(data))
 const baseline=run()
 assert.equal(baseline.status,0,baseline.stderr)
 const generated=['建设计划.md','建设计划.html','dist/plan-data.json','dist/plan.html']
 const good=generated.map(f=>readFileSync(file(f)))
 const assertIntact=()=>generated.forEach((f,i)=>assert.ok(good[i].equals(readFileSync(file(f))),f+' 发生了意外变化'))
 const pristine=read(source),data=read('dist/plan-data.json')
 assert.deepEqual(data.items.map(t=>t.id),Array.from({length:64},(_,i)=>String(i+1).padStart(2,'0')))
 assert.deepEqual(data.qworld.items,pristine.items)
 assert.equal(data.counts.reduce((sum,[,n])=>sum+n,0),64)
 assert.equal(data.qworld.counts.reduce((sum,[,n])=>sum+n,0),7)
 assert.deepEqual(data.fieldwork.map(x=>x[0]),Array.from({length:8},(_,i)=>'P'+i))
 for(const entry of data.fieldwork)assert.ok(readFileSync(file('建设计划.md'),'utf8').includes(entry[1]))
 for(const [prop,value,pattern] of [
  ['id','65',/Q01 至 Q07/],
  ['id','Q02',/Q01 至 Q07/],
  ['goal',' ',/Q01 缺少 goal/],
  ['entry','',/Q01 缺少 entry/],
  ['proof','',/Q01 缺少 proof/],
  ['state','自动完成',/未知状态/],
  ['phase',-1,/Q01 阶段无效/],
  ['requires','Q99',/缺少条目 Q01 → Q99/],
  ['requires','Q02',/环路.*Q01 → Q02 → Q01/]
 ]){
  const invalid=structuredClone(pristine)
  invalid.items[0][prop]=value
  save(invalid)
  const result=run()
  assert.notEqual(result.status,0,prop+' 应被拒绝')
  assert.match(result.stderr,pattern)
  assertIntact()
 }
 save(pristine)
 assert.equal(run().status,0)
 assertIntact()
})
