// BROWSER=webkit node tests/project-ui.mjs
// CHROMIUM_PATH=/path/to/headless-shell BROWSER=chromium node tests/project-ui.mjs
// A fresh build, synthetic service and two windows. No use of the installed service.
import assert from 'node:assert/strict'
import {copyFile,mkdtemp,mkdir,rm} from 'node:fs/promises'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {fileURLToPath} from 'node:url'
import {build} from 'esbuild'
import {serve} from '../server.mjs'
import {createLibrary} from '../src/library/index.js'
import {skill} from '../src/shared/catalog.js'

process.umask(0o077)
const root=fileURLToPath(new URL('../',import.meta.url))
process.env.PLAYWRIGHT_BROWSERS_PATH??=join(root,'local','webkit')
const {webkit,chromium}=await import('playwright-core')
const client=process.env.BROWSER||(process.env.CHROMIUM_PATH?'chromium':'webkit')
assert.ok(['webkit','chromium'].includes(client))
const small=client==='webkit',width=small?390:1280,height=small?844:810
const temp=await mkdtemp(join(tmpdir(),'project-ui-synthetic-'))
const dir=join(temp,'client'),folder=join(temp,'store')
const problems=[],sent=[]
const folderName='练习课单元',goal='保留在本机的观察课计划',revised='修改后的本地项目目标'
const sample=skill('notes').example,newQuestion='换到户外课如何安排？'
let app,browser,first,other,step
const progress=s=>{step=s;console.log(client+' · '+s)}
const state=()=>app.engine.getState()
async function start(){
  await mkdir(dir)
  const copy=async(source,name)=>copyFile(join(root,source,name),join(dir,name))
  await Promise.all([
    ...['index.html','app.css','favicon.svg'].map(f=>copy('src/interface',f)),
    ...['fallback.webp',...Array.from({length:6},(_,i)=>'face-'+i+'.png')].map(f=>copy('src/interface/assets',f)),
    build({entryPoints:[join(root,'src/interface/main.js')],platform:'browser',target:'es2022',bundle:true,format:'esm',outfile:join(dir,'app.js')}),
  ])
  app=await serve({port:0,folder,dir,history:{at:'',items:[]},library:createLibrary([]),
    providers:[{name:'codex',ready:true,installed:true,reason:'合成通道'}],
    model:async(name,prompt)=>{sent.push({name,prompt});return {text:'合成岗位答复 '+sent.length+'。'}}})
  assert.equal(state().jobs.length,0)
  assert.equal(state().projects.length,0)
  browser=client==='webkit'?await webkit.launch({executablePath:process.env.WEBKIT_PATH}):
    await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']})
}
async function openIsland({flat=false}={}){
  const context=await browser.newContext({viewport:{width,height},hasTouch:small,serviceWorkers:'block'})
  await context.route('**/*',route=>{
    const {origin,pathname}=new URL(route.request().url())
    if(origin!==app.origin||['/api/voice','/api/probe','/api/stop'].includes(pathname)){
      problems.push('非测试请求 '+pathname);return route.abort()
    }
    return route.continue()
  })
  const page=await context.newPage()
  // Keep one island live in 3D. The editing window exercises the supported
  // WebGL-unavailable path instead of running two software renderers at once.
  if(flat)await page.addInitScript(()=>{
    const get=HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext=function(type,...args){
      return type.startsWith('webgl')?null:get.call(this,type,...args)
    }
  })
  page.setDefaultTimeout(8500)
  page.on('pageerror',e=>problems.push(e.message))
  page.on('dialog',d=>d.type()==='confirm'?d.accept():d.dismiss())
  const launch=await fetch(app.origin+'/api/launch',{method:'POST',redirect:'error',
    headers:{origin:app.origin,'x-isle-key':app.key,'content-type':'application/json'},body:'{}'})
  assert.equal(launch.status,200)
  const {ticket}=await launch.json()
  await page.goto(app.origin+'/#join='+ticket)
  await page.locator('#start').waitFor({state:'hidden',timeout:45000})
  await page.locator(flat?'#flat':'#scene').waitFor()
  assert.equal(page.url(),app.origin+'/')
  const sheet=page.locator('#sheet'),panel=page.locator('#panel')
  const screen=id=>page.locator('#panel[data-page="'+id+'"]').waitFor()
  const button=name=>sheet.getByRole('button',{name,exact:true})
  const tap=name=>button(name).click()
  const words=text=>sheet.getByText(text,{exact:true})
  const choose=text=>words(text).click()
  const set=(hint,value)=>sheet.getByPlaceholder(hint).fill(value)
  const close=async()=>{if(await panel.isVisible())await page.locator('#close').click()}
  const widthOK=async()=>{
    const overflow=await sheet.evaluate(s=>Math.max(s.scrollWidth-s.clientWidth,document.documentElement.scrollWidth-innerWidth))
    assert.ok(overflow<=2,'手帐横向溢出 '+overflow)
  }
  const projects=async()=>{
    await close()
    await page.locator('#tasks').click()
    await screen('tasks')
    await tap('项目夹')
    await screen('projects')
  }
  const project=async()=>{await projects();await choose(folderName);await screen('project')}
  return {context,page,sheet,screen,button,tap,words,choose,set,close,widthOK,projects,project}
}

