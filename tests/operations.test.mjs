// Only loopback test servers, fresh disposable directories and synthetic inputs.
// Never use the default shelf, history, built frontend, data folder or provider probes.
import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,mkdirSync,rmSync,writeFileSync,existsSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join,relative} from 'node:path'
import {request as httpRequest} from 'node:http'
import childProcess,{execFile} from 'node:child_process'
import {syncBuiltinESMExports} from 'node:module'
import {PassThrough} from 'node:stream'
import {once} from 'node:events'
import {setImmediate as nextTurn} from 'node:timers/promises'
import {serve} from '../server.mjs'
import {createLibrary} from '../src/library/index.js'
import {latest} from '../src/shared/catalog.js'

const item={id:'exercise',kind:'笔记',title:'看云练习',summary:'观察云朵在不同位置的变化。',source:'演示材料',url:'https://qiuyiwu.com/example/'}
const task={type:'task',owner:'fande',skill:'research',provider:'local',title:item.title,goal:'核对出处'}
const question={type:'chat',provider:'codex',owner:'hermes',title:'如何观察云朵？'}
const fixtures={
  'index.html':'<h1>测试主页</h1>','app.js':'// test','app.css':'body{}','plan.html':'<h1>测试计划</h1>',
  'favicon.svg':'<svg/>','fallback.webp':'image fixture','face-0.png':'avatar fixture',
  'shore.mp3':'0123456789', // Opaque bytes for testing HTTP ranges only.
}
async function site(t,{model=async()=>({text:'合成回答'}),providers=[]}={}){
  const root=mkdtempSync(join(tmpdir(),'yiverse-ops-')),folder=join(root,'data'),dir=join(root,'public')
  let app
  t.after(()=>{try{app?.close()}finally{rmSync(root,{recursive:true,force:true})}})
  mkdirSync(join(dir,'local'),{recursive:true})
  for(const [name,content] of Object.entries(fixtures))writeFileSync(join(dir,name),content)
  // Even extra files placed in the public directory must remain unavailable.
  for(const name of ['local/session','local/history.json','local/library.json','local/island.sqlite','other.html','face-6.png']){
    writeFileSync(join(dir,name),'不应公开的演示条目')
  }
  async function start(){
    app=await serve({port:0,folder,dir,history:{at:'',items:[]},library:createLibrary([item]),providers,model})
    assert.match(app.origin,/^http:\/\/127\.0\.0\.1:\d+$/)
  }
  await start()
  async function request(path,{body,raw,headers={},key=app.key,origin=app.origin,signal=AbortSignal.timeout(5000)}={}){
    const url=new URL(path,app.origin)
    assert.equal(url.origin,app.origin)
    const data=raw??(body===undefined?undefined:JSON.stringify(body))
    const response=await fetch(url,{
      method:data===undefined?'GET':'POST',body:data,redirect:'error',signal,
      headers:{...(key?{'x-isle-key':key}:{}),...(origin?{origin}:{}),
        ...(data===undefined?{}:{'content-type':'application/json; charset=utf-8'}),...headers},
    })
    const bytes=Buffer.from(await response.arrayBuffer())
    const payload=response.headers.get('content-type')?.startsWith('application/json')?JSON.parse(bytes.toString()):bytes.toString()
    return {status:response.status,headers:response.headers,body:payload}
  }
  async function api(route,body,status=200){
    const result=await request('/api/'+route,{body})
    assert.equal(result.status,status,route+' 实际返回 '+result.status)
    return result.body
  }
  async function confirmed(b){
    const {result}=await api('preview',b)
    return {...b,confirmation:result.key}
  }
  return {request,api,confirmed,get key(){return app.key},get origin(){return app.origin},close(){app.close()},async restart(){app.close();await start()}}
}

