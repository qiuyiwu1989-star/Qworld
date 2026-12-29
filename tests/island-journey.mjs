// Exercise the existing dist in a new, throwaway world. No client or real shelf.
// PLAYWRIGHT_BROWSERS_PATH="$PWD/local/webkit" node tests/island-journey.mjs
// CHROMIUM_PATH=/path/to/chromium JOURNEY_PREVIEW=1 node tests/island-journey.mjs
import assert from 'node:assert/strict'
import {mkdir,mkdtemp,rm} from 'node:fs/promises'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {fileURLToPath} from 'node:url'
import {setTimeout as pause} from 'node:timers/promises'
import {serve} from '../server.mjs'
import {createLibrary} from '../src/library/index.js'
import {roster} from '../src/runtime/roster.js'

process.umask(0o077)
const root=fileURLToPath(new URL('../',import.meta.url))
process.env.PLAYWRIGHT_BROWSERS_PATH??=join(root,'local','webkit')
const {webkit,chromium}=await import('playwright-core')
const useChromium=!!process.env.CHROMIUM_PATH
const client=useChromium?'chromium':'webkit'
const preview=process.env.JOURNEY_PREVIEW==='1'
const folder=await mkdtemp(join(tmpdir(),'yiverse-journey-'))
const blocked=[],errors=[]
let app,browser,page,step='打开临时岛屿'

const log=label=>{step=label;console.log('正在验证 · '+label)}
const fail=msg=>{throw new Error(msg)}
const state=()=>app.engine.getState()
const ui=id=>page.locator('#'+id)
const press=id=>ui(id).click()
const tap=text=>ui('sheet').getByText(text,{exact:true}).click()
const panel=key=>page.locator('#panel[data-page="'+key+'"]').waitFor({state:'visible'})
const closed=()=>ui('panel').waitFor({state:'hidden'})
const close=async()=>{await press('close');await closed()}
const place=expected=>page.waitForFunction(s=>document.querySelector('#location').textContent===s,expected)
const labels=async n=>page.waitForFunction(count=>document.querySelectorAll('#labels .room:not([hidden])').length===count,n)
const mark=text=>ui('labels').getByText(text,{exact:true})
async function shot(label){
  if(!preview||!page||page.isClosed())return
  if(label!=='failure'){
    if(await ui('panel').isVisible())await page.waitForFunction(()=>!document.querySelector('#labels button:not([hidden])'))
    await page.waitForTimeout(185)
  }
  await page.screenshot({path:join(root,'local','journey-'+client+'-'+label+'.png'),animations:'disabled',timeout:10000})
}
async function until(predicate,message,ms=20000){
  const end=Date.now()+ms
  while(Date.now()<end){
    if(predicate(state()))return
    await pause(50)
  }
  fail(message)
}
async function boot(){
  if(preview)await mkdir(join(root,'local'),{recursive:true})
  // Both library and history are explicit to prevent serve() reading local defaults.
  app=await serve({port:0,folder,providers:[],history:{at:'',items:[]},library:createLibrary([]),
    model:async()=>{blocked.push('模型调用');throw Error('本次禁用外部模型')}})
  assert.deepEqual(state().jobs,[])
  assert.deepEqual(state().settings.visited,[])
  assert.deepEqual(state().settings.stamps,[])
  browser=useChromium?await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
    args:['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']}):await webkit.launch()
  const ctx=await browser.newContext({viewport:{width:1280,height:810},serviceWorkers:'block'})
  await ctx.route('**/*',async route=>{
    const req=route.request(),url=new URL(req.url())
    const local=url.origin===app.origin
    const endpoint=url.pathname
    const api=endpoint.startsWith('/api/')
    const allowed=req.method()==='GET'?(!api||['/api/state','/api/revision','/api/shelves','/api/find'].includes(endpoint)):
      req.method()==='POST'&&['/api/pair','/api/settings'].includes(endpoint)
    if(!local||!allowed){
      blocked.push(local?req.method()+' '+endpoint:'非临时岛请求')
      return route.abort()
    }
    if(endpoint==='/api/settings'){
      const values=req.postDataJSON().values
      if(Object.keys(values).some(k=>!['visited','stamps','team'].includes(k))){
        blocked.push('超出练习范围的设置')
        return route.abort()
      }
    }
    await route.continue()
  })
  page=await ctx.newPage()
  page.setDefaultTimeout(useChromium?65000:24000)
  page.on('pageerror',e=>errors.push(e.message.slice(0,150)))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,180))})
  page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+new URL(r.url()).pathname)})
  const pair=await fetch(app.origin+'/api/launch',{method:'POST',
    headers:{origin:app.origin,'x-isle-key':app.key,'content-type':'application/json'},body:'{}'})
  assert.equal(pair.status,200)
  const {ticket}=await pair.json()
  await page.goto(app.origin+'/#join='+ticket,{waitUntil:'domcontentloaded'})
  await ui('start').waitFor({state:'hidden',timeout:50000})
  assert.equal(page.url(),app.origin+'/')
  if(await ui('flat').isVisible())fail('此浏览器没有进入 3D，请确认 WebGL2 可用，或设置 CHROMIUM_PATH。')
  await place('风铃岛')
  await page.locator('#labels .person:visible').first().waitFor()
  assert.equal(await page.locator('#labels .person').count(),6)
  await shot('arrival')
}

