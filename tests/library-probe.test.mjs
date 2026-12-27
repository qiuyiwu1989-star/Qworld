import {test} from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {EventEmitter} from 'node:events'
import {PassThrough} from 'node:stream'
import childProcess from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {join,resolve} from 'node:path'
import {probeShelf} from '../src/library/probe.mjs'
import {createLibrary} from '../src/library/index.js'
import {createProtocol} from '../src/library/mcp-protocol.mjs'

const root=resolve(fileURLToPath(new URL('../',import.meta.url)))
const path=join(root,'local/library.json')
const enabled=process.env.YIVERSE_LIBRARY_MCP_DISABLED!=='1'
const marker='DO_NOT_ECHO'
const chapter={id:'chapter-education-01',kind:'书章',title:'合成第一章',source:'合成书 · 第一章',
  summary:'不需要带回的摘要 '+marker,tags:[],book:'合成书',number:1,
  url:'https://qiuyiwu.com/ai-education/ch01/',text:'我会自主提问。'+'练习。'.repeat(120)+marker}

function safeError(status){
  return err=>{
    assert.equal(err.status,status)
    assert.match(err.message,/\p{Script=Han}/u)
    assert.doesNotMatch(err.message,/DO_NOT_ECHO|\/Users\/|\/tmp\/|\.mjs|\.json/)
    assert.deepEqual(Object.keys(err),['status'])
    return true
  }
}

// Simulate only the byte transport and process lifecycle. Both lines pass through
// the actual protocol handler and the same search code as the standalone service.
function simulate(t,change=()=>{},row=chapter){
  const runs=[]
  t.mock.method(childProcess,'spawn',()=>{
    const dispatch=createProtocol(createLibrary([row]))
    const child=Object.assign(new EventEmitter(),{
      stdin:new PassThrough(),stdout:new PassThrough(),stderr:new PassThrough(),
      pid:9631,exitCode:null,signalCode:null,frames:[],
      kill(signal){
        this.signalCode=signal
        queueMicrotask(()=>this.emit('close',null,signal))
        return true
      }
    })
    runs.push(child)
    child.stdin.on('data',chunk=>{
      const req=JSON.parse(chunk)
      child.frames.push(req)
      queueMicrotask(()=>{
        if (child.signalCode) return
        const msg=dispatch(req)
        if (change(msg,child)===false) return
        const bytes=Buffer.from(JSON.stringify(msg)+'\n')
        const split=Math.max(1,bytes.findIndex(b=>b>127)+1)
        child.stdout.write(bytes.subarray(0,split))
        child.stdout.write(bytes.subarray(split))
        if (req.id===2 && !child.signalCode) {
          child.exitCode=0
          child.emit('close',0,null)
        }
      })
    })
    return child
  })
  return runs
}

test('公开书架实测，配置与成功退出的权限受限进程逐项一致，拒绝并发且索引未变',
  {skip:!enabled || !existsSync(path),timeout:10000},async t=>{
    const bytes=readFileSync(path)
    const launch=childProcess.spawn
    let child
    const spy=t.mock.method(childProcess,'spawn',(...args)=>child=launch(...args))
    const pending=probeShelf()
    await assert.rejects(probeShelf(),safeError(409))
    const result=await pending
    assert.equal(spy.mock.callCount(),1)
    const [command,args,options]=spy.mock.calls[0].arguments
    assert.equal(child.exitCode,0)
    assert.equal(child.signalCode,null)
    assert.equal(command,process.execPath)
    assert.equal(options.shell,false)
    assert.equal(resolve(options.cwd),root)
    assert.deepEqual(options.stdio,['pipe','pipe','pipe'])
    assert.deepEqual(options.env,{NODE_V8_COVERAGE:''})
    assert.deepEqual(result.config,{mcpServers:{'yiverse-library':{command,args}}})
    const doc=readFileSync(join(root,'docs/只读书架.md'),'utf8')
    const example=JSON.parse(doc.split('```json\n')[1].split('\n```')[0]).mcpServers['yiverse-library']
    assert.equal(example.command,'/usr/local/bin/node')
    assert.deepEqual(args,example.args.map(s=>s.replace('/Users/qiu/Documents/懿世界',root)))
    assert.deepEqual(args,['--permission',...['src/library/mcp.mjs','src/library/mcp-protocol.mjs',
      'src/library/index.js','package.json','local/library.json'].map(x=>'--allow-fs-read='+join(root,x)),
      join(root,'src/library/mcp.mjs')])
    assert.equal(result.tool,'search_library')
    assert.equal(result.query,'自主提问')
    const shelf=createLibrary(JSON.parse(bytes))
    const direct=shelf.search(result.query,{kind:'书章',limit:1})[0]
    const first=direct ? {item:direct,term:''} : shelf.related(result.query,{kind:'书章',limit:1})[0]
    assert.equal(result.mode,direct?'exact':'related')
    assert.deepEqual(result.item,{...shelf.cite(first.item.id,first.term||result.query),matched:first.term})
    const {matched,...citation}=result.item
    assert.ok(shelf.verify(matched?result.item:citation))
    assert.ok(bytes.equals(readFileSync(path)))
  })

test('所有外来参数和停用开关都在启动前拒绝',async t=>{
  const launches=simulate(t)
  for(const value of [undefined,null,{},'自主提问',{command:'x',args:[]},{query:marker}])
    await assert.rejects(probeShelf(value),safeError(400))
  const previous=process.env.YIVERSE_LIBRARY_MCP_DISABLED
  try {
    process.env.YIVERSE_LIBRARY_MCP_DISABLED='1'
    await assert.rejects(probeShelf(),safeError(503))
  } finally {
    if(previous===undefined) delete process.env.YIVERSE_LIBRARY_MCP_DISABLED
    else process.env.YIVERSE_LIBRARY_MCP_DISABLED=previous
  }
  assert.equal(launches.length,0)
})

