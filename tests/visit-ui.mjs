import assert from 'node:assert/strict'
import {chromium,webkit} from 'playwright-core'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {serve} from '../server.mjs'
import {createLibrary} from '../src/library/index.js'
const use=process.env.BROWSER==='webkit'?webkit:chromium
const browser=await use.launch(use===webkit?{}:{executablePath:process.env.CHROMIUM_PATH,args:['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']})
const folder=mkdtempSync(join(tmpdir(),'island-visit-')),errors=[]
let app
try{
 app=await serve({port:0,folder,library:createLibrary([]),history:{items:[],at:''},providers:[]})
 app.engine.action('memory',{scope:'personal',text:'虚构秘密只给岛主'})
 const state=structuredClone(app.store.state)
 const ctx=await browser.newContext({viewport:{width:1230,height:800}})
 ctx.on('page',p=>{p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(15000)})
 ctx.on('request',r=>{if(!/^http:\/\/127\.0\.0\.1:\d+\/|^blob:|^data:/.test(r.url()))errors.push('站外请求')})
 const owner=await ctx.newPage()
 await owner.addInitScript(()=>{
  const get=HTMLCanvasElement.prototype.getContext
  HTMLCanvasElement.prototype.getContext=function(kind,...opt){return kind.includes('webgl')?null:get.call(this,kind,...opt)}
 })
 await owner.goto(app.origin+'/#'+app.key)
 const b=owner.locator('#sheet'),tap=n=>b.getByText(n,{exact:true}).first().click()
 await owner.locator('#more').click()
 await tap('码头与邻岛');await tap('打开参观窗口')
 async function windowFor(place){
  await b.locator('select').selectOption(place)
  await tap('创建 15 分钟参观入口')
  const link=b.locator('a').filter({hasText:'打开一次性参观窗口'})
  const address=await link.getAttribute('href')
  const target=new URL(address)
  assert.notEqual(target.origin,app.origin)
  const open=ctx.waitForEvent('page')
  await link.click()
  const guest=await open
  await guest.locator('nav button').first().waitFor({timeout:38000})
  assert.equal(await guest.locator('nav button').count(),3)
  assert.equal(guest.url(),target.origin+'/')
  assert.equal(await guest.evaluate(()=>window.opener===null),true)
  assert.equal(await guest.evaluate(()=>localStorage.length),0)
  assert.ok(!(await guest.content()).includes('虚构秘密只给岛主'))
  assert.ok(!(await guest.content()).includes(app.key))
  assert.ok(await guest.locator('canvas').isVisible())
  await guest.locator('#time').click()
  return guest
 }
 const visitor=await windowFor('memories')
 await visitor.getByText('琥珀记忆树',{exact:true}).click()
 await visitor.locator('#message').filter({hasText:'记住'}).waitFor()
 if(process.env.TAKE_VISIT)await visitor.screenshot({path:'local/visit-room.png'})
 await tap('刷新状态');await b.getByText('已进入').waitFor()
 await tap('立即结束参观')
 await visitor.locator('section').filter({hasText:'参观已结束'}).waitFor()
 await visitor.close()
 const next=await windowFor('reading')
 await next.setViewportSize({width:375,height:812})
 await next.getByText('读书会',{exact:true}).click()
 await next.locator('#message').filter({hasText:'证据'}).waitFor()
 await next.locator('#exit').click()
 await next.locator('section').filter({hasText:'参观已结束'}).waitFor()
 await next.close()
 await tap('刷新状态');await b.locator('select').waitFor()
 assert.deepEqual(app.store.state,state)
 assert.deepEqual(errors,[])
 console.log('通过 · 来访者与岛主在不同来源，手帐无变化，客人可逛、看景点及切昼夜，双方均能结束')
}finally{app?.close();await browser.close();rmSync(folder,{recursive:true,force:true})}
