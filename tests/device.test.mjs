// All keys, ledgers and transport files live in new disposable directories.
// The synthetic island is a plain object and must never be changed by the relay.
import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,statSync,rmSync,readFileSync,writeFileSync,existsSync,copyFileSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {execFileSync} from 'node:child_process'
import {createRelay} from '../src/device/index.js'
import {runCli} from '../src/device/cli.mjs'
import {stamp} from '../src/device/wire.mjs'

const read=path=>readFileSync(path,'utf8')
const silent=()=>{}
const prompt={question:'哪一步可以更清楚？',excerpt:'先看云朵，再记下来。',expectation:'给出一项可检查的修改建议。',hours:1}
function temp(t){
  const root=mkdtempSync(join(tmpdir(),'yi-device-synthetic-'))
  t.after(()=>rmSync(root,{recursive:true,force:true}))
  return root
}
function workshop(t){
  let relay
  t.after(()=>relay?.close())
  const root=temp(t)
  let counter=0,now=Date.UTC(2026,11,1,10)
  const clock=()=>now
  const path=ext=>join(root,'fixture-'+(++counter)+'.'+ext)
  const state={guests:[],jobs:[{
    id:'synthetic-order',type:'task',owner:'fande',team:['fande','hermes'],title:'内部草稿题目',context:'原始笔记仅在本机',
    prior:'个人初判',status:'ready',goal:'本机目标',version:1,memoryIds:['memory-1'],sourceIds:['synthetic-source'],
    versions:[{n:1,status:'ready',at:now,output:'不能自动打包的交付正文',sources:[{id:'synthetic-source',excerpt:'原始摘录'}]}],
  }]}
  const options={folder:join(root,'island'),clock,getState:()=>state}
  relay=createRelay(options)
  const action=(kind,body)=>relay.action(kind,body)
  const list=()=>relay.list()
  async function device(label='备用电脑'){
    const folder=path('machine'),file=path('json')
    await runCli(['init',folder,label,file],{clock,write:silent})
    const card=read(file)
    return {folder,card,...action('card',{card})}
  }
  const bind=(d,role='codex-m5')=>action('bind',{card:d.card,role,fingerprint:d.fingerprint})
  const preview=(target,extra={})=>action('preview',{device:target.id,kind:'review',job:state.jobs[0]?.id,version:1,...prompt,...extra})
  const issue=(target,extra)=>action('issue',{key:preview(target,extra).key})
  async function sign(d,pack,action='claim',text='建议说明观察时长。',opts={}){
    const task=path('json'),out=path('json'),args=[action,d.folder,task]
    writeFileSync(task,JSON.stringify(pack.packet,null,2))
    if(action!=='claim'){
      const answer=path('txt')
      writeFileSync(answer,text)
      args.push(answer)
    }
    let prompted=false
    try{
      await runCli([...args,out],{clock,write:silent,ask:()=>{prompted=true;return pack.digest.slice(-8)},...opts})
    }catch(e){
      assert.equal(existsSync(out),false)
      throw e
    }
    assert.ok(prompted)
    return read(out)
  }
  const inspect=receipt=>action('inspect',{receipt})
  const receive=receipt=>action('receive',{key:inspect(receipt).key})
  return {root,state,options,device,bind,preview,issue,sign,inspect,receive,action,list,
    advance:ms=>{now+=ms},restart(){relay.close();relay=createRelay(options)}}
}

test('仅复制便携工具就能生成并重新导出公开卡，私钥不会被打印或覆盖',t=>{
  const root=temp(t)
  for(const name of ['cli.mjs','wire.mjs'])copyFileSync(new URL('../src/device/'+name,import.meta.url),join(root,name))
  const cli=(...args)=>execFileSync(process.execPath,['cli.mjs',...args],{cwd:root,env:{},encoding:'utf8'})
  const output=cli('init','machine','演示设备','public.json')
  const first=read(join(root,'public.json'))
  assert.ok(output.includes(JSON.parse(first).fingerprint))
  assert.doesNotMatch(first+output,/PRIVATE KEY|secret|identity.json/)
  if(process.platform!=='win32')assert.equal(statSync(join(root,'machine','identity.json')).mode&0o777,0o600)
  cli('card','machine','second.json')
  assert.equal(read(join(root,'second.json')),first)
})

