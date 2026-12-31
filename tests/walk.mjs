// Exercises the built client and real HTTP persistence. All calls use an isolated
// directory, a synthetic handoff history and stub text clients, never live accounts.
import {chromium,webkit} from 'playwright-core'
import fs from 'node:fs'
import path from 'node:path'
import assert from 'node:assert/strict'
import {tmpdir} from 'node:os'
import {setTimeout as wait} from 'node:timers/promises'
import {serve} from '../server.mjs'
import {validate} from '../src/runtime/store.js'

process.umask(0o077)
const engine=process.env.BROWSER==='webkit'?webkit:chromium
const browser=await engine.launch({executablePath:process.env.BROWSER==='webkit'?process.env.WEBKIT_PATH:process.env.CHROMIUM_PATH,
 args:engine===chromium?['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']:[]})
const folder=fs.mkdtempSync(path.join(tmpdir(),'island-ui-')),errors=[],prompts=[]
const history={at:'2026-12-27',items:[{id:'test1',date:'2026-12-10',from:'hermes',to:'codex-m5',by:'hermes',topic:'合成万花筒讨论',last:'2026-12-11',state:'done'}]}
const setup={port:0,folder,history,providers:[{name:'codex',ready:true,installed:true,reason:'合成通道'},{name:'claude',ready:false,installed:true,reason:'模拟离线'}],
 model:async(name,prompt,signal)=>{
  prompts.push(prompt)
  if(prompt.includes('长耗时测试'))await new Promise(r=>signal.addEventListener('abort',r,{once:true}))
  return {text:'合成答案 '+prompts.length+'。建议先观察不同角度。',usage:{input:67,output:9}}
 }}