async function plan(){
  progress('空档建立项目并核对计划和实际连线')
  const a=first
  await a.projects()
  await a.tap('新建项目')
  await a.screen('projectEdit')
  await a.set('例如，主动提问体验课',folderName)
  await a.set('写清目标和判断结果的证据',goal)
  await a.tap('Kimi')
  await a.tap('建立项目')
  await a.screen('project')
  assert.deepEqual(state().projects[0].team,['fande','kimi-code'])
  assert.equal(await a.sheet.locator('svg line').count(),1)
  await a.tap('查看 Kimi 的关系')
  assert.equal(await a.button('查看 Kimi 的关系').getAttribute('aria-pressed'),'true')
  await a.widthOK()
  await a.tap('所有项目')
  await a.tap('看协作网络')
  await a.screen('network')
  assert.equal(await a.sheet.locator('svg line').count(),0)
  assert.equal(state().calls,0)
  await a.tap('打开项目夹')
  await a.choose(folderName)
  await a.screen('project')
}

async function changeTeam(){
  progress('两窗口同时修改分工，过期表单保留草稿')
  const a=first
  other=await openIsland({flat:true})
  const b=other
  await b.project()
  await b.tap('调整分工')
  await b.set('写清目标和判断结果的证据','保留旧窗口未提交的想法')
  await a.page.bringToFront()
  await a.tap('调整分工')
  await a.sheet.getByRole('combobox').selectOption('hermes')
  await a.tap('Kimi')
  await a.tap('范德')
  await a.set('写清目标和判断结果的证据',revised)
  await a.tap('保存分工')
  await a.screen('project')
  assert.deepEqual(state().projects[0].team,['hermes','fande'])
  await b.page.bringToFront()
  const response=b.page.waitForResponse(r=>r.url()===app.origin+'/api/project')
  await b.tap('保存分工')
  assert.equal((await response).status(),409)
  await b.page.locator('#toast').filter({hasText:'项目已更新'}).waitFor()
  assert.equal(await b.sheet.getByPlaceholder('写清目标和判断结果的证据').inputValue(),'保留旧窗口未提交的想法')
  assert.equal(state().projects[0].goal,revised)
  assert.equal(state().calls,0)
  await b.context.close()
  other=null
  await a.page.bringToFront()
}

async function work(){
  progress('从项目派发笔记委托，标记重要，亲自验收')
  const a=first
  await a.tap('项目委托')
  await a.screen('compose')
  await a.tap('填入示例')
  await a.tap('核对本机委托')
  await a.screen('preview')
  await a.tap('转为正式委托')
  await a.words('正式委托').waitFor()
  assert.equal(state().jobs.length,0)
  await a.tap('开始处理')
  await a.screen('detail')
  await a.words('由你验收').waitFor()
  const j=state().jobs[0]
  assert.equal(j.title,sample)
  assert.deepEqual(j.team,['hermes','fande'])
  assert.deepEqual(state().projects[0].tasks,[j.id])
  assert.equal(sent.length,0)
  await a.set('写下采纳依据或要修改的地方','已经逐项核实')
  await a.tap('标为重要')
  await a.words('重要委托').waitFor()
  assert.equal(await a.sheet.getByPlaceholder('写下采纳依据或要修改的地方').inputValue(),'已经逐项核实')
  await a.tap('采纳并展出')
  await a.words('保存复盘').waitFor()
  assert.equal(state().jobs[0].status,'accepted')
  assert.equal(state().jobs[0].important,true)
  assert.equal(state().jobs[0].versions[0].decision,'已经逐项核实')
  await a.widthOK()
}