test('登记卡需完整指纹并绑定真实岗位，拒绝错误指纹、改名、同钥重复登记和试岗',async t=>{
  const x=workshop(t),a=await x.device(),b=await x.device('第二台')
  assert.notEqual(a.fingerprint,b.fingerprint)
  assert.equal(a.label,'备用电脑')
  assert.throws(()=>x.action('bind',{card:a.card,role:'hermes',fingerprint:b.fingerprint}),/指纹/)
  assert.throws(()=>x.action('bind',{card:a.card,role:'hermes',fingerprint:a.fingerprint.slice(-9)}),/指纹/)
  assert.throws(()=>x.action('card',{card:{...JSON.parse(a.card),label:'另一个名字'}}),/签名/)
  assert.throws(()=>x.action('card',{card:a.card.replace('{','{"label":"重复",')}),/重复/)
  assert.throws(()=>x.action('card',{card:' '.repeat(16385)}),/16 KiB/)
  assert.throws(()=>x.bind(a,'codex'),/岗位/)
  x.state.guests.push({id:'guest-1',status:'trial'})
  assert.throws(()=>x.bind(a,'guest-1'),/岗位/)
  assert.equal(x.list().devices.length,0)
  const linked=x.bind({...a,fingerprint:a.fingerprint.replaceAll('-','').toLowerCase()})
  assert.equal(linked.role,'codex-m5')
  assert.throws(()=>x.bind(a,'hermes'),/已登记/)
  await assert.rejects(runCli(['init',a.folder,'新设备',join(x.root,'third.json')],{write:silent}),/已有密钥/)
  x.restart()
  assert.deepEqual(x.list().devices,[linked])
  assert.doesNotMatch(JSON.stringify(x.list()),/publicKey|signature|secret/)
})

test('手动开单仅转交预览过的内容，设备收取后导入两次均需确认，绝不采纳或改动原稿',async t=>{
  const x=workshop(t),a=await x.device(),d=x.bind(a)
  const initial=structuredClone(x.state)
  const preview=x.preview(d),approved=structuredClone(preview.packet)
  assert.equal(x.list().tickets.length,0)
  assert.deepEqual(Object.keys(approved).sort(),['format','ref','kind','to','version','created','expires','question','excerpt','expectation'].sort())
  assert.doesNotMatch(JSON.stringify(approved),/synthetic-order|内部草稿题目|原始笔记|个人初判|memory-1|原始摘录|不能自动打包|fande|hermes|备用电脑/)
  preview.packet.question='预览后不允许换题'
  const pack=x.action('issue',{key:preview.key,packet:preview.packet})
  assert.deepEqual(pack.packet,approved)
  assert.equal(pack.digest,preview.digest)
  assert.throws(()=>x.action('issue',{key:preview.key}),/确认/)
  assert.equal(x.list().tickets[0].state,'open')
  const claim=await x.sign(a,pack)
  const check=x.inspect(claim)
  assert.equal(check.device,d.id)
  assert.equal(check.action,'claim')
  assert.equal(check.text,'')
  assert.equal(x.list().tickets[0].state,'open')
  x.action('receive',{key:check.key,action:'deliver',text:'不能注入'})
  assert.equal(x.list().tickets[0].state,'claimed')
  assert.throws(()=>x.inspect(claim),/重复/)
  x.advance(1000)
  const result=await x.sign(a,pack,'deliver','保留这一句完整的建议。')
  const viewed=x.inspect(result)
  viewed.text='不能在预览后替换'
  assert.equal(x.action('receive',{key:viewed.key}).text,'保留这一句完整的建议。')
  x.restart()
  const saved=x.list().tickets[0]
  assert.equal(saved.state,'delivered')
  assert.deepEqual(saved.receipts.map(r=>r.action),['claim','deliver'])
  assert.equal(saved.receipts[1].text,'保留这一句完整的建议。')
  assert.throws(()=>x.inspect(result),/重复/)
  assert.deepEqual(x.state,initial)
})

test('单次试题可独立于原手帐，阻塞回执必须先领取，终态禁止复用',async t=>{
  const x=workshop(t),a=await x.device(),d=x.bind(a)
  x.state.jobs=[]
  const pack=x.issue(d,{kind:'test',job:'',version:0})
  assert.equal(pack.packet.version,0)
  assert.equal(x.list().tickets[0].job,'')
  const block=await x.sign(a,pack,'block','缺少一张演示说明。')
  assert.throws(()=>x.inspect(block),/先导入领取/)
  x.receive(await x.sign(a,pack))
  x.receive(block)
  assert.equal(x.list().tickets[0].state,'blocked')
  assert.throws(()=>x.receive(block),/阻塞/)
  const late=await x.sign(a,pack,'deliver')
  assert.throws(()=>x.inspect(late),/阻塞/)
  assert.deepEqual(x.state.jobs,[])
})