let app,pg,box
const state=()=>app.engine.getState()
const tap=async n=>box.getByText(n,{exact:true}).first().click()
const shown=async(n,timeout=7500)=>box.getByText(n,{exact:true}).first().waitFor({timeout})
const view=async page=>pg.locator('#panel[data-page="'+page+'"]').waitFor()
const press=id=>pg.locator('#'+id).click()
const take=async label=>{
 const name=process.env.SNAPSHOTS
 if(!name)return
 fs.mkdirSync('local/'+name,{recursive:true})
 await pg.waitForTimeout(380)
 await pg.screenshot({path:'local/'+name+'/'+label+'.png',animations:'disabled'})
}
async function until(predicate,timeout=5000){
 const start=Date.now()
 while(Date.now()-start<timeout){if(predicate(state()))return;await wait(30)}
 throw Error('本地状态未按预期更新')
}
async function checkWidth(){
 const {extra,over}=await pg.evaluate(()=>{
  const s=document.querySelector('#sheet')
  return {extra:s.scrollWidth-s.clientWidth,over:document.body.scrollWidth-innerWidth}
 })
 assert.ok(extra<=2&&over<=2,'页面出现横向溢出 '+[extra,over])
}
async function launch(width,height,flat=true){
 const context=await browser.newContext({viewport:{width,height},hasTouch:width<600,acceptDownloads:true})
 pg=await context.newPage()
 pg.setDefaultTimeout(9000)
 pg.on('pageerror',e=>errors.push(e.message))
 pg.on('dialog',d=>d.accept())
 pg.on('request',r=>{if(!r.url().startsWith(app.origin+'/')&&!r.url().startsWith('blob:')&&!r.url().startsWith('data:'))errors.push('出现站外请求')})
 if(flat)await pg.addInitScript(()=>{
  const get=HTMLCanvasElement.prototype.getContext
  HTMLCanvasElement.prototype.getContext=function(kind,...args){return kind.startsWith('webgl')?null:get.call(this,kind,...args)}
 })
 const post=await fetch(app.origin+'/api/launch',{method:'POST',headers:{origin:app.origin,'x-isle-key':app.key,'content-type':'application/json'},body:'{}'})
 const {ticket}=await post.json()
 await pg.goto(app.origin+'/#join='+ticket)
 await pg.locator('#start').waitFor({state:'hidden',timeout:30000})
 assert.equal(pg.url(),app.origin+'/')
 await pg.locator(flat?'#flat':'#labels .person').first().waitFor()
 box=pg.locator('#sheet')
 const used=await fetch(app.origin+'/api/pair',{method:'POST',headers:{origin:app.origin,'x-isle-key':ticket}})
 assert.equal(used.status,401)
}
async function localJob(){
 await press('compose');await view('compose');await tap('自己安排分工与细节');await tap('填入示例')
 await tap('核对本机委托');await shown('演练委托');await tap('转为正式委托');await shown('正式委托');await shown('开始处理')
 assert.equal(state().jobs.length,0)
 await tap('开始处理');await shown('由你验收');await checkWidth()
 const j=state().jobs[0]
 assert.equal(j.owner,'fande');assert.equal(j.versions[0].steps.length,2)
 assert.ok(j.versions[0].sources.every(s=>s.url.startsWith('https://')))
 await take('mobile-job')
 const body=box.locator('.folio .copy')
 assert.equal(await body.textContent(),j.versions[0].output)
 const excerpt=await body.evaluate(node=>{
  const range=document.createRange()
  range.setStart(node.firstChild,0);range.setEnd(node.firstChild,6)
  const selection=window.getSelection()
  selection.removeAllRanges();selection.addRange(range)
  return selection.toString()
 })
 await tap('引用选中的原文')
 assert.equal(await box.getByLabel('对这份稿子的意见').inputValue(),'「'+excerpt+'」\n')
 await box.locator('textarea').last().fill('请找其他例子')
 await tap('退回修改');await shown('调整后重新交付')
 await tap('调整后重新交付');await view('compose')
 await box.locator('textarea').first().fill('创造力')
 await box.locator('textarea').last().fill('创造力')
 await tap('核对本机委托');await tap('开始处理');await shown('采纳并展出')
 await tap('第 1 稿');await shown('回到最新稿')
 assert.equal(await box.getByText('请外援评审',{exact:true}).count(),0)
 await tap('回到最新稿');await tap('标为重要');await shown('重要委托')
 await box.locator('textarea').last().fill('合成核对，已查看第二稿来源')
 await tap('采纳并展出');await shown('保存复盘')
 assert.equal(state().jobs[0].versions.length,2)
 assert.equal(state().jobs[0].status,'accepted')
 await box.locator('textarea').last().fill('练习时将材料与观点分开')
 await tap('保存复盘')
 await until(s=>s.jobs[0].reflection)
 await tap('复验判断');await view('retest')
 await box.locator('textarea').nth(0).fill('新问题与原问题的差别？')
 await box.locator('textarea').nth(1).fill('先比较对象')
 await tap('保留初答，打开旧稿')
 for(const [i,v] of ['另一个反例','现在的判断','背景很重要'].entries())await box.locator('textarea').nth(i).fill(v)
 await tap('保存这次复验');await shown('判断复验 · 1')
 const dl=pg.waitForEvent('download');await tap('导出所有版本')
 const path=await (await dl).path(),md=fs.readFileSync(path,'utf8')
 assert.match(md,/第 1 稿/);assert.match(md,/第 2 稿/);assert.match(md,/另一个反例/)
 assert.doesNotMatch(md,/合成万花筒/)
 await tap('选作记忆');await view('memoryForm');await tap('保存记忆');await view('memory')
 await until(s=>s.memories.length===1)
 console.log('通过 · 无三维手机委托、退回、两稿、本人验收、复验、记忆与隔离导出')
}
async function life(){
 await press('close');await press('library');await view('library')
 await box.locator('input').first().fill('提问')
 await pg.waitForTimeout(450);await checkWidth()
 await box.locator('.results .line').first().click();await shown('加入收藏')
 await tap('加入收藏');await shown('取消收藏')
 await tap('交给范德核对');await tap('核对本机委托');await shown('开始处理')
 assert.equal(state().jobs.length,1)
 await press('close');await press('home');await tap('换布置')
 await tap('海湾蓝');await until(s=>s.settings.decor==='ocean')
 await tap('种一盆');await shown('窗边花盆 · 1 / 8')
 await tap('种一盆');await shown('窗边花盆 · 2 / 8')
 await tap('撤销上一步');await shown('窗边花盆 · 1 / 8')
 await box.locator('textarea').fill('今天只试合成材料')
 await tap('写进手帐');await until(s=>s.settings.desk==='今天只试合成材料')
 await press('close');await press('more')
 await tap('交接档案馆');await view('history')
 await box.locator('input').first().fill('test1')
 assert.match(await box.innerText(),/万花筒/)
 await press('back');await tap('我的里程碑');await shown('我的判断');await checkWidth()
 await tap('回顾');await shown('采纳 1 项，主动使用 1 天');await take('mobile-progress')
 await press('back');await tap('验收题库');await shown('复现');await checkWidth()
 await press('close');await press('settings');await tap('备份与恢复')
 const backup=pg.waitForEvent('download')
 await tap('下载本机存档');const file=await (await backup).path()
 const data=JSON.parse(fs.readFileSync(file))
 assert.equal(data.state.jobs.length,1);assert.ok(!JSON.stringify(data).includes(app.key))
 await press('back');await tap('只存收件箱');await until(s=>s.settings.quiet)
 await tap('备份与恢复')
 const picker=box.locator('input[type=file]')
 await picker.setInputFiles({name:'bad.json',mimeType:'application/json',buffer:Buffer.from('{"format":"bad"}')})
 await pg.locator('#toast').filter({hasText:'校验失败'}).waitFor()
 assert.equal(state().settings.quiet,true)
 await picker.setInputFiles(file);await shown('确认恢复');await tap('确认恢复')
 await shown('恢复接单')
 assert.equal(state().settings.quiet,false);assert.ok(state().settings.paused)
 await tap('备份与恢复');await tap('预览上次恢复前的存档');await shown('确认恢复');await tap('确认恢复')
 await shown('恢复接单');assert.equal(state().settings.quiet,true)
 await tap('恢复接单');await shown('暂停接单')
 await pg.reload();await pg.locator('#flat').waitFor()
 assert.equal(state().settings.plants,1);assert.equal(state().settings.pins.length,1)
 console.log('通过 · 正文检索与收藏、试装与撤销、历史查询、里程碑、备份、损坏拦截及恢复再撤销')
}
async function teamwork(){
 await press('people');await tap('登记新岗位');await view('guests')
 await box.locator('input').first().fill('榆')
 await box.locator('input').nth(1).fill('合成测试岗')
 await box.locator('textarea').fill('提供一项可核对的合成结果')
 await tap('登记为候选');await tap('试做一份')
 await box.locator('textarea').first().fill('核验试题')
 await tap('预览发送文字');await tap('确认发送 1 次');await shown('采纳试做')
 assert.equal(state().jobs[0].trial,true)
 await tap('采纳试做');await shown('保存复盘')
 await tap('确认转正');await shown('查看转正依据')
 const guest=state().guests[0]
 assert.equal(guest.qualification.job,state().jobs[0].id)
 await tap('加入小队');await shown('移出小队')
 assert.ok(state().settings.team.includes(guest.id))
 await tap('以此岗位新建项目')
 await view('projectEdit')
 assert.equal(await box.locator('select').first().inputValue(),guest.id)
 await press('back')
 await tap('我的小队');await shown('榆 · 合成测试岗')
 await tap('发起一份委托')
 await view('compose')
 assert.ok((await box.locator('select').first().inputValue())!=='local')
 await press('close');await press('people');await tap('登记新岗位');await shown('在岗')
 await tap('停用');await shown('停用')
 await until(s=>s.guests[0].status==='retired')
 assert.ok(!state().settings.team.includes(guest.id))
 await press('close');await press('tasks');await tap('开圆桌');await view('meet')
 const draft=box.locator('textarea')
 await draft.first().fill('如何判断是否学会观察？')
 await draft.nth(1).fill('绝不发送的独立初判甲')
 await tap('预览发送文字');await shown('确认发送 3 次')
 assert.ok(!(await box.innerText()).includes('绝不发送'))
 const before=prompts.length
 await tap('确认发送 3 次');await shown('采纳并展出')
 assert.equal(prompts.length-before,3);assert.ok(prompts.every(v=>!v.includes('绝不发送的独立初判甲')))
 assert.equal(state().jobs[0].versions[0].steps.length,3)
 await tap('转成下一份委托');await view('followup');await box.getByText(/^带上 .+ 的发言/).first().click()
 await tap('拟下一单');await view('compose')
 assert.equal(prompts.length-before,3)
 await press('close');await press('people');await tap('范德 · 知识整理');await tap('交办 · 找资料')
 await shown('想请范德做什么？')
 await box.getByLabel('给伙伴的口信').fill('Claude，写一句开场白')
 await tap('看分工');await shown('这句话和当前人选有冲突。请改一下称呼，或手动指定分工。')
 await box.getByLabel('给伙伴的口信').fill('帮我找关于自主提问的资料')
 await tap('看分工');await shown('交给 范德');await shown('自主提问')
 await tap('返回修改');await press('back');await tap('聊一聊')
 await box.locator('textarea').fill('长耗时测试');await tap('预览并发送');await tap('确认发送 1 次')
 await shown('停止');await until(s=>s.jobs[0].status==='running')
 await tap('停止');await until(s=>s.jobs[0].status==='cancelled')
 await wait(60);assert.ok(!state().jobs[0].versions[0].output)
 await press('close');await press('news');await tap('标记为已读');await until(s=>s.read.length>0)
 console.log('通过 · 候选、试岗、转正、停用、三人圆桌、初判保密、单独带走一份发言、对话中止和已读')
}
try{
 app=await serve(setup)
 await launch(375,812)
 await localJob();await life();await teamwork()
 validate(state())
 await pg.context().close()
 const count=state().jobs.length;app.close();app=await serve(setup)
 assert.equal(state().jobs.length,count)
 await launch(1180,800)
 await press('tasks');await tap('成果展')
 assert.ok(state().jobs.some(j=>j.title==='创造力'&&j.important&&j.retests.length===1))
 await shown('创造力');await checkWidth()
 await take('exhibit')
 const card=box.locator('.exhibit').filter({hasText:'创造力'}).first()
 const {output,sources}=state().jobs.find(j=>j.title==='创造力').versions.at(-1)
 assert.ok((await card.locator('.excerpt').textContent()).includes(sources[0].excerpt.slice(0,24)))
 await card.click();await view('detail')
 assert.equal(await box.locator('.folio .copy').textContent(),output)
 assert.deepEqual(errors,[])
 console.log('通过 · 重启恢复，桌面重开成果展，不计试岗，共 '+count+' 份合成记录。未调用真实模型。')
}catch(e){
 console.error('演练停在',await pg?.locator('#panel').getAttribute('data-page').catch(()=>''),await pg?.locator('#toast').innerText({timeout:350}).catch(()=>''), (await box?.innerText({timeout:300}).catch(()=>''))?.slice(-180))
 throw e
}finally{
 app?.close();await browser.close();fs.rmSync(folder,{recursive:true,force:true})
}
