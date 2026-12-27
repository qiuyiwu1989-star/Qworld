import {chromium,webkit} from 'playwright-core'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync,readFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {serve} from '../server.mjs'
import {createLibrary} from '../src/library/index.js'
const isWebkit=process.env.BROWSER==='webkit'
const browser=await (isWebkit?webkit:chromium).launch(isWebkit?{}:{executablePath:process.env.CHROMIUM_PATH})
const folder=mkdtempSync(join(tmpdir(),'island-contrast-')),prompts=[],errors=[]
let app
try{
 const providers=[{name:'codex',ready:true,reason:'测试通道甲'},{name:'claude',ready:false,reason:'测试通道乙'}]
 app=await serve({folder,port:0,history:{at:'',items:[]},library:createLibrary([]),providers,
  model:async(name,prompt)=>{prompts.push(prompt);return {text:name==='codex'?'合成答案甲':'合成答案乙',usage:{input:75,output:10}}}})
 const p=await browser.newPage({viewport:{width:375,height:812}})
 p.setDefaultTimeout(9400)
 p.on('pageerror',e=>errors.push(e.message))
 p.on('request',r=>{if(!r.url().startsWith(app.origin+'/')&&!/^(blob|data):/.test(r.url()))errors.push('外部请求')})
 await p.addInitScript(()=>{const g=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(t,...a){return t.includes('webgl')?null:g.call(this,t,...a)}})
 await p.goto(app.origin+'/#'+app.key)
 const box=p.locator('#sheet'),button=text=>box.getByText(text,{exact:true}).first(),tap=t=>button(t).click()
 const open=async()=>{await p.locator('#more').click();await tap('同题对照')}
 await open();await tap('填入书架练习题')
 assert.ok(await button('预览第一次发送').isDisabled())
 providers[1].ready=true
 await tap('重新核对登录')
 await tap('预览第一次发送')
 assert.equal(prompts.length,0)
 await tap('发给 Codex CLI 一次')
 await button('合成答案甲').waitFor()
 assert.equal(prompts.length,1)
 await p.reload();await open()
 await box.locator('button').filter({hasText:'书架上原有'}).first().click()
 await tap('预览第二次发送')
 await button('发给 Claude CLI 一次').waitFor()
 assert.ok(!(await box.innerText()).includes('合成答案甲'))
 assert.equal(prompts.length,1)
 await tap('发给 Claude CLI 一次')
 await button('合成答案乙').waitFor()
 assert.equal(prompts.length,2);assert.equal(prompts[0],prompts[1])
 assert.ok(await box.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
 await box.locator('textarea').fill('我会去书架核对')
 const dl=p.waitForEvent('download')
 await tap('下载这组对照')
 const md=readFileSync(await(await dl).path(),'utf8')
 for(const part of ['我会去书架核对','合成答案甲','合成答案乙','费用未报告'])assert.ok(md.includes(part))
 assert.ok(!JSON.stringify(app.engine.getState()).includes('我会去书架核对'))
 assert.equal(app.engine.getState().calls,2)
 assert.deepEqual(errors,[])
 console.log('通过 · 不足两条不发送，分别确认、重开继续、同题同文、不带上一答、单独导出')
}finally{await browser.close();app?.close();rmSync(folder,{recursive:true,force:true})}