async function visitEveryone(){
  for(const [i,r] of roster.entries()){
    log('点击名签拜访 '+r.name)
    const person=ui('labels').getByRole('button',{name:'拜访'+r.name,exact:true})
    await person.waitFor()
    await person.click()
    await panel('resident')
    assert.equal(await ui('title').textContent(),r.name+' · '+r.role)
    await until(s=>s.settings.visited.includes(r.id),'未写入 '+r.name+' 的印记')
    assert.equal(state().settings.visited.length,i+1)
    if(i+1<roster.length){
      await close()
      await press('reset')
    }
  }
  console.log('通过 · 六个名签各自打开正确岗位，六枚拜访印记已落入临时手帐')
}

async function map(){
  await press('identity')
  await panel('map')
}
async function harbour(){
  await map()
  await tap('南岸码头')
  await panel('voyage')
}
async function companion(){
  const r=roster.at(-1)
  log('邀请 '+r.name+' 同行，沿小路到码头')
  await tap('一起散步')
  await closed()
  await harbour()
  await tap('沿小路走到海边')
  await closed()
  await panel('voyage')
  await until(s=>s.settings.stamps.includes(r.id),'已经抵达码头，同行纪念章没有到账')
  assert.deepEqual(state().settings.stamps,[r.id])
  await shot('stamp')
  console.log('通过 · '+r.name+' 的同行纪念章已到账')
}

async function voyage(){
  for(const [island,action,area] of [['问津岛','图书灯塔','library'],['工匠岛','成果展','exhibits'],['拾光岛','星空天文台','progress']]){
    log('出海到 '+island+'，点击 '+action+' 并返航')
    if(island!=='问津岛')await harbour()
    await tap(island)
    await closed()
    await place(island)
    await labels(3)
    assert.equal(await ui('leave').textContent(),'返航')
    await shot(island==='问津岛'?'reading':island==='拾光岛'?'memories':'makers')
    await mark(action).click()
    await panel(area)
    await close()
    await press('leave')
    await place('风铃岛')
    await labels(0)
    await ui('leave').waitFor({state:'hidden'})
  }
  assert.equal(state().settings.stamps.length,1)
  console.log('通过 · 三座邻岛均可进入、互动并返航，纪念章未重复')
}