test('仅发布清单内页面与媒体，未列出的文件和本地资料始终不提供',async t=>{
  const {request}=await site(t)
  const publicPage=path=>request(path,{key:null,origin:null})
  assert.deepEqual((await publicPage('/ping')).body,{app:'YiVerse',version:1})
  for(const [name,content] of Object.entries(fixtures)){
    const path=name==='index.html'?'/':name==='plan.html'?'/plan':'/'+name
    const res=await publicPage(path)
    assert.equal(res.status,200,path)
    assert.equal(res.body,content)
    assert.equal(res.headers.get('cache-control'),'no-store')
    assert.equal(res.headers.get('x-content-type-options'),'nosniff')
  }
  for(const path of ['/local','/local/session','/local/library.json','/local/history.json','/local/island.sqlite','/other.html','/face-6.png','/app.js.map']){
    const res=await request(path)
    assert.equal(res.status,404,path)
    assert.doesNotMatch(JSON.stringify(res.body),/不应公开的演示条目/)
  }
})

test('播放器可按字节分段读取，超出文件范围时返回明确的范围提示',async t=>{
  const {request}=await site(t)
  for(const [range,bytes,bounds] of [['bytes=2-4','234','2-4'],['bytes=7-','789','7-9'],['bytes=-2','89','8-9'],['bytes=8-18','89','8-9']]){
    const res=await request('/shore.mp3',{key:null,origin:null,headers:{range}})
    assert.equal(res.status,206)
    assert.equal(res.body,bytes)
    assert.equal(res.headers.get('accept-ranges'),'bytes')
    assert.equal(res.headers.get('content-range'),'bytes '+bounds+'/10')
    assert.equal(res.headers.get('content-length'),String(bytes.length))
  }
  const res=await request('/shore.mp3',{headers:{range:'bytes=10-'}})
  assert.equal(res.status,416)
  assert.equal(res.headers.get('content-range'),'bytes */10')
})

test('本机会话彼此独立，跨来源请求不能读取或更改岛上资料',async t=>{
  const a=await site(t),b=await site(t)
  assert.notEqual(a.key,b.key)
  for(const path of ['/api/state','/api/history','/api/backup','/api/shelves','/api/shelf-size']){
    assert.equal((await a.request(path,{key:null})).status,401)
    assert.equal((await a.request(path,{key:b.key})).status,401)
    const cross=await a.request(path,{origin:'https://example.invalid'})
    assert.equal(cross.status,403)
    assert.equal(cross.headers.has('access-control-allow-origin'),false)
  }
  const before=await a.api('state'),body={values:{desk:'演示桌面'}}
  assert.deepEqual(await a.api('shelf-size'),{count:(await a.api('shelves')).length})
  assert.ok(!JSON.stringify(before).includes(a.key))
  for(const origin of [null,'https://example.invalid']){
    assert.equal((await a.request('/api/settings',{body,origin})).status,403)
  }
  assert.equal((await a.request('/api/settings',{body,key:null})).status,401)
  assert.deepEqual(await a.api('state'),before)
  const save=await a.api('settings',body)
  assert.equal(save.state.settings.desk,body.values.desk)
  assert.equal((await b.api('state')).settings.desk,before.settings.desk)
  assert.deepEqual(await a.api('history'),{at:'',items:[]})
  assert.deepEqual((await a.api('shelves')).map(r=>r.id),[item.id])
  assert.equal((await a.api('card?id='+item.id)).citation.excerpt,item.summary)
  assert.deepEqual((await a.api('probe',{})).state.providers,[])
})