async function retest(){
  progress('先独立回答，再看旧稿、异议和实测依据')
  const a=first,old=state().jobs[0].versions[0].output
  await a.tap('复验判断')
  await a.screen('retest')
  assert.ok(!(await a.sheet.textContent()).includes(old))
  await a.set('哪个新情境也需要做这个判断？',sample)
  await a.set('我的判断和理由是…','从时间安排入手')
  await a.tap('保留初答，打开旧稿')
  await a.page.locator('#toast').filter({hasText:'换一个情境'}).waitFor()
  await a.set('哪个新情境也需要做这个判断？',newQuestion)
  await a.tap('保留初答，打开旧稿')
  await a.words('第二步 · 对照').waitFor()
  assert.equal(state().jobs[0].retests?.length||0,0)
  await a.choose('对照第 1 稿')
  await a.words(old).waitFor()
  await a.set('哪些反例能让我重新考虑？','下雨时观察点会变化')
  await a.set('我现在会这样处理…','增加室内观察点')
  await a.set('用什么观察说明这件事？','记录两次课程的完成情况')
  await a.tap('回到初答')
  assert.equal(await a.sheet.getByPlaceholder('我的判断和理由是…').inputValue(),'从时间安排入手')
  await a.tap('保留初答，打开旧稿')
  assert.equal(await a.sheet.getByPlaceholder('哪些反例能让我重新考虑？').inputValue(),'下雨时观察点会变化')
  await a.tap('保存这次复验')
  await a.screen('detail')
  await a.words('判断复验 · 1').waitFor()
  const j=state().jobs[0]
  assert.equal(j.retests[0].question,newQuestion)
  assert.equal(j.retests[0].outcome,'记录两次课程的完成情况')
  assert.equal(j.retests[0].n,1)
  assert.equal(state().memories.length,0)
  assert.equal(state().calls,0)
  await a.widthOK()
}

async function graph(total){
  progress('核对实际协作图和可追溯到原稿的 '+total+' 条证据')
  const a=first
  await a.projects()
  await a.tap('看协作网络')
  await a.screen('network')
  assert.equal(await a.sheet.locator('svg line').count(),1)
  await a.tap('查看 小邱 的关系')
  assert.equal(await a.button('查看 小邱 的关系').getAttribute('aria-pressed'),'true')
  await a.choose('小邱 与 范德 · '+total+' 稿')
  await a.sheet.getByText(/主责\s+小邱 · 基于主稿复查/).waitFor()
  if(total===2)await a.sheet.getByText(/主责\s+范德 · 同一通道分岗回答/).waitFor()
  await a.widthOK()
  await a.choose(sample)
  await a.screen('detail')
  await a.words('判断复验 · 1').waitFor()
}

async function discussion(){
  progress('项目圆桌轮换主责，只发本次明示输入')
  const a=first
  await a.project()
  await a.tap('开项目圆桌')
  await a.screen('meet')
  await a.sheet.getByRole('combobox',{name:/主责/}).selectOption('fande')
  await a.tap('小邱')
  await a.sheet.getByLabel('讨论的问题').fill('如何组织一场看云讨论？')
  await a.set('我现在怎么看？什么会改变我的看法？','不要分享的个人初判')
  await a.tap('预览发送文字')
  await a.screen('preview')
  assert.equal(sent.length,0)
  await a.tap('确认发送 2 次')
  await a.words('由你验收').waitFor()
  assert.equal(state().calls,2)
  assert.equal(state().projects[0].tasks.length,2)
  assert.deepEqual(state().jobs[0].team,['fande','hermes'])
  for(const {prompt} of sent){
    assert.ok(prompt.includes('如何组织一场看云讨论？'))
    for(const token of [folderName,goal,revised,sample,newQuestion,'不要分享的个人初判','已经逐项核实'])assert.ok(!prompt.includes(token))
  }
}

async function archive(){
  progress('整理已有任务、归档、恢复和移除项目夹，旧稿与复验仍在')
  const a=first,jobs=structuredClone(state().jobs)
  await a.project()
  await a.tap('收录现有委托')
  await a.screen('projectFiles')
  await a.button('移出').first().click()
  await a.words('收录').waitFor()
  assert.equal(state().projects[0].tasks.length,1)
  await a.tap('收录')
  await a.words('收录').waitFor({state:'detached'})
  assert.equal(state().projects[0].tasks.length,2)
  await a.page.locator('#back').click()
  await a.screen('project')
  await a.tap('归档项目')
  await a.words('已归档').waitFor()
  assert.equal(await a.button('项目委托').count(),0)
  await a.tap('恢复项目')
  await a.words('项目委托').waitFor()
  await a.tap('归档项目')
  await a.tap('移除项目夹')
  await a.screen('projects')
  assert.equal(state().projects.length,0)
  assert.deepEqual(state().jobs,jobs)
  await a.widthOK()
  await graph(2)
}

try{
  progress('独立临时构建和空白存档')
  await start()
  first=await openIsland()
  await plan()
  await changeTeam()
  await work()
  await retest()
  await graph(1)
  await discussion()
  await archive()
  assert.deepEqual(problems,[])
  console.log(client+' 项目夹与复验通过，临时测试中仅有两次替身回调。')
}catch(error){
  console.error('出错位置',step,problems)
  for(const ui of [first,other])if(ui&&!ui.page.isClosed()){
    console.error('合成测试窗口',await ui.page.locator('#title').textContent(),(await ui.sheet.innerText()).slice(0,480),await ui.page.locator('#toast').textContent())
  }
  throw error
}finally{
  await browser?.close()
  app?.close()
  await rm(temp,{recursive:true,force:true})
}
