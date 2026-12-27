// node src/eval/run.mjs [--case A04 | --check | --write]
import {readFileSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {cases,groups} from './cases.mjs'
import {snapshots} from './snapshots.mjs'

const path=new URL('./report.json',import.meta.url)
const command='node src/eval/run.mjs'
const changes={
  improved:'上版未通过，本版通过。',
  regressed:'上版通过，本版未通过，需要复查。',
  stable:'两版都通过。',
  failed:'两版都未通过，需要复查。',
  unavailable:'上版缺少对应模块，只展示本版实测结果。'
}
function compare(a,b){
  if([a,b].includes('unavailable'))return 'unavailable'
  if(a===b)return a==='pass'?'stable':'failed'
  return b==='pass'?'improved':'regressed'
}
export function summarize(items){
  const compared=items.filter(x=>x.change!=='unavailable')
  const count=key=>compared.filter(x=>x.change===key).length
  return {
    total:items.length,
    comparable:compared.length,
    baselinePassed:compared.filter(x=>x.baseline.status==='pass').length,
    currentPassed:compared.filter(x=>x.current.status==='pass').length,
    improved:count('improved'),regressed:count('regressed'),
    stable:count('stable'),failed:count('failed'),
    notComparable:items.length-compared.length,
    currentOnlyPassed:items.filter(x=>x.change==='unavailable'&&x.current.status==='pass').length
  }
}
export async function evaluate(id){
  const selected=id?cases.filter(x=>x.id===id):cases
  if(!selected.length)throw Error('题号不存在，请按报告中的题号重跑。')
  const {baseline,current,provenance}=await snapshots()
  const rows=[]
  for(const {run,...question} of selected){
    let a,b
    try{
      a=await run(baseline)
      b=await run(current)
    }catch{
      // Unexpected engine failures are not test outcomes. Do not leak arbitrary
      // error strings into the browser bundle or replace the last complete run.
      throw Error('题目 '+question.id+' 执行中断，未生成完整报告。请在本地检查测试与引擎接口。')
    }
    const change=compare(a.status,b.status)
    rows.push({...question,baseline:a,current:b,change,conclusion:changes[change],
      replay:command+' --case '+question.id})
  }
  const suiteHash=createHash('sha256')
    .update(readFileSync(new URL('./cases.mjs',import.meta.url))).digest('hex')
  return {
    schemaVersion:1,
    title:'小岛验收题库',
    baseline:provenance.commit.slice(0,7),
    current:'工作区 '+provenance.currentHash.slice(0,10),
    scope:'固定合成材料，逐题运行本机工具和内存委托。两版共用当前书架，比较检索调用逻辑。只有本版可测的题目单列，不计入两版得分。',
    approval:'本轮拟定的合成题，待本人确认。',
    rerun:command,
    refresh:command+' --write',
    summary:summarize(rows),
    groups:groups.map(g=>({...g,...summarize(rows.filter(x=>x.group===g.id))})),
    cases:rows,
    provenance:{...provenance,suiteHash},
    limits:'未接触个人记录、生产系统或外部模型。通过率仅描述这些固定输入，不能推算真实委托表现或模型能力。'
  }
}

export const serialize=report=>JSON.stringify(report,null,2)+'\n'

async function main(args){
  const [arg,id]=args
  if(args.length>2||arg==='--case'&&!id||id&&arg!=='--case'||arg&&!['--case','--write','--check'].includes(arg))
    throw Error('用法为 '+command+' [--case A04 | --check | --write]')
  const report=await evaluate(id)
  if(arg==='--case')console.log(serialize(report.cases[0]))
  else {
    if(arg==='--check'&&serialize(report)!==readFileSync(path,'utf8'))
      throw Error('报告与当前源码或结果不一致。请复查后运行 '+report.refresh)
    if(arg==='--write')writeFileSync(path,serialize(report))
    console.table(report.cases.map(row=>({
      题号:row.id,问题:row.question,上版:row.baseline.status,本版:row.current.status,变化:row.change
    })))
    const s=report.summary
    console.log('同题对照 '+s.comparable+' 道，'+report.baseline+' 通过 '+s.baselinePassed+
      ' 道，'+report.current+' 通过 '+s.currentPassed+' 道。改进 '+s.improved+
      ' 道，退步 '+s.regressed+' 道，另有 '+s.notComparable+' 道未计入对照。')
    if(arg==='--write')console.log('报告已写入 src/eval/report.json')
  }
  if(report.cases.some(c=>c.current.status!=='pass'))process.exitCode=1
}
if(import.meta.main)main(process.argv.slice(2)).catch(e=>{
  console.error(e.message)
  process.exitCode=1
})