test('只发固定两帧，支持多字节分包，精确命中时只返回核对所需字段',{skip:!enabled},async t=>{
  const launches=simulate(t)
  const result=await probeShelf()
  const _meta={'io.modelcontextprotocol/protocolVersion':'2026-07-28','io.modelcontextprotocol/clientCapabilities':{}}
  assert.deepEqual(launches[0].frames,[
    {jsonrpc:'2.0',id:1,method:'tools/list',params:{_meta}},
    {jsonrpc:'2.0',id:2,method:'tools/call',params:{_meta,name:'search_library',
      arguments:{query:'自主提问',kind:'书章',limit:1,expand:true}}}
  ])
  assert.ok(launches[0].stdin.writableEnded)
  assert.equal(result.mode,'exact')
  assert.deepEqual(result.item,{...createLibrary([chapter]).cite(chapter.id,'自主提问'),matched:''})
  assert.ok(!JSON.stringify(result).includes(marker))
  assert.ok(result.item.excerpt.length<=156)
})

test('零命中没有可下载的配置',{skip:!enabled},async t=>{
  simulate(t,undefined,{...chapter,text:'天色渐明。'})
  await assert.rejects(probeShelf(),safeError(502))
})

test('非只读、错误协议、不可见命中、不当来源和多余输出均不能通过自检',{skip:!enabled}, async t=>{
  const cases=[
    [1,m=>m.result.tools.push({name:marker})],
    [1,m=>m.result.tools[0].annotations.readOnlyHint=false],
    [1,m=>m.result.tools[0].annotations.openWorldHint=true],
    [1,m=>m.result.nextCursor=marker],
    [1,m=>m.id=2],
    [1,m=>m.error={message:marker}],
    [1,m=>m.result._meta['io.modelcontextprotocol/serverInfo']={name:marker}],
    [1,(_,c)=>c.stdout.write(Buffer.from([255,254]))],
    [1,(_,c)=>c.stdout.write('x'.repeat(32769))],
    [1,(_,c)=>c.stdout.write(marker+'\n')],
    [1,(m,c)=>c.stdout.write(JSON.stringify(m)+'\n'+marker)],
    [2,m=>m.result.isError=true],
    [2,m=>m.result.content[0].text=marker],
    [2,(_,c)=>c.stdout.write(' '.repeat(31000))],
    [2,(m,c)=>c.stdout.write(JSON.stringify(m)+'\n')],
    ...[{kind:'演讲'},{catalog:true},{matched:'自动'},{excerpt:'无对应原文'},
      {excerpt:'自主提问 api_key='+marker},{source:'/Users/'+marker},{url:'https://example.invalid/'},
      {field:'summary'},{excerpt:'自主提问'+'字'.repeat(153)}].map(fields=>[2,m=>{
        Object.assign(m.result.structuredContent.items[0],fields)
        m.result.content[0].text=JSON.stringify(m.result.structuredContent)
      }])
  ]
  let next
  const runs=simulate(t,(m,c)=>{if(next && next[0]===m.id) next[1](m,c)})
  for(next of cases){
    await assert.rejects(probeShelf(),safeError(502))
    assert.equal(runs.at(-1).frames.length,next[0])
    assert.equal(runs.at(-1).signalCode,'SIGKILL')
  }
  next=null
  assert.equal((await probeShelf()).mode,'exact')
})

test('可执行文件错误和诊断流不给页面返回本机细节',{skip:!enabled},async t=>{
  const broken=t.mock.method(childProcess,'spawn',()=>{throw new Error('/tmp/'+marker)})
  await assert.rejects(probeShelf(),safeError(503))
  broken.mock.restore()
  const noPipes=t.mock.method(childProcess,'spawn',()=>{
    const child=new EventEmitter()
    queueMicrotask(()=>child.emit('error',new Error(marker)))
    return child
  })
  await assert.rejects(probeShelf(),safeError(503))
  noPipes.mock.restore()
  const runs=simulate(t,(_,child)=>{child.stderr.write('/Users/'+marker);return false})
  await assert.rejects(probeShelf(),safeError(503))
  assert.equal(runs[0].signalCode,'SIGKILL')
})

test('半条答复、缺少第二条、拿到命中后进程异常退出均不能通过',{skip:!enabled},async t=>{
  let failure
  simulate(t,(msg,c)=>{
    if (msg.id===1) return
    if (failure==='partial') c.stdout.write(Buffer.from('{"id":2,'))
    if (failure==='crash') c.stdout.write(JSON.stringify(msg)+'\n')
    c.exitCode=failure==='crash'?1:0
    c.emit('close',c.exitCode,null)
    return false
  })
  for(failure of ['partial','absent','crash'])
    await assert.rejects(probeShelf(),safeError(failure==='crash'?503:502))
})

test('五秒未收到答复会强制结束进程，退出后允许人工重试',{skip:!enabled},async t=>{
  t.mock.timers.enable({apis:['setTimeout']})
  let stalled=true
  const runs=simulate(t,()=>!stalled)
  const pending=probeShelf()
  t.mock.timers.tick(4999)
  assert.equal(runs[0].signalCode,null)
  t.mock.timers.tick(1)
  assert.equal(runs[0].signalCode,'SIGKILL')
  await assert.rejects(pending,safeError(504))
  stalled=false
  assert.equal((await probeShelf()).mode,'exact')
  assert.equal(runs.length,2)
})