test('只有本人的进度请求可等到下一次修改，响应不带手帐内容，旧入口仍立即可查',async t=>{
 const {request,api}=await site(t)
 const before=await api('revision')
 const path='/api/revision?after='+before.revision
 assert.equal((await request(path,{key:null})).status,401)
 assert.equal((await request(path,{origin:'https://other.invalid'})).status,403)
 for(const bad of ['-1','a','1.5','4&after=2','0&extra=x','999999999999999999999']){
  await api('revision?after='+bad,undefined,400)
 }
 const pending=[request(path),request(path)]
 const stale=await api('revision?after='+(before.revision+1))
 assert.deepEqual(stale,before)
 const text='个人笔记不进入进度响应'
 const result=await api('memory',{scope:'resident',owner:'hermes',text})
 for(const r of await Promise.all(pending)){
  assert.equal(r.status,200)
  assert.deepEqual(r.body,{...before,revision:result.state.revision})
  assert.ok(!JSON.stringify(r.body).includes(text))
 }
 assert.deepEqual((await request(path)).body,await api('revision'))
 const idle=await api('revision?after='+result.state.revision)
 assert.equal(idle.revision,result.state.revision)
})
test('取消等待或关闭本机服务都释放进度请求，不写新记录',async t=>{
 const x=await site(t)
 const {revision}=await x.api('revision')
 const route='/api/revision?after='+revision
 for(let i=0;i<4;i++){
  const controller=new AbortController()
  const pending=x.request(route,{signal:controller.signal})
  await nextTurn()
  controller.abort()
  await assert.rejects(pending,e=>e.name==='AbortError')
 }
 const pending=x.request(route)
 await new Promise(resolve=>setTimeout(resolve,80))
 x.close()
 assert.equal((await pending).status,503)
 await x.restart()
 assert.equal((await x.api('revision')).revision,revision)
})
test('格式错误、查询过长、请求体超限和无效朗读输入均不改变存档',async t=>{
  const voice=simulatedVoice(t)
  const {request,api}=await site(t)
  const before=await api('revision')
  assert.equal((await request('/api/settings',{body:{},headers:{'content-type':'text/plain'}})).status,415)
  assert.equal((await request('/api/settings',{raw:'{'})).status,400)
  await api('settings',[],400)
  await api('find?q='+'q'.repeat(241),undefined,400)
  const body={values:{desk:'云'.repeat(64000)}}
  assert.ok(JSON.stringify(body).length<190000&&Buffer.byteLength(JSON.stringify(body))>190000)
  await api('settings',body,413)
  for(const text of [null,'',' [] ','云'.repeat(601)])await api('voice',{text},400)
  assert.equal(voice.calls.length,0)
  assert.deepEqual(await api('revision'),before)
  assert.equal((await api('state')).calls,0)
})

test('同时更正同条记忆时只有一项成功，旧版本不会覆盖新内容',async t=>{
  const {request,api}=await site(t)
  const saved=await api('memory',{scope:'personal',text:'初稿'})
  const note=saved.state.memories[0]
  const updates=['甲的修订','乙的修订'].map(text=>request('/api/memory',{body:{...note,text}}))
  const results=await Promise.all(updates)
  assert.deepEqual(results.map(r=>r.status).sort(),[200,409])
  const state=await api('state')
  assert.equal(state.revision,saved.state.revision+1)
  assert.equal(state.memories.length,1)
  assert.equal(state.memories[0].text,results.find(r=>r.status===200).body.state.memories[0].text)
  assert.ok(state.memories[0].updated>note.updated)
})

function delayed(t){
  const pending=Promise.withResolvers(),entered=Promise.withResolvers(),sent=[]
  t.after(()=>pending.resolve({text:'结束模拟任务'}))
  return {
    providers:[{name:'codex',ready:true}],sent,started:entered.promise,
    model:async(provider,prompt,signal)=>{
      sent.push({provider,prompt,signal})
      entered.resolve()
      // Deliberately resolve after abort so the engine must discard stale results.
      return pending.promise
    },
    finish:async()=>{pending.resolve({text:'迟到的合成答复'});await nextTurn()},
  }
}

test('并发提交共用最后一次预算，服务拒绝在途关停，取消后不保存迟到答复',{timeout:8000},async t=>{
  const delayedModel=delayed(t),app=await site(t,delayedModel)
  await app.api('settings',{values:{limit:1}})
  const plans=await Promise.all([app.confirmed(question),app.confirmed({...question,title:'换个角度看云'})])
  const submitted=await Promise.all(plans.map(body=>app.request('/api/submit',{body})))
  assert.deepEqual(submitted.map(r=>r.status).sort(),[200,409])
  await delayedModel.started
  const state=await app.api('state')
  assert.equal(state.calls,1)
  assert.equal(state.jobs.length,1)
  assert.equal(state.jobs[0].status,'running')
  assert.equal(delayedModel.sent.length,1)
  assert.equal(delayedModel.sent[0].signal.aborted,false)
  await app.api('stop',{},409)
  const stopped=await app.api('decision',{id:state.jobs[0].id,n:1,action:'cancelled'})
  assert.equal(delayedModel.sent[0].signal.aborted,true)
  await delayedModel.finish()
  const final=await app.api('state')
  assert.equal(final.revision,stopped.state.revision)
  assert.equal(final.jobs[0].status,'cancelled')
  assert.equal(latest(final.jobs[0]).output,'')
  assert.equal(latest(final.jobs[0]).steps.length,0)
  assert.equal(final.calls,1)
  assert.deepEqual(await app.api('stop',{}),{stopped:true})
  app.close()
})

