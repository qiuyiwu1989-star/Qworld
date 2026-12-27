import {chromium,webkit} from 'playwright-core'
import {serve} from '../server.mjs'
import {createLibrary} from '../src/library/index.js'
import {mkdtempSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import assert from 'node:assert/strict'
process.umask(0o077)
const isWebkit=process.env.BROWSER==='webkit'
const browser=await (isWebkit?webkit:chromium).launch(isWebkit?{}:{executablePath:process.env.CHROMIUM_PATH})
const folder=mkdtempSync(join(tmpdir(),'yi-audio-'))
const app=await serve({port:0,folder,providers:[],library:createLibrary([]),history:{at:'',items:[]}})
try{
 const pg=await browser.newPage({viewport:{width:980,height:700}})
 pg.setDefaultTimeout(15000)
 const errors=[],external=[]
 pg.on('pageerror',e=>errors.push(e.message))
 pg.on('request',req=>{if(!req.url().startsWith(app.origin)&&!req.url().startsWith('blob:'))external.push(req.url().split(':')[0])})
 await pg.addInitScript(()=>{
  const old=HTMLCanvasElement.prototype.getContext
  HTMLCanvasElement.prototype.getContext=function(t,...args){return t.includes('webgl')?null:old.call(this,t,...args)}
  window.activeMedia=new Set()
  const play=HTMLMediaElement.prototype.play
  HTMLMediaElement.prototype.play=function(){this.muted=true;window.activeMedia.add(this);return play.call(this)}
  let hidden=false
  Object.defineProperty(document,'hidden',{get(){return hidden}})
  window.checkTab=v=>{hidden=v;document.dispatchEvent(new Event('visibilitychange'))}
 })
 await pg.goto(app.origin+'/#'+app.key)
 const tap=text=>pg.locator('#sheet').getByText(text,{exact:true}).first().click()
 await pg.locator('#settings').click();await tap('声音和朗读')
 assert.equal(await pg.evaluate(()=>activeMedia.size),0)
 await tap('播放岛上声音')
 await pg.waitForFunction(()=>activeMedia.size===2&&Array.from(activeMedia).every(a=>a.currentTime>.08&&!a.paused))
 await pg.evaluate(()=>checkTab(true))
 assert.equal(await pg.evaluate(()=>Array.from(activeMedia).every(a=>a.paused)),true)
 await pg.evaluate(()=>checkTab(false))
 await pg.waitForFunction(()=>Array.from(activeMedia).every(a=>!a.paused))
 await tap('全部静音')
 await pg.waitForFunction(()=>Array.from(activeMedia).every(a=>a.paused))
 assert.equal(app.store.state.settings.sound+app.store.state.settings.music,0)
 if(process.platform==='darwin'){
  await tap('试听系统声音');await tap('开始朗读')
  await pg.waitForFunction(()=>Array.from(activeMedia).some(a=>a.src.startsWith('blob:')&&a.currentTime>.05&&!a.paused))
  await tap('停止朗读')
  assert.equal(await pg.evaluate(()=>Array.from(activeMedia).every(a=>a.paused)),true)
 }
 assert.deepEqual(errors,[]);assert.deepEqual(external,[])
 assert.equal(app.store.state.usage.length,0)
 console.log('通过 · 默认安静、双轨可解码、切后台暂停、返回继续、全静音、本机中文朗读与中止。测试播放器自身静音，无站外请求。')
}finally{await browser.close();app.close();rmSync(folder,{force:true,recursive:true})}
