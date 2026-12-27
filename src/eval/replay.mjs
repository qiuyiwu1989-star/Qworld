// Local, user-initiated checks against the current engine. Do not load the
// two-build runner, Git snapshots, production shelf, or a running job store.
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {setImmediate as nextTurn} from 'node:timers/promises'
import {createEngine} from '../runtime/engine.js'
import {openStore,InputError,must} from '../runtime/store.js'
import * as work from '../runtime/work.js'
import {createLibrary} from '../library/index.js'
import {definition,skill} from '../shared/catalog.js'
import {cases} from './cases.mjs'
import report from './report.json' with {type:'json'}

const byId=new Map(cases.map(c=>[c.id,c]))
const displayed=new Map(report.cases.map(c=>[c.id,definition(c)]))
const versionFields=['suiteHash','currentHash','shelfHash']
const build=Object.fromEntries(versionFields.map(k=>[k,report.provenance[k]]))
const changed='固定题已被更改或移除。请重新核对选题后再复测。'
const outdated='题库或执行程序已更新。请重新构建报告、重启服务并刷新页面。'
const shape=(value,keys)=>value && typeof value==='object' && !Array.isArray(value) &&
  Object.keys(value).length===keys.length && keys.every(k=>Object.hasOwn(value,k))

// Match the source manifest used in snapshots.mjs. File names are constants,
// never taken from the request, the saved selection, or even report metadata.
const sources=['src/runtime/work.js','src/runtime/engine.js','src/runtime/store.js',
  'src/shared/catalog.js','src/runtime/roster.js','src/runtime/island-turn.js']
const digest=value=>createHash('sha256').update(value).digest('hex')
const fingerprint=files=>digest(JSON.stringify(files.map(path=>[path,readFileSync(new URL('../../'+path,import.meta.url),'utf8')])))
function checkBuild(body) {
  must(versionFields.every(k=>body[k]===build[k]),'页面中的验收报告已过期，请刷新题库后再试。',409)
  let current=false
  try {
    current=digest(readFileSync(new URL('./cases.mjs',import.meta.url)))===build.suiteHash &&
      fingerprint(sources)===build.currentHash &&
      fingerprint(['src/library/index.js'])===build.shelfHash
  } catch { /* a missing source cannot certify a matching build */ }
  must(current,outdated,409)
}
function reviewed(picks) {
  must(Array.isArray(picks) && picks.length>0 && picks.length<=cases.length,'请先选择至少一道当前版本的固定题。')
  const chosen=new Map()
  for (const pick of picks) {
    must(shape(pick,['id','updated','definition']) && typeof pick.id==='string' &&
      byId.has(pick.id) && !chosen.has(pick.id) && Number.isSafeInteger(pick.updated) &&
      pick.updated>0 && typeof pick.definition==='string','固定题编号或选题版本无效，请重新选择。')
    const test=byId.get(pick.id)
    must(definition(test)===displayed.get(pick.id),outdated,409)
    must(definition(test)===pick.definition,'题意或验收标准已变化，请重新确认这道题。',409)
    chosen.set(pick.id,pick.updated)
  }
  return chosen
}
function confirmSelection(chosen,readPicks) {
  // Only the selection is read. No task, memory, account or user input is
  // supplied to an exercise. Retired or revised definitions require reapproval.
  const stored=readPicks()
  must(Array.isArray(stored),changed,409)
  const seen=new Set()
  for (const pick of stored) {
    const test=byId.get(pick?.id)
    if (!test || pick.definition!==definition(test)) continue
    must(!seen.has(test.id) && chosen.has(test.id) && chosen.get(test.id)===pick.updated,changed,409)
    seen.add(test.id)
  }
  must(seen.size===chosen.size,changed,409)
}
const synthetic={
  work,skill,createLibrary,nativeShelf:true,
  openStore(path) {
    if (path!==':memory:') throw Error()
    return openStore(':memory:')
  },
  createEngine({store,library}) {
    return createEngine({store,library,providers:[],model:async()=>{throw Error()}})
  }
}
const limits='仅测本次选择的合成题和当前本机程序。未读取实际委托或个人记忆，未使用外部模型。结果不能推算真实工作表现。'
let running=false

/**
 * POST /api/recheck uses recheck(body, () => store.state.pickedCases || []).
 * This function returns only a transient report. It never mutates the selection.
 */
export async function recheck(body,readPicks) {
  must(shape(body,[...versionFields,'picks']),'请使用当前题库中的固定题复测。')
  const chosen=reviewed(body.picks)
  checkBuild(body)
  confirmSelection(chosen,readPicks)
  must(!running,'本机正在复测，请等这一轮结束后再试。',409)
  running=true
  try {
    const startedAt=Date.now()
    const rows=[]
    for (const test of cases) {
      if (!chosen.has(test.id)) continue
      await nextTurn()
      confirmSelection(chosen,readPicks)
      const {id,group,question,input,expected,method}=test
      let result
      try {
        result=await test.run(synthetic)
        if (!['pass','fail'].includes(result?.status) || typeof result.evidence!=='string' ||
          !result.evidence.trim() || result.evidence.length>1000) throw Error()
      } catch {
        throw new InputError('题目 '+id+' 执行中断，未生成本次成绩。请核对后手动重试。',500)
      }
      rows.push({id,group,question,input,expected,method,status:result.status,evidence:result.evidence})
    }
    await nextTurn()
    checkBuild(body)
    confirmSelection(chosen,readPicks)
    const passed=rows.filter(r=>r.status==='pass').length
    return {schemaVersion:1,kind:'fixed-recheck',startedAt,finishedAt:Date.now(),
      current:report.current,provenance:{...build},
      summary:{total:rows.length,passed,failed:rows.length-passed},cases:rows,limits}
  } finally {
    running=false
  }
}