test('同编号同稿号恢复另一份内容时，签发前与收件前分别复查稿件摘要',async t=>{
  const x=workshop(t),a=await x.device(),d=x.bind(a)
  const original=structuredClone(x.state.jobs[0])
  const preview=x.preview(d)
  x.state.jobs[0].versions[0].output='从另一份存档恢复的内容'
  assert.throws(()=>x.action('issue',{key:preview.key}),/稿件内容已变化/)
  assert.equal(x.list().tickets.length,0)
  x.state.jobs[0]=structuredClone(original)
  const pack=x.issue(d),claim=await x.sign(a,pack)
  for(const change of [
    j=>j.title='已变更的题目',
    j=>j.versions[0].output='恢复后的另一份产物',
    j=>j.versions[0].sources[0].id='new-source',
    j=>j.versions[0].sources[0].excerpt='不同摘录',
    j=>j.versions.push({...j.versions[0],n:2}),
    j=>j.status='changes',
  ]){
    x.state.jobs[0]=structuredClone(original)
    const checked=x.inspect(claim)
    change(x.state.jobs[0])
    assert.equal(x.list().tickets[0].state,'changed')
    assert.throws(()=>x.action('receive',{key:checked.key}),/已变化/)
    assert.throws(()=>x.inspect(claim),/已变化/)
  }
  x.state.jobs=[]
  assert.throws(()=>x.inspect(claim),/已变化/)
  assert.deepEqual(x.list().tickets[0].receipts,[])
})

test('撤回后不再接受已预览的领取回执或已签署的交付，重启不改变状态',async t=>{
  const x=workshop(t),a=await x.device(),d=x.bind(a)
  const first=x.issue(d),second=x.issue(d)
  const inspected=x.inspect(await x.sign(a,first))
  x.action('revoke',{ref:first.packet.ref})
  assert.throws(()=>x.action('receive',{key:inspected.key}),/撤回/)
  x.receive(await x.sign(a,second))
  const deliver=await x.sign(a,second,'deliver')
  x.action('revoke',{ref:second.packet.ref})
  x.restart()
  assert.throws(()=>x.inspect(deliver),/撤回/)
  assert.deepEqual(x.list().tickets.map(r=>r.state),['revoked','revoked'])
  assert.equal(x.list().tickets[0].receipts.length,1)
})

test('岗位退出或设备解绑后立即停止签收，待确认的任务包同时失效',async t=>{
  const x=workshop(t),a=await x.device(),b=await x.device('辅助电脑')
  x.state.guests.push({id:'guest-example',status:'active'})
  const d=x.bind(a,'guest-example'),e=x.bind(b,'fande')
  const pack=x.issue(d),claim=await x.sign(a,pack),checked=x.inspect(claim)
  x.state.guests[0].status='retired'
  assert.throws(()=>x.action('receive',{key:checked.key}),/停用/)
  assert.throws(()=>x.preview(d),/停用/)
  x.state.guests=[]
  assert.throws(()=>x.inspect(claim),/停用/)
  const other=x.issue(e),waiting=x.preview(e)
  const second=await x.sign(b,other)
  x.action('unbind',{id:e.id})
  assert.throws(()=>x.action('issue',{key:waiting.key}),/停用/)
  assert.throws(()=>x.inspect(second),/停用/)
  assert.throws(()=>x.bind(b),/解除/)
  assert.ok(x.list().tickets.every(t=>t.state==='revoked'))
})

test('签收时间与有效期均需核对，签名前后时钟变化时不落档',async t=>{
  const x=workshop(t),a=await x.device(),d=x.bind(a)
  const pack=x.issue(d)
  const claim=await x.sign(a,pack)
  const ahead=await x.sign(a,pack,'claim','',{clock:()=>pack.packet.created+60000})
  assert.throws(()=>x.inspect(ahead),/校准/)
  x.advance(-1000)
  assert.throws(()=>x.inspect(claim),/时钟/)
  x.advance(3600000)
  const preview=x.inspect(claim)
  await assert.rejects(x.sign(a,pack,'claim','',{ask:()=>{x.advance(1000);return pack.digest.slice(-8)}}),/过期/)
  assert.equal(x.list().tickets[0].state,'expired')
  assert.throws(()=>x.action('receive',{key:preview.key}),/过期/)
  assert.throws(()=>x.inspect(claim),/过期/)
  await assert.rejects(x.sign(a,pack),/过期/)
})

