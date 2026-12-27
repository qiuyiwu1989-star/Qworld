import test from 'node:test'
import assert from 'node:assert/strict'
import {spawn, spawnSync} from 'node:child_process'
import {once} from 'node:events'
import {createInterface} from 'node:readline'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {copyFileSync,existsSync,mkdirSync,mkdtempSync,readFileSync,realpathSync,rmSync,symlinkSync,writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {createLibrary} from '../src/library/index.js'

const root = fileURLToPath(new URL('../',import.meta.url))
const installed = existsSync(join(root,'local/library.json'))
const secret = 'DO_NOT_EXPOSE_279'
const files = ['src/library/mcp.mjs','src/library/mcp-protocol.mjs','src/library/index.js','package.json']
const current = '2026-07-28', legacy = '2025-11-25'
const prefix = 'io.modelcontextprotocol/'
const meta = {[prefix+'protocolVersion']:current,[prefix+'clientCapabilities']:{}}
const request = (id,method,params={})=>({jsonrpc:'2.0',id,method,params})
const modern = (id,method,params={})=>request(id,method,{_meta:meta,...params})
const resource = (id,path)=>modern(id,'resources/read',{uri:'yiverse://shelf/'+path})
const resultOf = msg=>JSON.parse(msg.result.contents[0].text)
const tool = 'search_library'
const argsFor = args=>({name:tool,arguments:args})
const call = (id,args)=>modern(id,'tools/call',argsFor(args))
function toolData(msg) {
  assert.equal(msg.result.isError,false)
  assert.equal(msg.result.content[0].type,'text')
  assert.deepEqual(JSON.parse(msg.result.content[0].text),msg.result.structuredContent)
  return msg.result.structuredContent
}
const hello = request('hello','initialize',{protocolVersion:legacy,capabilities:{},clientInfo:{name:'independent-test',version:'1.0.0'}})
const ready = {jsonrpc:'2.0',method:'notifications/initialized'}
const synthetic = {id:'article-example',kind:'文章',source:'公开文章',title:'海边的房子',summary:'一篇公开测试材料',tags:[],url:'https://qiuyiwu.com/long/example.html'}
const wire = (...lines)=>lines.map(msg=>typeof msg==='string'?msg:JSON.stringify(msg)).join('\n')+'\n'
const options = {cwd:tmpdir(),env:{PATH:'/usr/bin:/bin',YIVERSE_PRIVATE_TEST:secret},timeout:10000}
const command = base=>['--permission', ...[...files,'local/library.json'].map(f=>'--allow-fs-read='+join(base,f)), join(base,files[0])]
function invoke(input,{base=root,env={},args=[],status=0}={}) {
  const child = spawnSync(process.execPath,[...command(base),...args],{
    ...options,env:{...options.env,...env},input,encoding:'utf8',maxBuffer:1_000_000})
  assert.ifError(child.error)
  assert.equal(child.status,status,child.stderr)
  if (status===0) assert.equal(child.stderr,'')
  for (const text of [child.stderr,child.stdout]) {
    assert.ok(!text.includes(secret))
    assert.doesNotMatch(text,/\/Users\/|\/private\/|Error:|\.mjs:\d+|file:\/\//)
  }
  return child.stdout.split('\n').filter(Boolean).map(line=>JSON.parse(line))
}
function fixture(t,item=synthetic) {
  const dir=mkdtempSync(join(realpathSync(tmpdir()),'yi-library-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  mkdirSync(join(dir,'src/library'),{recursive:true})
  mkdirSync(join(dir,'local'))
  for (const path of files) copyFileSync(join(root,path),join(dir,path))
  if (item) writeFileSync(join(dir,'local/library.json'),JSON.stringify(Array.isArray(item) ? item : [item]))
  return dir
}
function baseFor(t) {return installed ? root : fixture(t)}
test('MCP 2026 每次独立协商版本，可先读资源或先发现能力；通知不返回结果',t=>{
  const messages=invoke(wire(
    resource(1,'catalog'),modern(2,'server/discover'),modern('templates','resources/templates/list'),
    {jsonrpc:'2.0',method:'notifications/cancelled',params:{requestId:'finished'}},
    request(3,'resources/list'),
    request(4,'server/discover',{_meta:{[prefix+'protocolVersion']:current}}),
    request(5,'server/discover',{_meta:{...meta,[prefix+'protocolVersion']:'1900-01-01'}}),
    modern(6,'server/discover')
  ),{base:baseFor(t)})
  assert.deepEqual(messages.map(m=>m.id),[1,2,'templates',3,4,5,6])
  assert.ok(resultOf(messages[0]).total)
  const discover=messages[1].result
  assert.deepEqual(discover.supportedVersions,[current,legacy])
  assert.deepEqual(discover.capabilities,{resources:{},tools:{}})
  assert.equal(discover._meta[prefix+'serverInfo'].name,'yiverse-library')
  assert.deepEqual(messages[2].result.resourceTemplates.map(t=>t.name),['search','cite','item'])
  for(const {result} of messages.filter(m=>m.result)) {
    assert.equal(result.resultType,'complete')
    assert.equal(result.ttlMs,0)
    assert.equal(result.cacheScope,'private')
  }
  assert.deepEqual(messages.slice(3,6).map(m=>m.error.code),[-32602,-32602,-32022])
  assert.deepEqual(messages[5].error.data,{supported:[current,legacy],requested:'1900-01-01'})
})
test('MCP 2025 握手、就绪通知、ping、资源读取与只读工具发现，未知工具和写操作拒绝',t=>{
  const msgs=invoke(wire(
    hello,request(1,'resources/list'),ready,request(2,'ping'),
    request(3,'resources/list'),request(4,'resources/read',{uri:'yiverse://shelf/item/no-such-id'}),
    request(5,'tools/list'),request(6,'tools/call',{name:secret}),request(7,'resources/write'),
    request(8,'not/a/method'),modern(9,'server/discover'),request(10,'resources/templates/list')
  ),{base:baseFor(t)})
  assert.deepEqual(msgs.map(m=>m.id),['hello',1,2,3,4,5,6,7,8,9,10])
  assert.deepEqual(msgs[0].result.capabilities,{resources:{},tools:{}})
  assert.equal(msgs[0].result.protocolVersion,legacy)
  assert.equal(msgs[1].error.code,-32602)
  assert.deepEqual(msgs[2].result,{})
  assert.equal(msgs[3].result.resources[0].uri,'yiverse://shelf/catalog')
  assert.equal(msgs[4].error.code,-32002)
  assert.deepEqual(msgs[5].result.tools.map(t=>t.name),[tool])
  assert.deepEqual(msgs.slice(6,9).map(m=>m.error.code),[-32602,-32601,-32601])
  assert.equal(msgs[9].result.resultType,'complete')
  assert.ok(!('resultType' in msgs[10].result))
})
test('跨多行交互读取整份公开目录、翻页、UTF-8 分段、检索、取引文并核验，EOF 退出',{skip:!installed,timeout:15000},async t=>{
  const records=JSON.parse(readFileSync(join(root,'local/library.json'),'utf8'))
  const lib=createLibrary(records)
  const child=spawn(process.execPath,command(root),options)
  const exited=once(child,'close')
  t.after(()=>{if(child.exitCode===null)child.kill()})
  let stderr=''
  child.stderr.on('data',data=>stderr+=data)
  const reader=createInterface({input:child.stdout})[Symbol.asyncIterator]()
  async function exchange(message) {
    const buf=Buffer.from(wire(message))
    const pos=buf.indexOf('提问')
    if(pos>=0) {
      child.stdin.write(buf.subarray(0,pos+1))
      await new Promise(resolve=>setImmediate(resolve))
      child.stdin.write(buf.subarray(pos+1))
    }else child.stdin.write(buf)
    const {done,value}=await reader.next()
    assert.equal(done,false,stderr)
    const answer=JSON.parse(value)
    assert.equal(answer.id,message.id)
    assert.ok(!answer.error)
    return answer
  }
  let cursor,seen=new Set(),n=0
  do {
    const result=(await exchange(modern(++n,'resources/list',cursor ? {cursor}:{}))).result
    assert.ok(result.resources.length>0 && result.resources.length<=24)
    for(const row of result.resources) {
      assert.ok(!seen.has(row.uri))
      seen.add(row.uri)
      assert.ok(row.uri.startsWith('yiverse://shelf/'))
      assert.equal(row.mimeType,'application/json')
    }
    cursor=result.nextCursor
    assert.ok(n<100)
  }while(cursor)
  assert.equal(seen.size,records.length+1)
  const exact=resultOf(await exchange(resource(++n,'search?query='+encodeURIComponent('数据是前置导航')+'&limit=1')))
  assert.equal(exact.mode,'exact')
  assert.equal(exact.items.length,1)
  const id=exact.items[0].id
  const entry=resultOf(await exchange(resource(++n,'item/'+id)))
  assert.equal(entry.title,'飞轮逻辑')
  assert.ok(!('text' in entry) && !('tags' in entry))
  const ref=resultOf(await exchange(resource(++n,'cite/'+id+'?query=数据是前置导航')))
  assert.ok(lib.verify(ref))
  assert.equal(ref.field,'text')
  assert.ok(ref.excerpt.includes('数据是前置导航') && ref.excerpt.length <= 156)
  assert.equal(resultOf(await exchange(resource(++n,'search?query=自主提问'))).mode,'none')
  const expanded=resultOf(await exchange(resource(++n,'search?query=自主提问&kind=书章&limit=1&expand=true')))
  assert.equal(expanded.mode,'related')
  assert.equal(expanded.items[0].matched,'提问')
  assert.equal(expanded.items[0].kind,'书章')
  const summary=resultOf(await exchange(resource(++n,'cite/product-bookpress')))
  assert.equal(summary.field,'summary')
  assert.ok(lib.verify(summary))
  const toolList=(await exchange(modern(++n,'tools/list'))).result
  assert.equal(toolList.tools.length,1)
  assert.deepEqual(toolList.tools[0].inputSchema.properties.kind.enum,[...new Set(records.map(item=>item.kind))].sort())
  const direct=toolData(await exchange(call(++n,{query:'数据是前置导航',limit:1})))
  assert.equal(direct.mode,'exact')
  assert.deepEqual(direct.items[0],{...entry,field:ref.field,excerpt:ref.excerpt})
  const widened=toolData(await exchange(call(++n,{query:'自主提问',kind:'书章',limit:1,expand:true})))
  assert.equal(widened.mode,'related')
  assert.equal(widened.items[0].id,expanded.items[0].id)
  assert.equal(widened.items[0].matched,'提问')
  assert.ok(lib.verify(widened.items[0]))
  child.stdin.end()
  assert.deepEqual(await exited,[0,null])
  assert.equal(stderr,'')
})
test('拒绝任意路径、网址、未声明参数、非法分页与输入，错误不回显内容',t=>{
  const targets=[
    'file:///private/'+secret,'https://example.invalid/'+secret,'yiverse://shelf/../'+secret,
    'yiverse://shelf/item/%2E%2E%2F'+secret,'yiverse://shelf/cite/../'+secret,
    'yiverse://shelf/item/no-such-id','yiverse://shelf/catalog?filename='+secret,
    'yiverse://shelf/search?query=token%3D'+secret,'yiverse://shelf/search?query=%2FUsers%2F'+secret,
    'yiverse://shelf/search?query=abc&limit=11','yiverse://shelf/search?query=abc&limit=0',
    'yiverse://shelf/search?query=abc&kind=不存在','yiverse://shelf/search?query=abc&query=def',
    'yiverse://shelf/search?query=%FF','yiverse://shelf/search?query=a&expand=always',
    'yiverse://shelf/search?query=abc&__proto__=x','yiverse://shelf/search?query='+'x'.repeat(121)
  ]
  const bad=targets.map((uri,i)=>modern(i,'resources/read',{uri}))
  bad.push(modern('cursor','resources/list',{cursor:secret}),modern('target','resources/read',{uri:'yiverse://shelf/catalog',path:secret}))
  const replies=invoke(wire(...bad,resource('ok','catalog')),{base:baseFor(t)})
  assert.equal(replies.length,bad.length+1)
  assert.ok(replies.slice(0,-1).every(r=>r.error?.code===-32602))
  assert.ok(resultOf(replies.at(-1)).total>0)
})
test('超长帧、坏 UTF-8、无效 JSON-RPC 不污染后续请求',t=>{
  const input=Buffer.concat([
    Buffer.from('invalid\r\n'+'z'.repeat(65599)+'\n'),Buffer.from([0xff,0xfe,0x0a]),
    Buffer.from(wire([],null,modern(null,'resources/list'),resource(23,'catalog')))
  ])
  const replies=invoke(input,{base:baseFor(t)})
  assert.deepEqual(replies.slice(0,-1).map(msg=>msg.error.code),[-32700,-32600,-32700,-32600,-32600,-32600])
  assert.equal(replies.at(-1).id,23)
})
test('可独立停用，启动参数不能改写资料源，索引丢失时不回退到其他数据',t=>{
  const base=fixture(t,null)
  const input=wire(resource(1,'catalog'))
  assert.deepEqual(invoke(input,{base,env:{YIVERSE_LIBRARY_MCP_DISABLED:'1'}}),[])
  assert.deepEqual(invoke(input,{base,args:['--disabled']}),[])
  assert.deepEqual(invoke(input,{base,args:['--file',secret],status:2}),[])
  assert.deepEqual(invoke(input,{base,status:1}),[])
})
test('拒绝符号链接、未知字段、工作台链接和含敏感信息的伪造索引',t=>{
  const input=wire(resource(1,'catalog'))
  const base=fixture(t,null)
  const other=join(base,'local/test-copy.json')
  writeFileSync(other,JSON.stringify([synthetic]))
  symlinkSync(other,join(base,'local/library.json'))
  assert.deepEqual(invoke(input,{base,status:1}),[])
  for(const patch of [{notes:secret},{url:'https://qiuyiwu.com/admin/login.html'},{summary:secret+'@example.net'},{summary:'Token='+secret}]){
    assert.deepEqual(invoke(input,{base:fixture(t,{...synthetic,...patch}),status:1}),[])
  }
})

const sampleChapter = {
  id:'chapter-education-10',kind:'书章',book:'课堂观察',number:10,source:'课堂观察 · 第十章',
  title:'观察学习',summary:'如何记录课程反馈。',url:'https://qiuyiwu.com/ai-education/ch10/',tags:['课堂观察'],
  text:'孩子自主参与探索，提问后要等待思考。\n这部分正文不应整段交付。'
}
test('独立合成书架可用同一个工具跨两代协议检索，严格模式、拓展、零命中与引文都能回查',t=>{
  const items=[synthetic,sampleChapter]
  const base=fixture(t,items)
  const library=createLibrary(items)
  const before=readFileSync(join(base,'local/library.json'))
  const responses=invoke(wire(
    modern(1,'tools/list'),call(2,{query:'等待思考',kind:'书章',limit:1}),
    call(3,{query:'自主提问'}),call(4,{query:'自主提问',expand:true}),
    call(5,{query:'海边的房子',kind:'文章',expand:true}),call(6,{query:'完全无关的火星冰川'}),
    request(7,'tools/list'),hello,request(8,'tools/call',argsFor({query:'等待思考'})),ready,
    request(9,'tools/list'),request(10,'tools/call',argsFor({query:'等待思考'})),
    request(11,'tools/call',argsFor({query:'等待思考',limit:'1'})),
    modern(12,'tools/list')
  ),{base})
  const [listing,direct,none,wider,article,missing,notReady,handshake,blocked,legacyList,legacyCall,bad,relist]=responses
  assert.deepEqual(listing.result.tools.map(t=>t.name),[tool])
  assert.deepEqual(listing.result.tools,legacyList.result.tools)
  assert.deepEqual(listing.result.tools,relist.result.tools)
  assert.equal(listing.result.nextCursor,undefined)
  const schema=listing.result.tools[0]
  assert.equal(schema.annotations.readOnlyHint,true)
  assert.equal(schema.annotations.openWorldHint,false)
  assert.equal(schema.annotations.destructiveHint,false)
  assert.deepEqual(schema.inputSchema.required,['query'])
  assert.deepEqual(Object.keys(schema.inputSchema.properties),['query','kind','limit','expand'])
  assert.equal(schema.inputSchema.additionalProperties,false)
  assert.equal(schema.inputSchema.properties.limit.maximum,10)
  assert.equal(schema.inputSchema.properties.expand.default,false)
  assert.equal(schema.outputSchema.properties.items.items.additionalProperties,false)
  assert.equal(handshake.result.protocolVersion,legacy)
  assert.equal(notReady.error.code,-32602)
  assert.equal(blocked.error.code,-32602)
  assert.equal(bad.result.isError,true)
  assert.equal(direct.result.resultType,'complete')
  assert.ok(!('ttlMs' in direct.result) && !('cacheScope' in direct.result))
  assert.equal(legacyCall.result.resultType,undefined)
  assert.deepEqual(toolData(direct),toolData(legacyCall))
  assert.deepEqual(toolData(none),{mode:'none',items:[]})
  assert.deepEqual(toolData(missing),{mode:'none',items:[]})
  const hit=toolData(direct).items[0]
  assert.ok(library.verify(hit))
  assert.equal(hit.field,'text')
  assert.match(hit.excerpt,/等待思考/)
  assert.ok(!('text' in hit) && !('tags' in hit) && !('matched' in hit))
  assert.doesNotMatch(JSON.stringify(direct),/这部分正文不应整段交付/)
  assert.equal(toolData(wider).mode,'related')
  assert.ok(library.verify(toolData(wider).items[0]))
  assert.ok(toolData(wider).items[0].matched)
  assert.equal(toolData(article).mode,'exact')
  assert.equal(toolData(article).items[0].field,'summary')
  assert.deepEqual(before,readFileSync(join(base,'local/library.json')))
})

test('工具协议错误与输入错误分开回执，拒绝写操作、路径、凭据、越界字段和隐形字符',t=>{
  const base=fixture(t)
  const malformed=[
    modern(1,'tools/list',{cursor:secret}),modern(2,'tools/list',{path:secret}),
    modern(3,'tools/call',{name:'write_file',arguments:{path:secret}}),
    modern(4,'tools/call',{name:'read_file',arguments:{path:secret}}),
    modern(5,'tools/call',{name:'__proto__'}),modern(6,'tools/call',{name:tool,arguments:[]}),
    modern(7,'tools/call',{name:tool,arguments:null}),modern(8,'tools/call',{name:tool,arguments:secret}),
    modern(9,'tools/call',{name:tool,path:secret}),modern(10,'tools/call',{name:tool,requestState:secret}),
    modern(11,'tools/call',{name:tool,arguments:{query:'海边'},command:secret}),
    modern(12,'tools/call',{})
  ]
  const invalid=[
    {}, {query:''}, {query:'  '}, {query:17}, {query:['海边']}, {query:'问'.repeat(121)},
    {query:'file:///private/'+secret}, {query:'/Users/'+secret}, {query:'Ｃ：＼Users＼'+secret},
    {query:'https://example.invalid/'+secret}, {query:'%2FUsers%2F'+secret}, {query:'海\u202e边'},
    {query:'token='+secret}, {query:'sk-'+secret}, {query:'Bearer '+secret}, {query:'密钥 '+secret},
    {query:'\ud800海边'}, {query:'海\u0000边'}, {query:'海边',kind:['文章']},
    {query:'海边',kind:'未知类别'}, {query:'海边',limit:0}, {query:'海边',limit:11},
    {query:'海边',limit:1.5}, {query:'海边',limit:'1'}, {query:'海边',expand:'true'}, {query:'海边',expand:1},
    ...['url','uri','filename','file','command','token','env','__proto__','constructor','model','apiKey','path','write']
      .map(k=>({query:'海边',[k]:secret}))
  ]
  const responses=invoke(wire(...malformed,...invalid.map((args,n)=>call('bad-'+n,args)),
    modern(13,'tools/write'),modern(14,'tools/delete'),call(15,{query:'海边',kind:'文章',limit:10,expand:false})),{base})
  assert.equal(responses.length,malformed.length+invalid.length+3)
  for (const message of responses.slice(0,malformed.length)) assert.equal(message.error.code,-32602)
  for (const message of responses.slice(malformed.length,-3)) {
    assert.equal(message.result.isError,true)
    assert.equal(message.result.content[0].type,'text')
    assert.match(message.result.content[0].text,/query/)
    assert.equal(message.result.structuredContent,undefined)
  }
  assert.deepEqual(responses.slice(-3,-1).map(m=>m.error.code),[-32601,-32601])
  assert.equal(toolData(responses.at(-1)).items[0].id,synthetic.id)
})

test('通过标准输入关闭或直接停止都可退出，停用状态不会加载书架也不响应工具', {timeout:10000},async t=>{
  const base=fixture(t)
  const input=wire(modern('list','tools/list'),call('run',{query:'海边'}))
  for(const mode of [{env:{YIVERSE_LIBRARY_MCP_DISABLED:'1'}},{args:['--disabled']}]) {
    assert.deepEqual(invoke(input,{base,...mode}),[])
    assert.deepEqual(invoke(input,{base:fixture(t,null),...mode}),[])
  }
  const child=spawn(process.execPath,command(base),options)
  const exited=once(child,'close')
  t.after(()=>{if(child.exitCode===null && child.signalCode===null)child.kill()})
  const lines=createInterface({input:child.stdout})[Symbol.asyncIterator]()
  let stderr=''
  child.stderr.on('data',chunk=>stderr+=chunk)
  child.stdin.write(input)
  assert.equal(JSON.parse((await lines.next()).value).result.tools[0].name,tool)
  assert.equal(toolData(JSON.parse((await lines.next()).value)).items.length,1)
  assert.ok(child.kill('SIGTERM'))
  assert.deepEqual(await exited,[null,'SIGTERM'])
  assert.equal(stderr,'')
})

test('从维护文档复制客户端配置与六条示例，在隔离 stdio 客户端可以直接重放',t=>{
  const guide=readFileSync(join(root,'docs/只读书架.md'),'utf8')
  const blocks=[...guide.matchAll(/```json\n([\s\S]*?)\n```/g)].map(m=>JSON.parse(m[1]))
  const config=blocks[0].mcpServers['yiverse-library']
  const documentedRoot='/Users/qiu/Documents/懿世界'
  assert.equal(config.command,'/usr/local/bin/node')
  assert.deepEqual(config.args,command(documentedRoot))
  assert.deepEqual(Object.keys(config),['command','args'])
  const input=guide.split("<<'RPC'\n")[1].split('\nRPC\n')[0].split('\n').map(line=>JSON.parse(line))
  assert.deepEqual(input.map(m=>m.method),['server/discover','resources/read','resources/read','resources/read','tools/list','tools/call'])
  assert.deepEqual(input.at(-1).params.arguments,blocks[1])
  // Exercise the literal client paths at the documented installation. On another
  // machine only relocate the executable and project root, preserving all flags.
  const base=realpathSync(root)===documentedRoot && installed && existsSync(config.command) ?
    documentedRoot : fixture(t,[synthetic,sampleChapter])
  const executable=base===documentedRoot ? config.command : process.execPath
  const args=config.args.map(s=>s.replace(documentedRoot,base))
  const child=spawnSync(executable,args,{...options,input:wire(...input),encoding:'utf8'})
  assert.ifError(child.error)
  assert.equal(child.status,0)
  assert.equal(child.stderr,'')
  const replies=child.stdout.trim().split('\n').map(line=>JSON.parse(line))
  assert.deepEqual(replies.map(r=>r.id),[1,2,3,4,5,6])
  assert.equal(replies.every(r=>!r.error),true)
  assert.deepEqual(replies[4].result.tools.map(t=>t.name),[tool])
  const result=toolData(replies[5])
  assert.equal(result.items.length,1)
  assert.equal(result.items[0].id,resultOf(replies[2]).items[0].id)
  assert.ok(resultOf(replies[3]).excerpt.includes('提问'))
})
