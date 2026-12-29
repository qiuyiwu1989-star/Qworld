// BROWSER=webkit node tests/sea-chart-ui.mjs. SEA_CHART_PREVIEW=1 keeps synthetic screenshots.
// All requests are pinned to a disposable loopback server. After pairing,
// sailing must not write to any endpoint, call a model, or open another tab.
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {registerHooks} from 'node:module'
import {existsSync,globSync} from 'node:fs'
import {mkdtemp,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {createLibrary} from '../src/library/index.js'
import {slots,islandLimit,biomes} from '../Qworld/schema.js'

process.umask(0o077)
process.env.YIVERSE_QWEN_DISABLED='1'
process.env.YIVERSE_VOICE_DISABLED='1'
const root=fileURLToPath(new URL('../',import.meta.url))
const client=process.env.BROWSER||'webkit'
assert.ok(['webkit','chromium'].includes(client))
if(!process.env.PLAYWRIGHT_BROWSERS_PATH&&existsSync(join(root,'local/webkit')))
 process.env.PLAYWRIGHT_BROWSERS_PATH=join(root,'local/webkit')
const {webkit,chromium}=await import('playwright-core')
const bin=process.env.PLAYWRIGHT_BROWSERS_PATH
const shell=bin&&bin!=='0'&&globSync('chromium_headless_shell-*/**/chrome-headless-shell',{cwd:bin}).sort((a,b)=>b.localeCompare(a,'en',{numeric:true}))[0]
const chrome=process.env.CHROMIUM_PATH||(shell?resolve(bin,shell):undefined)
const links=new URL('../src/library/links.mjs',import.meta.url).href
const hook=registerHooks({load(url,context,next){
 if(url===links)return {format:'module',shortCircuit:true,source:'export const readWorkLinks=()=>()=>null'}
 return next(url,context)
}})
const {serve}=await import('../server.mjs').finally(()=>hook.deregister())
const preview=process.env.SEA_CHART_PREVIEW?await mkdtemp(join(tmpdir(),'sea-chart-shots-')):null
if(preview)console.log('航海图截图',preview)
const browser=await (client==='webkit'?webkit.launch({executablePath:process.env.WEBKIT_PATH}):
 chromium.launch({executablePath:chrome,args:['--disable-background-networking','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']}))
const failures=[]

function sample(i){
 const plots=i===1?slots:i===2?['north-center']:i===3?[]:['center']
 const name=['风铃岛','问津岛','云上风铃与日落的小岛','空白岛'][i]||'海岸第'+i+'岛'
 return {id:randomUUID(),name,seed:19+1073*i,biome:biomes[i%biomes.length],plots:plots.map((slot,j)=>({
  slot,name:'书屋'+i+'和'+j,kind:'library',action:'library',host:'fande',color:'blue',
  ...(i?{venueId:randomUUID(),levels:2}:{})}))}
}
async function run(width,height,flat){
 const folder=await mkdtemp(join(tmpdir(),'yi-sea-')),touch=width<800
 let app,ctx,page
 const errors=[],prefix=(flat?'flat':'3d')+'-'+width
 const shot=key=>page&&preview&&page.screenshot({path:join(preview,prefix+'-'+key+'.png')})
 try{
  const forbidden=async()=>{errors.push('模型不应启动');throw Error('模型不应启动')}
  app=await serve({port:0,folder,dir:join(root,'dist'),history:{at:'',items:[]},library:createLibrary([]),providers:[],islandModel:forbidden,model:forbidden})
  app.engine.action('settings',{values:{time:'day',motion:false}})
  for(let i=0;i<islandLimit;i++)app.engine.applyBuild({island:sample(i),version:i,remove:false})
  const saved=structuredClone(app.engine.getState().atlas)
  ctx=await browser.newContext({viewport:{width,height},isMobile:touch,hasTouch:touch,reducedMotion:'reduce',serviceWorkers:'block',permissions:[]})
  await ctx.route('**/*',r=>{
   const request=r.request(),u=new URL(request.url()),path=u.pathname
   const allowed=request.method()==='GET'?(!path.startsWith('/api/')||['/api/state','/api/revision'].includes(path)):
    request.method()==='POST'&&path==='/api/pair'
   if(u.origin!==app.origin||!allowed){errors.push(request.method()+' '+path);return r.abort()}
   return r.continue()
  })
  page=await ctx.newPage()
  page.setDefaultTimeout(12000)
  page.on('pageerror',e=>errors.push(e.message.slice(0,190)))
  page.on('response',r=>{if(r.status()>=400)errors.push(new URL(r.url()).pathname)})
  await page.addInitScript(flat=>{
   if(flat){
    const get=HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext=function(t,...args){return /webgl/i.test(t)?null:get.call(this,t,...args)}
   }else{
    const gl=WebGL2RenderingContext.prototype,{clear}=gl
    window.sailingFrames=0
    gl.clear=function(mask){
     if((mask&this.COLOR_BUFFER_BIT)&&this.canvas.id==='scene')window.sailingFrames++
     return clear.apply(this,arguments)
    }
   }
  },flat)
  async function painted(){
   if(!flat)await page.waitForFunction(n=>window.sailingFrames>=n+2,await page.evaluate(()=>window.sailingFrames))
  }
  const response=await fetch(app.origin+'/api/launch',{method:'POST',headers:{origin:app.origin,'content-type':'application/json','x-isle-key':app.key},body:'{}',redirect:'error'})
  assert.equal(response.status,200)
  await page.goto(app.origin+'/#join='+(await response.json()).ticket)
  const find=s=>page.locator(s)
  const press=n=>touch?n.tap():n.click()
  const button=name=>find('#sheet').getByRole('button',{name,exact:typeof name==='string'})
  const sheet=name=>press(button(name))
  const panel=key=>find('#panel[data-page="'+key+'"]').waitFor()
  const current=()=>find('.seaStop[aria-current]')
  async function map(name){
   if(flat&&await find('#panel').isVisible())await sheet(/航海图/)
   else{
    assert.ok(await find('#seaMap').evaluate(n=>{
     const a=n.getBoundingClientRect(),b=document.getElementById('identity').getBoundingClientRect()
     return a.left>b.right&&a.right<=innerWidth&&n.contains(document.elementFromPoint(a.left+a.width/2,a.top+a.height/2))
    }),'航海图按钮需要在屏幕内，可以直接点到')
    await press(find('#seaMap'))
   }
   await panel('seaChart')
   assert.equal(await find('.seaBearing b').innerText(),name)
   assert.equal(await current().count(),1)
   assert.equal(await find('.seaStop').count(),4+islandLimit)
   assert.deepEqual(await page.evaluate(()=>[...document.querySelectorAll('#sheet,.seaChart,.seaPort,.seaQuays,.seaQuay,.seaStop,.seaBearing')].filter(n=>n.scrollWidth>n.clientWidth+1).map(n=>n.className)),[])
  }
  async function arrived(name,region,sign){
   if(flat){
    await panel(region?'chartPage':'flatRoom')
    assert.equal(await find('#title').innerText(),name)
    if(region)await find('.tidePicture [data-map-slot="'+(region==='main'?'center':region+'-center')+'"]').waitFor()
   }else{
    await find('#panel').waitFor({state:'hidden'})
    await page.waitForFunction(n=>document.getElementById('location').innerText===n,name)
    if(region)await find('#view[data-coast=live][data-region="'+region+'"]').waitFor()
    await find('#labels').getByRole('button',{name:sign,exact:true}).waitFor()
    await painted()
   }
  }
  await find('#start').waitFor({state:'hidden',timeout:30000})
  assert.equal(await find('#flat').isVisible(),flat)
  await map('风铃岛')
  await painted()
  await shot('departure')
  const home=button('去风铃岛')
  await home.focus()
  await page.keyboard.press('End')
  assert.ok(await button('去自建岛「海岸第11岛」').evaluate(n=>document.activeElement===n))
  await page.keyboard.press('Home')
  assert.ok(await home.evaluate(n=>document.activeElement===n))
  await page.keyboard.press('ArrowRight')
  assert.ok(await button('去问津岛').evaluate(n=>document.activeElement===n))
  await page.keyboard.press('Enter')
  await arrived('问津岛',null,'图书灯塔')
  // Traverse all six directed links, without passing through the home island.
  const sign={问津岛:'图书灯塔',工匠岛:'风车工坊',拾光岛:'星空天文台'}
  let from='问津岛'
  for(const next of ['工匠岛','拾光岛','问津岛','拾光岛','工匠岛','问津岛']){
   await map(from)
   await sheet('去'+next)
   await arrived(next,null,sign[next])
   from=next
  }
  await map(from)
  await sheet('去自建岛「问津岛」的北岸')
  await arrived('问津岛','north','书屋1和4')
  await shot('north')
  await map('自建 · 问津岛 · 北岸')
  await sheet('在海图上定位自建 · 问津岛 · 北岸')
  assert.ok(await current().evaluate(n=>document.activeElement===n))
  await shot('custom')
  await sheet('去自建岛「问津岛」的东湾')
  await arrived('问津岛','east','书屋1和7')
  await map('自建 · 问津岛 · 东湾')
  await sheet('去自建岛「云上风铃与日落的小岛」')
  await arrived('云上风铃与日落的小岛','north','书屋2和0')
  if(touch)await page.setViewportSize({width:568,height:320})
  await map('自建 · 云上风铃与日落的小岛 · 北岸')
  if(touch){
   await shot('landscape')
   await page.setViewportSize({width,height})
  }
  await sheet('去自建岛「风铃岛」')
  await arrived('风铃岛','main','书屋0和0')
  await map('自建 · 风铃岛 · 主岸')
  await sheet('去自建岛「海岸第11岛」')
  await arrived('海岸第11岛','main','书屋11和0')
  await map('自建 · 海岸第11岛 · 主岸')
  await sheet('去拾光岛')
  await arrived('拾光岛',null,'星空天文台')
  await map('拾光岛')
  await sheet('回风铃岛')
  if(flat)await panel('map')
  else{
   await find('#panel').waitFor({state:'hidden'})
   assert.equal(await find('#location').innerText(),'风铃岛')
   assert.ok(await find('#leave').isHidden())
   assert.equal(await find('#view').getAttribute('data-coast'),null)
  }
  if(flat)await press(find('#close'))
  await press(find('#more'))
  await sheet(/我的群岛/)
  await panel('atlas')
  await sheet('群岛航海图')
  await panel('seaChart')
  assert.equal(await current().getAttribute('data-port'),'wind')
  await sheet('去自建岛「问津岛」的主岸')
  await arrived('问津岛','main','书屋1和1')
  await map('自建 · 问津岛 · 主岸')
  await sheet('去风铃岛')
  if(flat)await panel('map')
  else{
   await painted()
   assert.equal(await find('#location').innerText(),'风铃岛')
   assert.equal(await find('#view').getAttribute('data-coast'),null)
  }
  assert.deepEqual(app.engine.getState().atlas,saved)
  assert.equal(ctx.pages().length,1)
  assert.deepEqual(errors,[])
  console.log(client,prefix,'四岛互航、同名旧岛、跨区、满载、键盘和只读验证通过')
 }catch(e){
  await shot('failure')?.catch(()=>{})
  console.error(prefix,e.message.slice(0,330),errors)
  failures.push(prefix)
 }finally{
  await ctx?.close();await app?.close();await rm(folder,{recursive:true,force:true})
 }
}
try{
 await run(1180,760,false)
 await run(320,568,false)
 await run(320,568,true)
}finally{await browser.close()}
if(failures.length)process.exitCode=1
