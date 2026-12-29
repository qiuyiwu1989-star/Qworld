import {chromium} from 'playwright-core'
import fs from 'node:fs'
import path from 'node:path'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {tmpdir} from 'node:os'
import {pathToFileURL} from 'node:url'
import {serve} from '../server.mjs'
import {createLibrary} from '../src/library/index.js'
process.umask(0o077)
const root=fs.mkdtempSync(path.join(tmpdir(),'relay-qa-'))
const file=name=>path.join(root,name)
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH})
const app=await serve({port:0,folder:file('desktop'),history:{at:'',items:[]},library:createLibrary([]),providers:[]})
const page=await browser.newPage({viewport:{width:375,height:812},hasTouch:true})
const box=page.locator('#sheet'),active=key=>page.locator('#panel[data-page="'+key+'"]').waitFor()
const tap=text=>box.getByText(text,{exact:true}).first().click()
const visible=text=>box.getByText(text,{exact:true}).first().waitFor()
const input=name=>box.locator('input[type=file]').setInputFiles(file(name))
const read=name=>JSON.parse(fs.readFileSync(file(name)))
const download=async(text,name)=>{
 const dl=page.waitForEvent('download')
 await tap(text);await (await dl).saveAs(file(name))
}
const failures=[]
page.on('pageerror',e=>failures.push(e.message))
page.on('dialog',d=>d.accept())
page.setDefaultTimeout(6500)
try{
 await page.addInitScript(()=>{const get=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(type,...args){return type.startsWith('webgl')?null:get.call(this,type,...args)}})
 await page.goto(app.origin+'/#'+app.key)
 await page.locator('#flat').waitFor()
 await page.locator('#people').click();await tap('设备接力');await tap('登记设备')
 await download('下载设备工具','kit.zip')
 const list=execFileSync('unzip',['-Z1',file('kit.zip')],{encoding:'utf8'}).trim().split('\n')
 assert.ok(list.includes('cli.mjs')&&list.includes('wire.mjs')&&list.every(x=>/^(?:cli\.mjs|wire\.mjs|README\.md)$/.test(x)))
 execFileSync('unzip',['-q',file('kit.zip'),'-d',file('kit')])
 const {runCli}=await import(pathToFileURL(file('kit/cli.mjs')))
 const {stamp}=await import(pathToFileURL(file('kit/wire.mjs')))
 const cli=async(args,ask)=>runCli([args[0],file('identity'),...args.slice(1)],{write:()=>{},ask})
 await cli(['init','练习电脑',file('card.json')])
 const card=read('card.json')
 await input('identity/identity.json')
 await page.locator('#toast').filter({hasText:'私钥文件'}).waitFor()
 await input('card.json');await visible('确认登记')
 await box.locator('select').selectOption('fande')
 await box.locator('textarea').fill(card.fingerprint)
 await tap('确认登记');await tap('出一份试题')
 const fields=['两版清单有哪些不同？','原版，水、风。修改版，水、树。','分别说出增加和去掉的内容。']
 async function evidence(role='fande'){
  const reply=await fetch(app.origin+'/api/role-evidence?role='+role,{headers:{'x-isle-key':app.key}})
  assert.equal(reply.status,200)
  const info=await reply.json()
  for(const privateData of [...fields,card.fingerprint,'增加树，去掉风，保留水。'])assert.ok(!JSON.stringify(info).includes(privateData))
  return info
 }
 assert.deepEqual((await evidence()).active,['练习电脑'])
 assert.equal((await evidence('claude')).active.length,0)
 for(const [i,value] of fields.entries())await box.locator('textarea').nth(i).fill(value)
 await tap('预览接力单');await active('issueCheck')
 await download('确认并下载','task.json')
 await active('ticket')
 assert.equal(await box.evaluate(el=>el.scrollWidth-el.clientWidth),0)
 const packet=read('task.json')
 assert.ok(!JSON.stringify(packet).includes(app.key))
 const ask=async()=>stamp(packet).slice(-8)
 await cli(['claim',file('task.json'),file('claim.json')],ask)
 await input('claim.json');await tap('收存回执');await active('ticket')
 await page.locator('#title').filter({hasText:'已签收'}).waitFor()
 assert.equal((await evidence()).receipts[0].state,'claimed')
 fs.writeFileSync(file('answer.txt'),'增加树，去掉风，保留水。')
 await cli(['deliver',file('task.json'),file('answer.txt'),file('result.json')],ask)
 await input('result.json');await tap('收存回执');await active('ticket');await visible('增加树，去掉风，保留水。')
 assert.equal((await evidence()).receipts[0].state,'delivered')
 assert.equal((await evidence('claude')).count,0)
 await tap('所有签收记录')
 await box.locator('summary').first().click();await tap('解除设备')
 await box.getByText(/练习电脑.*已解除/).first().waitFor()
 const summary=await evidence()
 assert.equal(summary.active.length,0)
 assert.equal(summary.retired,1)
 assert.equal(summary.receipts[0].revoked,true)
 await page.locator('#close').click()
 await page.locator('#people').click()
 await tap('大家在忙什么');await tap('找伙伴')
 await tap('范德 · 知识整理');await tap('核对设备签收');await active('evidence')
 await visible('练习电脑 · 已交回')
 assert.ok(!(await box.innerText()).includes(fields[0]))
 await tap('练习电脑 · 已交回');await active('ticket')
 await visible('增加树，去掉风，保留水。')
 assert.equal(app.store.state.jobs.length,0)
 assert.equal(app.store.state.usage.length,0)
 assert.deepEqual(failures,[])
 console.log('通过 · 手机登记、过滤私钥、下载便携工具、核验领取与交回、收存、解除，未影响手帐与模型额度。')
}catch(e){
 console.error('演练停在',await page.locator('#panel').getAttribute('data-page'),await page.locator('#toast').textContent())
 throw e
}finally{await browser.close();app.close();fs.rmSync(root,{recursive:true,force:true})}