test('正常关停后重开同一临时工作区，保留已验收稿件与会话，重复关闭无副作用',async t=>{
  const app=await site(t)
  const initialKey=app.key
  const {result}=await app.api('submit',task)
  let state=await app.api('state')
  for(let i=0;i<12&&state.jobs[0].status!=='ready';i++)state=await app.api('state')
  assert.equal(state.jobs[0].status,'ready')
  await app.api('decision',{id:result.id,n:1,action:'accepted',note:'已核对演示来源'})
  const before=await app.api('backup')
  assert.deepEqual(await app.api('stop',{}),{stopped:true})
  app.close()
  await app.restart()
  assert.equal(app.key,initialKey)
  const after=await app.api('backup')
  assert.deepEqual(after.state,before.state)
  assert.equal(after.state.jobs[0].status,'accepted')
  assert.equal(latest(after.state.jobs[0]).sources[0].id,item.id)
  assert.equal((await app.api('state')).calls,0)
  app.close()
  app.close()
})

test('强制关闭会中止在途任务，重开时原任务和排队任务都转为需处理，不重新派发',{timeout:8000},async t=>{
  const delayedModel=delayed(t),app=await site(t,delayedModel)
  const running=await app.api('submit',await app.confirmed(question))
  await delayedModel.started
  const queued=await app.api('submit',await app.confirmed({...question,title:'另一份任务'}))
  assert.equal(queued.state.jobs[0].status,'queued')
  assert.equal(queued.state.jobs[1].status,'running')
  app.close()
  assert.equal(delayedModel.sent[0].signal.aborted,true)
  await app.restart()
  const reopened=await app.api('state')
  assert.deepEqual(reopened.jobs.map(j=>j.id),[queued.result.id,running.result.id])
  assert.deepEqual(reopened.jobs.map(j=>j.status),['blocked','blocked'])
  assert.ok(reopened.jobs.every(j=>latest(j).error&&latest(j).output===''))
  await delayedModel.finish()
  assert.deepEqual(await app.api('state'),reopened)
  assert.equal(reopened.calls,1)
  assert.equal(delayedModel.sent.length,1)
})

// Replace the built-in binding in this isolated test process before any voice request.
// Hold the first call open for cancellation; subsequent calls return inert fixture bytes.
function simulatedVoice(t){
  const started=Promise.withResolvers(),calls=[]
  const fake=t.mock.method(childProcess,'execFile',(binary,args,options,callback)=>{
    const stdin=new PassThrough(),file=args[args.indexOf('-o')+1]
    const call={binary,signal:options.signal,file,words:''}
    const first=calls.length===0
    calls.push(call)
    const cancel=()=>callback(new Error('合成取消'))
    options.signal.addEventListener('abort',cancel,{once:true})
    stdin.on('data',chunk=>{call.words+=chunk.toString()})
    stdin.once('end',()=>{
      if(first){started.resolve(call);return}
      options.signal.removeEventListener('abort',cancel)
      assert.match(relative(tmpdir(),file),/^yi-read-[a-zA-Z0-9]+\/reading\.wav$/)
      writeFileSync(file,'unused-voice-fixture',{flag:'wx'})
      callback(null)
    })
    return {stdin}
  })
  t.after(()=>{
    fake.mock.restore()
    syncBuiltinESMExports()
  })
  syncBuiltinESMExports()
  assert.equal(execFile,fake)
  return {started:started.promise,calls}
}

