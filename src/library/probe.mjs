// One short-lived stdio client, started explicitly by a same-origin user action.
// No caller-selected program, arguments, environment, path, URI, or search terms.
import childProcess from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {join} from 'node:path'

const root=fileURLToPath(new URL('../../',import.meta.url))
const server='yiverse-library',tool='search_library',query='自主提问'
const files=['src/library/mcp.mjs','src/library/mcp-protocol.mjs','src/library/index.js',
  'package.json','local/library.json']
const limit=32*1024, timeout=5000
const prefix='io.modelcontextprotocol/'
const _meta={[prefix+'protocolVersion']:'2026-07-28',[prefix+'clientCapabilities']:{}}
const frame=(id,method,params={})=>JSON.stringify({jsonrpc:'2.0',id,method,params:{_meta,...params}})+'\n'
const listing=frame(1,'tools/list')
const search=frame(2,'tools/call',{name:tool,arguments:{query,kind:'书章',limit:1,expand:true}})
const problem=(status,message)=>Object.assign(new Error(message),{status})
const unavailable=()=>problem(503,'只读书架启动失败。请检查本机 Node 和公开索引。')
const malformed=()=>problem(502,'书架没有返回可核对的只读检索结果。请检查服务和公开索引。')
const safe=(s,n)=>typeof s==='string' && !!s.trim() && s.length<=n && s.isWellFormed() &&
  !/[\p{Cc}\p{Cf}\u2028\u2029]|[:][/][/]|[<>@\\]|\/(?:Users|private|tmp|home|etc)\/|\b1[3-9]\d{9}\b|\b(?:api[_-]?key|token|password|secret)\s*[:=]|bearer\s+[\w.-]+/iu.test(s)
const publicChapter=/^https:\/\/qiuyiwu\.com\/(?:ai-education\/ch\d+\/|ai-revolution\/c\/\d+\.html|ai-transformation\/read-[a-f0-9]+\.html)$/
function validateList(result){
  const entry=result.tools?.[0]
  const a=entry?.annotations,schema=entry?.inputSchema
  if (!Array.isArray(result.tools) || result.tools.length!==1 || result.nextCursor!==undefined ||
    entry?.name!==tool || a?.readOnlyHint!==true || a?.destructiveHint!==false ||
    a?.openWorldHint!==false || schema?.additionalProperties!==false ||
    !Array.isArray(schema.properties?.kind?.enum) || !schema.properties.kind.enum.includes('书章'))
    throw malformed()
}
function validatedHit(result){
  const data=result.structuredContent
  if (result.isError!==false || !data || result.content?.length!==1 ||
    result.content[0]?.type!=='text' || result.content[0].text!==JSON.stringify(data) ||
    !['exact','related'].includes(data.mode) || !Array.isArray(data.items) || data.items.length!==1)
    throw malformed()
  const {id,kind,title,source,url,field,excerpt,matched='',catalog,summary}=data.items[0]
  if (!safe(id,100) || !/^chapter-[a-z0-9-]+$/.test(id) || kind!=='书章' || catalog!==false ||
    !safe(title,140) || !safe(source,160) || !safe(excerpt,156) ||
    typeof url!=='string' || url.length>1000 || !publicChapter.test(url) ||
    !['text','summary'].includes(field) || (field==='summary' && !summary?.includes(excerpt))) throw malformed()
  if (data.mode==='related'
    ? !safe(matched,query.length-1) || matched.length<2 || !query.includes(matched)
    : matched!=='') throw malformed()
  // Return a positive demonstration only when the reader can see the matching
  // phrase in the displayed fields. Tags alone do not establish this.
  const term=matched || query
  const visible=s=>s.normalize('NFKC').replace(/[^\p{L}\p{N}]+/gu,'')
  if (![title,source,excerpt].some(s=>visible(s).includes(term))) throw malformed()
  return {mode:data.mode,item:{id,kind,title,source,url,field,matched,excerpt}}
}

function exchange({command,args}){
  return new Promise((resolve,reject)=>{
    let child
    try {
      // Node otherwise propagates parent coverage settings even with an empty env.
      child=childProcess.spawn(command,args,{cwd:root,stdio:['pipe','pipe','pipe'],shell:false,
        windowsHide:true,env:{NODE_V8_COVERAGE:''}})
    } catch { reject(unavailable());return }
    const decoder=new TextDecoder('utf-8',{fatal:true})
    let bytes=0,phase=0,buffer='',answer,failed
    function fail(err){
      if (failed) return
      failed=err
      child.stdin?.destroy()
      if (child.pid && child.exitCode===null && child.signalCode===null) child.kill('SIGKILL')
    }
    const timer=setTimeout(()=>fail(problem(504,'只读书架自检超时，已停止本次检查。')),timeout)
    child.on('error',()=>fail(unavailable()))
    // Resource exhaustion may leave spawn without any pipes or a live PID.
    if (!child.stdin || !child.stdout || !child.stderr) {
      clearTimeout(timer)
      fail(unavailable())
      reject(failed)
      return
    }
    child.stdin.on('error',()=>fail(unavailable()))
    child.stderr.on('error',()=>fail(unavailable()))
    child.stdout.on('error',()=>fail(unavailable()))
    // Do not capture, log, or return diagnostics from the executable.
    child.stderr.on('data',()=>fail(unavailable()))
    child.stdout.on('data',chunk=>{
      if (failed) return
      bytes+=chunk.length
      if (bytes>limit) return fail(malformed())
      try {
        buffer+=decoder.decode(chunk,{stream:true})
        const end=buffer.indexOf('\n')
        if (end===-1) return
        // The next request hasn't been sent yet. Each response must be alone.
        if (end!==buffer.length-1) throw malformed()
        const msg=JSON.parse(buffer.slice(0,end))
        buffer=''
        if (phase>=2 || msg.jsonrpc!=='2.0' || msg.id!==phase+1 || msg.error!==undefined ||
          msg.result?.resultType!=='complete' || msg.result._meta?.[prefix+'serverInfo']?.name!==server)
          throw malformed()
        if (phase===0) {
          validateList(msg.result)
          phase=1
          child.stdin.end(search)
        } else {
          answer=validatedHit(msg.result)
          phase=2
        }
      } catch { fail(malformed()) }
    })
    child.once('close',(code,signal)=>{
      clearTimeout(timer)
      if (failed) return reject(failed)
      if (code!==0 || signal) return reject(unavailable())
      try {
        if (phase!==2 || buffer || decoder.decode()) return reject(malformed())
        resolve(answer)
      } catch { reject(malformed()) }
    })
    try { child.stdin.write(listing) } catch { fail(unavailable()) }
  })
}
let running=false
export async function probeShelf(){
  if (arguments.length) throw problem(400,'书架自检只接受固定试题。')
  if (process.env.YIVERSE_LIBRARY_MCP_DISABLED==='1') throw problem(503,'只读书架已停用，未启动自检。')
  if (running) throw problem(409,'书架自检正在进行，请等本次结束后再试。')
  running=true
  try {
    const client={command:process.execPath,args:['--permission',
      ...files.map(file=>'--allow-fs-read='+join(root,file)),join(root,files[0])]}
    const answer=await exchange(client)
    return {tool,query,...answer,config:{mcpServers:{[server]:client}}}
  } finally { running=false }
}
