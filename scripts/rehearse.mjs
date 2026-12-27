// Opt in with npm run rehearse. Real offline model, private browser context,
// synthetic questions and an empty throwaway ledger. No external clients.
import {serve} from '../server.mjs'
import {generate,localProbe,stopQwen} from '../src/bridge/qwen.js'
import fs from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'
import {setTimeout as wait} from 'node:timers/promises'

process.umask(0o077)
process.chdir(fileURLToPath(new URL('../',import.meta.url)))
const film=process.argv[2]==='--film'
assert.ok(process.argv.length===(film?3:2),'用法为 npm run rehearse，录制请加 -- --film')
assert.ok(localProbe().ready&&fs.existsSync('local/library.json')&&fs.existsSync('dist/index.html'),'请先准备本机千问、公开书架和构建结果')
if(fs.existsSync('local/webkit'))process.env.PLAYWRIGHT_BROWSERS_PATH??=path.resolve('local/webkit')
const {webkit}=await import('playwright-core')
const output=film?fs.mkdtempSync(path.join('local','演练实录-')):null
const journey=fs.mkdtempSync(path.resolve('local','rehearsal-'))
let app,browser,ctx,pg,video,passed=false
const events=[],errors=[]
const viewport={width:1384,height:888}
const zero=Date.now()
function mark(label){
 const seconds=Math.round((Date.now()-zero)/10)/100
 console.log(label,seconds)
 events.push([seconds,label])
}
try{
 browser=await webkit.launch()
 app=await serve({port:0,folder:journey,history:{at:'',items:[]},providers:[localProbe()],islandModel:generate,model:()=>{throw Error('不允许其他模型通道')}})
 app.engine.action('settings',{values:{time:'day',season:'spring',weather:'clear',motion:true}})
 ctx=await browser.newContext({viewport,serviceWorkers:'block',permissions:[],acceptDownloads:false,deviceScaleFactor:1,
  ...(film?{recordVideo:{dir:journey,size:viewport}}:{})})
 await ctx.route('**/*',route=>{
  if(new URL(route.request().url()).origin!==app.origin){errors.push('越出小岛');return route.abort()}
  return route.continue()
 })
 pg=await ctx.newPage()
 if(film)video=pg.video()
 pg.on('pageerror',e=>errors.push(e.message))
 pg.setDefaultTimeout(22500)
 const id=s=>pg.locator('#'+s)
 const shot=label=>film?pg.screenshot({path:path.join(output,label+'.png')}):undefined
 const click=async loc=>{
  const el=typeof loc==='string'?id(loc):loc
  await el.waitFor()
  if(film){await el.hover();await wait(210)}
  await el.click()
 }
 const ask=async text=>{
  const field=id('talkInput')
  await field.click()
  if(film){
   for(const s of text.match(/.{1,4}/gu)){
    await pg.keyboard.insertText(s)
    await wait(102)
   }
  }else await field.fill(text)
 }
 const step=ms=>wait(film?ms:Math.min(ms,920))
 mark('进入隔离手帐')
 const opening=await fetch(app.origin+'/api/launch',{method:'POST',redirect:'error',
  headers:{origin:app.origin,'content-type':'application/json','x-isle-key':app.key},body:'{}'})
 assert.equal(opening.status,200)
 const {ticket}=await opening.json()
 try{await pg.goto(app.origin+'/#join='+ticket)}catch{throw Error('隔离页面没有打开')}
 await id('start').waitFor({state:'hidden'})
 assert.ok(await id('flat').isHidden()&&pg.url()===app.origin+'/','本次需要 3D 岛屿')
 assert.equal(app.engine.getState().jobs.length,0)
 await pg.locator('[data-resident="claude"]').waitFor()
 if(film)await pg.evaluate(()=>{
  const cursor=document.createElement('span')
  cursor.style.cssText='position:fixed;top:0;left:0;pointer-events:none;width:20px;height:20px;border:3px solid white;opacity:0;z-index:9999;box-shadow:0 2px 6px #573f25a8;background:#ffb33b;border-radius:50%;transition:opacity .18s,transform .15s'
  document.body.append(cursor)
  let h
  function position(e){
   cursor.style.transform='translate('+(e.clientX-10)+'px,'+(e.clientY-10)+'px)'
   cursor.style.opacity='.93';clearTimeout(h);h=setTimeout(()=>cursor.style.opacity='0',1150)
  }
  window.addEventListener('pointermove',position,true)
  window.addEventListener('pointerdown',e=>{
   position(e)
   cursor.animate([{scale:1},{scale:1.55},{scale:1}],{duration:290})
  },true)
 })
 await wait(1180);mark('岛上');await step(1700)
 await click(pg.locator('[data-resident="claude"]'))
 await id('talkInput').waitFor()
 await wait(1520);mark('遇见');await shot('meet')
 await step(1320)
 await ask('下周要讲 AI 教育，先请范德从我的书里找依据，Claude 写一个让学生主动提问的开场，再让 Kimi 挑错。')
 await step(1250);mark('一句话');await shot('question')
 await click('sendTalk');await id('roamTalk').waitFor();await wait(1420)
 if(await id('roamTalk').isVisible()){
  mark('边逛边等');await click('roamTalk');await wait(850)
  await pg.keyboard.down('d');await wait(505);await pg.keyboard.up('d')
  await pg.keyboard.down('s');await wait(325);await pg.keyboard.up('s')
  await shot('waiting')
  await pg.locator('#talk[data-turn="reply"]').waitFor({timeout:100000})
  await wait(3230);mark('回信');await shot('mail');await click('talk')
 }
 await id('talkInput').waitFor({timeout:100000})
 await wait(1300)
 assert.equal(await pg.locator('.talk-statement').count(),2)
 assert.ok(await id('talkCitations').isVisible())
 assert.equal(app.engine.getState().jobs.length,0)
 mark('两种声音');await shot('team')
 assert.ok((await id('talkAnswer').innerText()).includes('Kimi'))
 await step(3300)
 await id('talkAnswer').evaluate(e=>e.scrollTo({top:e.scrollHeight,behavior:'smooth'}))
 await step(2400)
 await click('talkCitations');await wait(1400);mark('核对来源');await shot('proof')
 if(!(await id('talkAnswer').innerText()).includes('提问'))throw Error('未找到合法出处')
 await step(2950);await click('resumeTalk');await step(650)
 await click('keepTalk');await pg.getByText('打开这一稿',{exact:true}).waitFor();mark('收进手帐')
 await step(970)
 await ask('根据刚才的分歧，改成一句给初中生的开场，先匿名写，愿意的人再分享。')
 await step(870);await click('sendTalk');await id('stopTalk').waitFor();await id('talkInput').waitFor({timeout:100000})
 await wait(1170);mark('修改回来');await shot('reply')
 await step(1680);await click('keepTalk');await pg.getByText('打开这一稿',{exact:true}).waitFor()
 const state=app.engine.getState()
 assert.match(state.jobs[0].versions[0].output,/匿名.+(?:愿意|自愿)/)
 assert.equal(state.jobs.length,2);assert.equal(state.calls,0);assert.equal(state.islandCalls,2)
 assert.equal(state.jobs[0].parent.id,state.jobs[1].id)
 assert.deepEqual(state.jobs[0].parent.actors,['claude','kimi-code'])
 assert.deepEqual(state.jobs[1].versions[0].steps.map(s=>s.actor),['fande','claude','kimi-code'])
 assert.ok(state.jobs.every(j=>j.status==='ready'))
 await step(1070)
 await click(pg.getByText('打开这一稿',{exact:true}));await pg.locator('#panel[data-page="detail"]').waitFor()
 await wait(800);mark('交付');await shot('draft');await step(2710)
 await click('close')
 await step(1390)
 await click('talk');await id('talkInput').waitFor();await wait(1100);await shot('done')
 await step(1570)
 await click('endTalk');await step(2370);mark('结束')
 assert.equal(errors.length,0)
 assert.ok(state.jobs[1].versions[0].sources.some(s=>s.id==='chapter-education-08'))
 assert.ok(state.islandUsage.every(u=>!u.stopped))
 assert.equal(state.memories.length,0)
 assert.equal(state.projects.length,0)
 assert.equal(state.guests.length,0)
 console.log('通过 · 两轮本机千问、三个岗位、查证与改稿、两份待验收稿。正式通道 0 次。')
 passed=true
}finally{
 try{
  if(!passed)console.error('中断位置',events.at(-1)?.[1]||'准备环境')
  await ctx?.close()
  if(passed&&film){
   await video.saveAs(path.join(output,'当面协作.webm'))
   fs.writeFileSync(path.join(output,'步骤.json'),JSON.stringify(events,null,2)+'\n')
   console.log('隔离实录保存在 '+output)
  }
 }finally{
  stopQwen()
  app?.close()
  try{await browser?.close()}finally{fs.rmSync(journey,{recursive:true,force:true})}
 }
}