test('不同设备不可代签，变更任务正文、签名回执或加入附件都不会入账',async t=>{
  const x=workshop(t),a=await x.device(),b=await x.device('另一台')
  const d=x.bind(a)
  x.bind(b,'fande')
  const pack=x.issue(d)
  await assert.rejects(x.sign(b,pack),/收件指纹/)
  await assert.rejects(x.sign(a,pack,'claim','',{ask:()=>''}),/取消/)
  const packet={...pack.packet,question:'换一个问题'}
  const changedClaim=await x.sign(a,{packet,digest:stamp(packet)})
  assert.throws(()=>x.inspect(changedClaim),/不一致/)
  const receipt=JSON.parse(await x.sign(a,pack))
  assert.throws(()=>x.inspect({...receipt,attachment:'演示附件'}),/字段/)
  assert.throws(()=>x.inspect({...receipt,at:receipt.at+1}),/签名/)
  assert.throws(()=>x.inspect({...receipt,digest:'0'.repeat(64)}),/不一致/)
  assert.throws(()=>x.inspect(JSON.stringify(receipt).replace('{','{"ref":"重复",')),/重复/)
  assert.throws(()=>x.inspect(' '.repeat(16385)),/16 KiB/)
  const other=x.issue(d)
  const different=JSON.parse(await x.sign(a,other))
  assert.throws(()=>x.inspect({...different,ref:receipt.ref,digest:receipt.digest}),/签名/)
  x.receive(receipt)
  const delivered=JSON.parse(await x.sign(a,pack,'deliver'))
  assert.throws(()=>x.inspect({...delivered,text:'改动后的答复'}),/签名/)
  assert.equal(x.list().tickets.find(r=>r.ref===receipt.ref).state,'claimed')
})

test('不同窗口同时预览时，只有第一次确认生效；重启或等待过久后需要重览',async t=>{
  const x=workshop(t),a=await x.device(),d=x.bind(a)
  const pack=x.issue(d),claim=await x.sign(a,pack)
  const extra=createRelay(x.options)
  try{
    const mine=x.inspect(claim),theirs=extra.action('inspect',{receipt:claim})
    extra.action('receive',{key:theirs.key})
    assert.throws(()=>x.action('receive',{key:mine.key}),/重复/)
    assert.equal(x.list().tickets[0].receipts.length,1)
  }finally{extra.close()}
  const stale=x.preview(d)
  x.advance(300000)
  assert.throws(()=>x.action('issue',{key:stale.key}),/过期/)
  const again=x.preview(d)
  x.restart()
  assert.throws(()=>x.action('issue',{key:again.key}),/预览/)
})

test('排队稿、聊天、错误稿号和疑似隐私材料不能开单，边界输入可完整保存',async t=>{
  const x=workshop(t),a=await x.device(),d=x.bind(a)
  for(const changes of [{hours:8},{kind:'test'},{version:2},{question:' '},{question:'云'.repeat(261)},
    {excerpt:'云'.repeat(1201)},{expectation:'云'.repeat(261)},{excerpt:'联系方式 user@example.invalid'}]){
    assert.throws(()=>x.preview(d,changes))
  }
  x.state.jobs[0].status='running'
  assert.throws(()=>x.preview(d),/当前稿件/)
  x.state.jobs[0].status='ready'
  x.state.jobs[0].type='chat'
  assert.throws(()=>x.preview(d),/当前稿件/)
  x.state.jobs[0].type='task'
  const pack=x.issue(d,{question:'云'.repeat(260),excerpt:'云'.repeat(1200),expectation:'云'.repeat(260)})
  x.receive(await x.sign(a,pack))
  await assert.rejects(x.sign(a,pack,'deliver','云'.repeat(3001)),/3000/)
  const text='云'.repeat(3000)
  x.receive(await x.sign(a,pack,'deliver',text))
  assert.equal(x.list().tickets[0].receipts[1].text,text)
})

test('误选设备私钥文件或含私钥标志的答复时，在打印或签名前停止',async t=>{
  const x=workshop(t),a=await x.device(),d=x.bind(a)
  const pack=x.issue(d)
  const task=join(x.root,'packet.json'),out=join(x.root,'return.json'),log=[]
  writeFileSync(task,JSON.stringify(pack.packet))
  const opts={clock:x.options.clock,write:text=>log.push(text),ask:()=>assert.fail('不应进入签名确认')}
  await assert.rejects(runCli(['deliver',a.folder,task,join(a.folder,'identity.json'),out],opts),/私钥/)
  await assert.rejects(x.sign(a,pack,'block','-----BEGIN PRIVATE KEY-----\n演示标记',opts),/私钥/)
  assert.equal(existsSync(out),false)
  assert.doesNotMatch(log.join('\n'),/PRIVATE KEY|演示标记|yiverse-private/)
  assert.deepEqual(x.list().tickets[0].receipts,[])
})