const party=[roster[0],roster[4],roster[5]]
async function teamView(){
  await press('people');await panel('people')
  await tap('组建小队');await panel('team')
}
async function formation(gathered){
  await page.waitForFunction(({members,gathered})=>{
    const names=[...document.querySelectorAll('#labels .person:not([hidden])')]
    const points=members.map(name=>names.find(b=>b.getAttribute('aria-label')==='拜访'+name)?.getBoundingClientRect())
    if(!points.every(Boolean))return false
    const x=points.map(p=>p.x+p.width/2-innerWidth/2)
    const y=points.map(p=>p.bottom-innerHeight/2)
    // At the plaza M5 and Kimi flank the visitor, with 范德 opposite.
    // Wait for both sides to arrive instead of stopping the moment one is close.
    if(gathered)return x[0]>97&&x[2]<-97&&Math.abs(x[1])<18&&Math.abs(y[0]-y[2])<12&&
      y[0]-y[1]>99&&Math.abs(y[0])<46
    return x[0]<-129&&x[2]>129&&x[1]>92
  },{members:party.map(r=>r.name),gathered})
}
async function gather(){
  log('在居民名单中组队，集合到广场，再各自回家')
  await teamView()
  for(const r of party)await tap(r.name)
  await tap('广场集合')
  await closed()
  await until(s=>s.settings.team.join()===party.map(r=>r.id).join(),'小队成员不一致')
  await formation(true)
  await ui('interaction').getByText('开始圆桌',{exact:true}).waitFor()
  await shot('gathered')
  const hint=await ui('mode').getAttribute('title')
  await press('mode');await panel('camera')
  await ui('sheet').getByText('跟随 · 当前',{exact:true}).waitFor()
  assert.equal(hint,'跟随','集合后镜头提示应同步为跟随')
  console.log('广场集合 · 镜头提示与实际视角一致')
  await close()
  await teamView()
  await tap('各自回家')
  await closed()
  await formation(false)
  await ui('interaction').getByText('开始圆桌',{exact:true}).waitFor({state:'hidden'})
  await teamView()
  assert.equal(await ui('sheet').getByText('各自回家',{exact:true}).count(),0)
  await close()
  console.log('通过 · 小队集合和解散后，已保存成员仍能用于议事厅')
}

async function views(){
  log('通过跟随和第一人称移动，按 Escape 切回全岛')
  for(const [name,k] of [['跟随','ArrowRight'],['第一人称','w']]){
    await press('mode');await panel('camera')
    await tap(name);await closed()
    assert.equal(await ui('mode').getAttribute('title'),name)
    // Observe projected labels on the actual canvas. Following the hero moves
    // the home sign left, walking forward in first person shifts both rear names.
    const check=name==='跟随'?['我的家']:['小邱','iMac']
    const readMarks=()=>page.evaluate(titles=>titles.map(title=>{
      const b=[...document.querySelectorAll('#labels button')].find(b=>b.textContent===title)
      if(!b||b.hidden)return null
      const r=b.getBoundingClientRect()
      return [Math.round(r.left+r.width/2),Math.round(r.bottom)]
    }),check)
    // The camera hides names until it has returned from a panel. Wait for
    // the actual projected reference points even at low software frame rates.
    await page.waitForFunction(async titles=>{
      const read=()=>{
        const labels=Array.from(document.querySelectorAll('#labels button:not([hidden])'))
        return titles.map(title=>labels.find(b=>b.textContent===title)?.getBoundingClientRect())
      }
      const first=read()
      if(first.some(r=>!r?.width||!r.height))return false
      await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))
      return read().every((r,i)=>r?.width&&r.height&&Math.hypot(r.x-first[i].x,r.y-first[i].y)<3)
    },check)
    const before=await readMarks()
    assert(before.every(Boolean),'视角切换后参照物未出现')
    let displacement=0
    await page.keyboard.down(k)
    try{
      for(let n=0;n<32;n++){
        await page.waitForTimeout(55)
        const after=await readMarks()
        if(!after.every(Boolean))break
        displacement=name==='跟随'?before[0][0]-after[0][0]:
          Math.hypot(after[0][0]-after[1][0],after[0][1]-after[1][1])-
          Math.hypot(before[0][0]-before[1][0],before[0][1]-before[1][1])
        if(displacement>24)break
      }
    }finally{await page.keyboard.up(k)}
    assert(displacement>24,'按键后参照物没有明显移动 · '+name)
    console.log(name+' · 按下 '+k+' 后观测位移 '+Math.round(displacement)+' 像素')
    await shot(name==='跟随'?'follow':'first')
    await page.keyboard.press('Escape')
    await page.waitForFunction(()=>document.querySelector('#mode').title==='全岛')
    await page.locator('#labels .person:visible').first().waitFor()
  }
  console.log('通过 · 两种视角都能通过 Escape 恢复全岛')
}

