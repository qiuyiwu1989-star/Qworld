import {chromium,webkit} from 'playwright-core'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync,readFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {serve} from '../server.mjs'
import {createLibrary} from '../src/library/index.js'
import {pairedText,providerName} from '../src/shared/catalog.js'

const isWebkit=process.env.BROWSER==='webkit'
const browser=await (isWebkit?webkit:chromium).launch(isWebkit?{}:{executablePath:process.env.CHROMIUM_PATH})
const folder=mkdtempSync(join(tmpdir(),'island-contrast-')),calls=[],errors=[]
const answers={codex:'合成答案甲',claude:'合成答案乙',qwen:'合成答案丙'}
let app,failNext=''
try{
 const providers=[
  {name:'codex',ready:true,reason:'测试通道甲'},
  {name:'claude',ready:false,reason:'测试通道乙'},
  {name:'qwen',ready:false,reason:'测试通道丙',maxChars:4800}
 ]
 app=await serve({folder,port:0,history:{at:'',items:[]},library:createLibrary([]),providers,
  model:async(name,prompt)=>{
   calls.push({name,prompt})
   if(failNext===name){failNext='';throw Error('演练中断')}
   const usage={input:75,output:10}
   if(name==='codex')usage.usd=0.002
   return {text:answers[name],usage}
  }})
 const p=await browser.newPage({viewport:{width:375,height:812}})
 p.setDefaultTimeout(9400)
 p.on('pageerror',e=>errors.push(e.message))
 await p.route('**/*',r=>{
  if(r.request().url().startsWith(app.origin+'/')||/^(blob|data):/.test(r.request().url()))return r.continue()
  errors.push('外部请求');return r.abort()
 })
 await p.addInitScript(()=>{const g=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(t,...a){return t.includes('webgl')?null:g.call(this,t,...a)}})
 await p.goto(app.origin+'/#'+app.key)
 const box=p.locator('#sheet'),button=text=>box.getByText(text,{exact:true}).first(),tap=t=>button(t).click()
 const open=async()=>{await p.locator('#more').click();await tap('同题对照')}
 const first=box.getByLabel('先问哪一条'),second=box.getByLabel('第二次问哪一条')
 const title=box.getByLabel('题目',{exact:true}),goal=box.getByLabel('判断标准',{exact:true})
 const context=box.getByLabel('共同材料 · 可选')
 const history=text=>box.locator('button').filter({hasText:text}).first()
 const fits=async()=>assert.ok(await box.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
 const probe=async(...keys)=>{
  for(const ch of providers)ch.ready=keys.includes(ch.name)
  const before=await button('重新核对登录').elementHandle()
  await tap('重新核对登录')
  await p.waitForFunction(node=>!node.isConnected,before)
  await before.dispose()
 }
 const download=async()=>{
  const dl=p.waitForEvent('download')
  await tap('下载这组对照')
  return readFileSync(await(await dl).path(),'utf8')
 }
 const preview=async(index,name)=>{
  const count=calls.length
  await tap(index===1?'预览第一次发送':'预览第二次发送')
  await button('发给 '+providerName[name]+' 一次').waitFor()
  const view=await box.innerText()
  for(const part of name==='qwen'?['留在本机','Qwen3-4B','无外部模型费','无需登录']:['外部客户端','账户额度'])assert.ok(view.includes(part))
  if(name==='qwen'&&index===1)assert.match(view,/第二次需另行确认/)
  const prompt=await box.locator('.copy').innerText()
  assert.ok(view.includes('共 '+prompt.length+' 字'))
  assert.ok(view.slice(view.indexOf(prompt)+prompt.length).includes(name==='qwen'?'留在本机':'外部客户端'))
  assert.equal(calls.length,count)
  assert.doesNotMatch(prompt,/合成答案|我会去书架核对/)
  await fits()
  return prompt
 }
 const answer=async(index,name)=>{
  const prompt=await preview(index,name),count=calls.length
  const failed=failNext===name
  await tap('发给 '+providerName[name]+' 一次')
  await button(failed?'需处理':answers[name]).waitFor()
  assert.equal(calls.length,count+1)
  assert.deepEqual(calls.at(-1),{name,prompt})
  if(index===2){
   const state=app.engine.getState(),job=state.jobs[0],parent=state.jobs.find(j=>j.id===job.pair.from)
   assert.equal(parent.pair.from,'')
   assert.notEqual(parent.provider,name)
   assert.equal(prompt,pairedText(parent))
  }
  await fits()
 }
 const draft=async(name,topic,material='')=>{
  await first.selectOption(name)
  await title.fill(topic)
  await goal.fill('说出理由。')
  await context.fill(material)
 }

 // Original two-client path, including a reload before the second confirmation.
 await open();await tap('填入书架练习题')
 assert.ok(await button('预览第一次发送').isDisabled())
 await probe('codex','claude')
 await answer(1,'codex')
 await p.reload();await open()
 const record=history('书架上原有')
 assert.match(await record.innerText(),/第二次未发送/)
 assert.doesNotMatch(await record.innerText(),/Claude CLI|本机千问/)
 await record.click()
 await answer(2,'claude')
 assert.equal(calls[0].prompt,calls[1].prompt)
 await box.locator('textarea').fill('我会去书架核对')
 const md=await download()
 for(const part of ['我会去书架核对','合成答案甲','合成答案乙','费用未报告','$0.002','输入 75'])assert.ok(md.includes(part))
 assert.ok(!JSON.stringify(app.engine.getState()).includes('我会去书架核对'))
 assert.equal(app.engine.getState().calls,2)

 // A local-only alternative must fit, even if the first client can accept more.
 await tap('所有对照')
 await p.setViewportSize({width:320,height:720})
 app.engine.action('settings',{values:{limit:3}})
 await probe('codex','qwen')
 await draft('codex','算一算小船的数量')
 assert.ok(await button('预览第一次发送').isDisabled())
 assert.match(await box.innerText(),/今日模型调用额度不足两次/)
 app.engine.action('settings',{values:{limit:20}})
 await probe('codex','qwen')
 const overhead=pairedText({title:await title.inputValue(),goal:await goal.inputValue(),context:'甲'}).length-1
 const full='甲'.repeat(4800-overhead),over=full+'乙'
 await context.fill(over)
 assert.match(await box.innerText(),/第二次只能使用本机千问/)
 assert.ok(await button('预览第一次发送').isDisabled())
 await first.selectOption('qwen')
 assert.match(await box.innerText(),/上限 4800 字，超出 1 字/)
 assert.ok(await button('预览第一次发送').isDisabled())
 await probe('codex','claude')
 assert.equal(await first.inputValue(),'qwen')
 assert.ok(await button('预览第一次发送').isDisabled())
 assert.equal(await context.inputValue(),over)
 await probe('codex','qwen')
 await context.fill(full)
 assert.match(await box.innerText(),/完整应用文字共 4800 字/)
 await answer(1,'qwen')
 assert.equal(calls.at(-1).prompt.length,4800)
 assert.match(await box.innerText(),/外部客户端/)
 await answer(2,'codex')
 const local=await download()
 for(const part of ['本机千问','无外部模型费','合成答案丙','合成答案甲',full])assert.ok(local.includes(part))

 // With two possible recipients, previewing a draft doesn't decide its destination.
 await tap('所有对照')
 await probe('codex','claude','qwen')
 await draft('codex','算一算小树的数量')
 await answer(1,'codex')
 assert.equal(await second.inputValue(),'')
 assert.equal(await second.locator('option[value=codex]').count(),0)
 assert.ok(await button('预览第二次发送').isDisabled())
 await second.selectOption('claude')
 await preview(2,'claude')
 await tap('返回')
 assert.equal(await second.inputValue(),'claude')
 await tap('所有对照')
 const tree=history('算一算小树的数量')
 assert.doesNotMatch(await tree.innerText(),/Claude CLI|本机千问/)
 await tree.click()
 await second.selectOption('qwen')
 failNext='qwen'
 await answer(2,'qwen')
 await probe('codex','claude')
 assert.equal(await second.inputValue(),'qwen')
 assert.ok(await button('预览第二次发送').isDisabled())
 assert.equal(calls.length,6)
 await probe('codex','claude','qwen')
 await answer(2,'qwen')
 assert.equal(calls.at(-1).prompt,calls.at(-2).prompt)
 await tap('以往尝试')
 await button('需处理').waitFor()
 await tap('所有对照')
 assert.match(await tree.innerText(),/本机千问 已答题/)
 assert.doesNotMatch(await tree.innerText(),/Claude CLI/)

 // A longer prompt may go to two explicitly selected external clients.
 await draft('claude','算一算石头的数量',over)
 await answer(1,'claude')
 await second.selectOption('qwen')
 assert.match(await box.innerText(),/本机千问装不下完整试题/)
 assert.ok(await button('预览第二次发送').isDisabled())
 await second.selectOption('codex')
 await answer(2,'codex')
 assert.ok(calls.at(-1).prompt.includes(over))

 // Two remaining directions, including a now-offline first channel.
 await tap('所有对照')
 await probe('claude','qwen')
 await draft('claude','合成练习五')
 await answer(1,'claude')
 await probe('qwen')
 await answer(2,'qwen')
 await tap('所有对照')
 await probe('codex','claude','qwen')
 await draft('qwen','合成练习六')
 await answer(1,'qwen')
 await second.selectOption('claude')
 await answer(2,'claude')
 assert.equal(calls.length,13)
 assert.equal(app.engine.getState().calls,calls.length)
 assert.deepEqual(errors,[])
 console.log('通过 · 三条通道六种顺序，逐次确认、同题同文、超长拦截、离线保留、失败重试、限次、导出')
}finally{await browser.close();app?.close();rmSync(folder,{recursive:true,force:true})}