test('模拟本机朗读时拒绝重入，断开请求后中止生成并允许下一次朗读',
  {timeout:8000,skip:process.platform!=='darwin'},async t=>{
  const voice=simulatedVoice(t),app=await site(t)
  const client=new AbortController()
  const request=app.request('/api/voice',{body:{text:'[看云]\n观察'},signal:client.signal})
  const first=await voice.started
  assert.doesNotMatch(first.words,/[\[\]\x00-\x1f]/)
  assert.match(first.words,/看云\s+观察/)
  await app.api('voice',{text:'另一段'},409)
  assert.equal(voice.calls.length,1)
  const aborted=once(first.signal,'abort')
  const disconnected=assert.rejects(request,{name:'AbortError'})
  client.abort()
  await Promise.all([disconnected,aborted])
  const second=await app.request('/api/voice',{body:{text:'重新朗读'}})
  assert.equal(second.status,200)
  assert.equal(second.headers.get('content-type'),'audio/wav')
  assert.equal(second.body,'unused-voice-fixture')
  assert.equal(voice.calls.length,2)
  assert.ok(voice.calls.every(c=>!existsSync(c.file)))
  assert.equal((await app.api('state')).calls,0)
})

test('大于普通请求上限的完整备份可预览和恢复，过期预览不覆盖并发修改',async t=>{
  const {api}=await site(t)
  const context='观察\n'.repeat(5200)+'末行保留'
  await api('submit',{...task,owner:'hermes',skill:'notes',context})
  let state=await api('state')
  for(let i=0;i<12&&state.jobs[0].status!=='ready';i++)state=await api('state')
  assert.equal(state.jobs[0].status,'ready')
  const backup=await api('backup')
  assert.ok(Buffer.byteLength(JSON.stringify({backup}))>190000)
  const first=await api('inspect',{backup})
  const changed=await api('settings',{values:{desk:'恢复前新增的内容',limit:3}})
  const old={backup,digest:first.result.digest,revision:first.state.revision}
  await api('restore',old,409)
  assert.deepEqual(await api('state'),changed.state)
  const fresh=await api('inspect',{backup})
  const restored=await api('restore',{backup,digest:fresh.result.digest,revision:fresh.state.revision})
  assert.equal(restored.state.settings.paused,true)
  assert.equal(restored.state.settings.limit,3)
  assert.equal(restored.state.settings.desk,backup.state.settings.desk)
  assert.ok(latest(restored.state.jobs[0]).output.endsWith('末行保留'))
  const prior=await api('rollbackInfo',{})
  const undone=await api('rollback',{digest:prior.result.digest,revision:prior.state.revision})
  assert.equal(undone.state.settings.desk,changed.state.settings.desk)
  assert.equal(undone.state.settings.paused,true)
})

test('服务正常关停时中止朗读，取消不会被误报为缺少系统声音',
  {timeout:8000,skip:process.platform!=='darwin'},async t=>{
  const voice=simulatedVoice(t),app=await site(t)
  const response=app.request('/api/voice',{body:{text:'关停前的朗读'},headers:{connection:'close'}})
  const pending=await voice.started
  assert.equal(pending.signal.aborted,false)
  assert.deepEqual(await app.api('stop',{}),{stopped:true})
  assert.equal(pending.signal.aborted,true)
  const reply=await response
  assert.equal(reply.status,409)
  assert.match(reply.body.error,/停止朗读/)
  assert.doesNotMatch(reply.body.error,/安装|婷婷/)
  assert.equal(voice.calls.length,1)
})

test('正在提交的委托遇到服务关停时明确拒绝，重开后不出现未确认任务',{timeout:8000},async t=>{
  const app=await site(t)
  // Use a normal two-part upload and HTTP acknowledgement to control the ordering
  // without sleep timers. The request is in progress when the owner closes the app.
  const body=Buffer.from(JSON.stringify(task))
  const upload=httpRequest(new URL('/api/submit',app.origin),{
    method:'POST',agent:false,signal:AbortSignal.timeout(5000),
    headers:{origin:app.origin,'x-isle-key':app.key,'content-type':'application/json',
      'content-length':body.length,expect:'100-continue'},
  })
  t.after(()=>upload.destroy())
  const accepted=once(upload,'continue')
  const reply=once(upload,'response')
  upload.flushHeaders()
  await accepted
  upload.write(body.subarray(0,8))
  assert.deepEqual(await app.api('stop',{}),{stopped:true})
  upload.end(body.subarray(8))
  const [res]=await reply
  let data=''
  for await(const chunk of res)data+=chunk
  assert.equal(res.statusCode,503)
  assert.match(JSON.parse(data).error,/正在关闭/)
  await app.restart()
  assert.equal((await app.api('state')).jobs.length,0)
})
