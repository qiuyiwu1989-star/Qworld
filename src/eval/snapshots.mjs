// Only these sources participate in the experiment. Both builds stay in memory.
import {readFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {posix} from 'node:path'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {build} from 'esbuild'

const root=fileURLToPath(new URL('../../',import.meta.url))
const commit='b8f7d226275cac5b26ae2c75176cde0139523aa5'
const baselineFiles=['src/runtime/work.js','src/runtime/engine.js','src/runtime/store.js',
  'src/shared/catalog.js','src/runtime/roster.js']
const files=[...baselineFiles,'src/runtime/island-turn.js']
const shelf='src/library/index.js'
const git=(...args)=>execFileSync('git',args,{
  cwd:root,encoding:'utf8',stdio:['ignore','pipe','pipe'],
  env:{...process.env,GIT_NO_LAZY_FETCH:'1',GIT_NO_REPLACE_OBJECTS:'1'}
})
const disk=path=>readFileSync(new URL('../../'+path,import.meta.url),'utf8')
const digest=inputs=>createHash('sha256').update(JSON.stringify([...inputs])).digest('hex')
const loadESM=source=>import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'))

async function compile(inputs){
  const result=await build({
    stdin:{contents:[
      "export * as work from './src/runtime/work.js'",
      "export {createEngine} from './src/runtime/engine.js'",
      "export {openStore} from './src/runtime/store.js'",
      "export {skill} from './src/shared/catalog.js'"
    ].join('\n')},
    format:'esm',platform:'node',target:'node24',bundle:true,
    write:false,logLevel:'silent',
    plugins:[{name:'memory-snapshot',setup(api){
      api.onResolve({filter:/.*/},({path,importer})=>{
        if(['node:timers/promises','node:crypto','node:path','node:sqlite'].includes(path))
          return {path,external:true}
        if(path==='node:fs')return {path,namespace:'blocked'}
        const id=posix.join(posix.dirname(importer||'entry.js'),path)
        if(id==='src/bridge/text.js')return {path:id,namespace:'blocked'}
        if(!inputs.has(id))throw Error('题库不允许的模块 '+id)
        return {path:id,namespace:'snapshot'}
      })
      api.onLoad({filter:/.*/,namespace:'snapshot'},({path})=>({contents:inputs.get(path)}))
      api.onLoad({filter:/.*/,namespace:'blocked'},()=>({contents:
        "export class TextServiceError extends Error {}\nexport function complete(){throw Error('禁止访问外部通道')}\n"+
        "export function mkdirSync(){throw Error('禁止写入目录')}\n"+
        "export function chmodSync(){throw Error('禁止修改权限')}"
      }))
    }}]
  })
  return loadESM(result.outputFiles[0].text)
}

export async function snapshots(){
  let old
  try{
    old=new Map(baselineFiles.map(path=>[path,git('show',commit+':'+path)]))
    if(git('ls-tree','--name-only',commit,'--',shelf).trim())
      throw Error('基线的书架状态与实验设计不符')
  }catch{
    throw Error('无法读取完整的 b8f7d22 基线，请在保留该提交的原仓库重跑。没有使用当前代码替代基线。')
  }
  const local=new Map(files.map(path=>[path,disk(path)]))
  const provider=disk(shelf)
  const {createLibrary}=await loadESM(provider)
  const a=await compile(old),b=await compile(local)
  return {
    baseline:{...a,createLibrary,nativeShelf:false},
    current:{...b,createLibrary,nativeShelf:true},
    provenance:{commit,baselineFiles,files,baselineHash:digest(old),currentHash:digest(local),
      sharedShelf:shelf,shelfHash:digest(new Map([[shelf,provider]]))}
  }
}