async function rooms(){
  for(const title of [...roster.map(r=>r.home),'我的家']){
    log('点地图沿小路前往 '+title)
    await map()
    const row=ui('sheet').locator('.placeRow').filter({hasText:title})
    await row.getByText(title,{exact:true}).click()
    await closed()
    assert.equal(await ui('location').textContent(),'风铃岛','点击地点后应先在岛上步行')
    await place(title)
    await labels(3)
    assert.equal(await ui('leave').textContent(),'出门')
    if(title==='我的家')await shot('home')
    await press('leave')
    await place('风铃岛')
    await labels(0)
  }
  await press('home');await place('我的家');await labels(3)
  await page.keyboard.press('Escape');await place('风铃岛')
  console.log('通过 · 地图步行进六处岗位房和家，底部回家与键盘出门可用')
}

async function council(){
  log('进入议事厅，点三位成员的实际座位')
  await map();await tap('广场议事厅');await closed()
  await place('议事厅');await labels(3)
  await shot('council')
  const scene=ui('scene'),bounds=await scene.boundingBox()
  // Visible face centres from the three-person desktop layout, in CSS pixels.
  // No game state injection, debug hooks or simulated seat callbacks.
  for(const [i,r] of party.entries()){
    const x=bounds.width/2+(i-1)*bounds.height*.314
    const y=bounds.height*(i===1?.363:.419)
    await scene.click({position:{x,y}})
    await panel('seat')
    assert.equal(await ui('title').textContent(),r.name+' · '+r.role)
    assert.match(await ui('sheet').innerText(),/没有该岗位的发言/)
    if(i===1)await shot('seat')
    await close()
    await labels(3)
  }
  await mark('议事录').click()
  await panel('councilRecords')
  await close()
  await press('leave')
  await place('风铃岛')
  console.log('通过 · 三席身份逐一对应，空会议没有生成发言')
}

async function reenter(){
  log('刷新后核对印记、小队和外部调用')
  await page.reload({waitUntil:'domcontentloaded'})
  await ui('start').waitFor({state:'hidden',timeout:45000})
  await page.locator('#labels .person:visible').first().waitFor()
  await press('people');await panel('people')
  assert.match(await ui('sheet').innerText(),/已拜访 6 \/ 6/)
  assert.match(await ui('sheet').innerText(),/码头纪念章 1/)
  const s=state()
  assert.deepEqual(s.settings.visited,roster.map(r=>r.id))
  assert.deepEqual(s.settings.team,party.map(r=>r.id))
  assert.deepEqual(s.providers,[])
  assert.equal(s.calls,0)
  assert.equal(s.jobs.length,0)
  assert.equal(s.memories.length,0)
  assert.deepEqual(errors,[])
  assert.deepEqual(blocked,[])
  console.log('通过 · 刷新后进度保留，无委托、无记忆、无客户端调用、无站外请求')
}

try{
  console.log('全岛回归 · '+client+' · 临时空手帐')
  await boot()
  await visitEveryone()
  await companion()
  await voyage()
  await gather()
  await views()
  await rooms()
  await council()
  await reenter()
}catch(error){
  console.error('未通过 · '+step)
  if(page&&!page.isClosed()){
    await shot('failure').catch(()=>{})
    const info=await page.evaluate(()=>({
      地点:document.getElementById('location')?.textContent,
      面板:document.getElementById('panel')?.hidden?'已关闭':document.getElementById('title')?.textContent,
      消息:document.getElementById('toast')?.textContent,
      名签:[...document.querySelectorAll('#labels button:not([hidden])')].map(b=>b.textContent)
    })).catch(()=>null)
    console.error(info)
  }
  if(blocked.length||errors.length)console.error({blocked,errors})
  console.error(error.message.replace(/[a-f0-9]{40,}/gi,'[省略]').slice(0,1200))
  process.exitCode=1
}finally{
  try{await browser?.close()}finally{
    try{app?.close()}finally{await rm(folder,{force:true,recursive:true})}
  }
  console.log('已关闭临时服务并移除本次手帐')
}
