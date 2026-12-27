// No network browsing or live clients. Inputs are the user's audited public catalog,
 // with a separate disposable local journal. Check links without following them.
import assert from 'node:assert/strict'
import {webkit,chromium} from 'playwright-core'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {mkdtempSync,rmSync,readFileSync} from 'node:fs'
import {serve} from '../server.mjs'
const browser=await (process.env.BROWSER==='webkit'?webkit:chromium).launch(process.env.BROWSER==='webkit'?{}:{executablePath:process.env.CHROMIUM_PATH})
const folder=mkdtempSync(join(tmpdir(),'island-shelf-'))
const errors=[]
let app
try{
 app=await serve({port:0,folder,history:{items:[]},providers:[{name:'codex',ready:true}],model:async()=>{errors.push('未授权的调用');throw Error()}})
 const p=await browser.newPage({viewport:{width:375,height:812},hasTouch:true})
 p.on('pageerror',e=>errors.push(e.message))
 p.on('request',r=>{if(!r.url().startsWith(app.origin+'/')&&!/^(blob|data):/.test(r.url()))errors.push('出现外网请求')})
 p.setDefaultTimeout(7000)
 await p.addInitScript(()=>{
  const call=HTMLCanvasElement.prototype.getContext
  HTMLCanvasElement.prototype.getContext=function(kind,...a){return kind.includes('webgl')?null:call.call(this,kind,...a)}
 })
 await p.goto(app.origin+'/#'+app.key)
 await p.locator('#flat').waitFor()
 const box=p.locator('#sheet'),tap=name=>box.getByText(name,{exact:true}).first().click()
 const press=id=>p.locator('#'+id).click()
 const page=key=>p.locator('#panel[data-page="'+key+'"]').waitFor()
 const get=async(path)=>(await fetch(app.origin+'/api/'+path,{headers:{'x-isle-key':app.key}})).json()
 const rows=await get('shelves'),details=JSON.parse(readFileSync('local/library-links.json'))
 const selected=rows.filter(x=>['演讲','产品','幻灯'].includes(x.kind))
 assert.equal(selected.length,57)
 for(const r of selected){
  const response=await get('card?id='+encodeURIComponent(r.id))
  assert.deepEqual(response.work,details.works.find(w=>w.id===r.id))
  assert.equal(response.work.verified,true)
  assert.ok(response.work.preview)
  assert.equal(new URL(response.work.detailUrl).origin,'https://qiuyiwu.com')
 }
 for(const kind of ['演讲','产品','幻灯']){
  await press('library')
  await tap(kind)
  const target=box.locator('.results button.line').filter({hasText:kind}).first()
  await target.waitFor()
  const name=await target.locator('b').innerText()
  await target.click()
  await page('read')
  await box.getByText(/已核对 · /).waitFor()
  const r=selected.find(x=>x.title===name&&x.kind===kind)
  assert.ok(r)
  const {work}=await get('card?id='+encodeURIComponent(r.id))
  const hrefs=await box.locator('a').evaluateAll(links=>links.map(x=>x.href))
  assert.ok(hrefs.includes(work.detailUrl))
  assert.equal(await box.evaluate(n=>n.scrollWidth-n.clientWidth),0)
  if(process.env.TAKE_SHELF)await p.screenshot({path:'local/shelf-'+kind+'.png'})
  await tap('带上圆桌')
  await page('meet')
  await box.getByText(/书架与已选出处 · 1/).waitFor()
  await tap('预览发送文字')
  await page('preview')
  assert.ok((await box.textContent()).includes(work.pageTitle))
  await press('close')
 }
 const {id}=app.engine.action('project',{action:'create',name:'临时教学计划',goal:'一次项目内观察',lead:'fande',team:['fande','kimi-code']})
 await p.reload();await p.locator('#flat').waitFor()
 const open=async()=>{
  await press('tasks');await tap('项目夹');await tap('临时教学计划');await page('project')
 }
 await open()
 await tap('项目记忆 · 0')
 await tap('记一条项目经验')
 await box.locator('textarea').first().fill('只在这里试用的观察')
 await tap('保存记忆')
 await page('memory')
 const state=()=>app.engine.getState()
 assert.equal(state().memories[0].folder,id)
 await press('close');await open()
 await tap('开项目圆桌')
 await box.locator('textarea').first().fill('哪一条观察需要复验？')
 await tap('本次引用的记忆 · 0')
 await tap('只在这里试用的观察')
 await tap('预览发送文字')
 await page('preview')
 assert.ok((await box.textContent()).includes('只在这里试用的观察'))
 await press('close')
 await press('tasks')
 await tap('开圆桌')
 assert.equal(await box.getByText(/本次引用的记忆/).count(),0)
 assert.equal(state().jobs.length,0)
 assert.equal(state().usage.length,0)
 assert.deepEqual(errors,[])
 console.log('通过 · 57 条逐份比对，三种预览和同源入口、选入圆桌，项目记忆手动勾选与跨项目隔离，全程零外发')
}finally{
 app?.close()
 await browser.close()
 rmSync(folder,{recursive:true,force:true})
}
