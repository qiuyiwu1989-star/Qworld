// Verify the exact offline release, independent of dist, localhost and owner data.
import {strict as assert} from 'node:assert'
import {tmpdir} from 'node:os'
import {resolve,join} from 'node:path'
import {pathToFileURL,fileURLToPath} from 'node:url'
import {execFileSync} from 'node:child_process'
import {readFileSync,mkdtempSync,rmSync,existsSync,globSync} from 'node:fs'

process.umask(0o077)
process.chdir(fileURLToPath(new URL('..',import.meta.url)))
const engine=process.env.BROWSER||'webkit'
const {version}=JSON.parse(readFileSync('Qworld/package.json','utf8'))
const folder=mkdtempSync(join(tmpdir(),'qworld-file-'))
const root=join(folder,'Qworld')
if(!process.env.PLAYWRIGHT_BROWSERS_PATH&&existsSync('local/webkit'))process.env.PLAYWRIGHT_BROWSERS_PATH=resolve('local/webkit')
const bin=process.env.PLAYWRIGHT_BROWSERS_PATH
const shell=bin&&bin!=='0'&&globSync('chromium_headless_shell-*/**/chrome-headless-shell',{cwd:bin}).sort().at(-1)
const executablePath=process.env.CHROMIUM_PATH||(shell?join(bin,shell):undefined)
const {webkit,chromium}=await import('playwright-core')
const errors=[]
let browser
try{
  execFileSync('unzip',['-q','预览/Qworld-'+version+'.zip','-d',folder])
  const file=join(root,'Qworld.html')
  assert.ok(readFileSync(file).equals(readFileSync('预览/Qworld.html')))
  assert.match(readFileSync(file,'utf8'),/<b>离线试建<\/b>/)
  assert.ok(readFileSync(file,'utf8').includes('懿世界.app'))
  const tests=execFileSync(process.execPath,['--test','--test-reporter=spec','test/blueprint.test.js','test/terrain.test.js','test/sample.test.js'],{cwd:root,encoding:'utf8'})
  assert.match(tests,/fail 0\b/)
  assert.match(execFileSync(process.execPath,['example.js'],{cwd:root,encoding:'utf8'}),/北岸 听风画室/)
  browser=await (engine==='webkit'?webkit.launch():chromium.launch({executablePath,args:['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']}))
  const context=await browser.newContext({offline:true,acceptDownloads:true,viewport:{width:1366,height:850}})
  const url=pathToFileURL(file).href
  context.on('request',r=>{if(r.url()!==url&&!r.url().startsWith('blob:'))errors.push('意外外部请求')})
  const page=await context.newPage()
  page.setDefaultTimeout(10000)
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,200))})
  const id=n=>page.locator('#'+n)
  const text=n=>id(n).textContent()
  const click=(n,v)=>id(n).getByRole('button',{name:v,exact:typeof v==='string'}).click()
  const action=v=>click('actions',v),choose=v=>click('choices',v)
  const files=async label=>{await id('files').click();await choose(label)}
  const visible=async()=>{
    const result=await page.evaluate(()=>{
      const list=Array.from(document.querySelectorAll('header button,#pins button,#actions button')).filter(n=>!n.disabled)
      const bad=[]
      for(const n of list){
        const r=n.getBoundingClientRect()
        if(!r.height||!r.width||r.left<0||r.right>innerWidth+1||r.top<0||r.bottom>innerHeight+1||
          !n.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)))bad.push(n.title||n.textContent)
      }
      return bad
    })
    assert.deepEqual(result,[],'按钮和招牌必须可直接点中')
  }
  const open=async data=>{
    await id('files').click()
    const chooser=page.waitForEvent('filechooser')
    await choose('打开图纸')
    await (await chooser).setFiles({name:'world.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))})
  }
  const started=Date.now()
  await page.goto(url,{timeout:engine==='chromium'?60000:22000})
  await id('name').getByText('潮声书屋').waitFor()
  console.log(engine,'独立页首次打开',Date.now()-started,'ms')
  assert.equal(await id('waterfront').isVisible(),true)
  await visible()
  await id('roll').click()
  assert.doesNotMatch(await text('island'),/晴屿/)
  assert.equal(await page.locator('#regions button').count(),3)
  await id('back').click()
  assert.equal(await text('name'),'潮声书屋')
  await page.keyboard.down('ArrowUp')
  await page.waitForTimeout(230)
  await page.keyboard.up('ArrowUp')
  await page.mouse.click(682,455)
  await click('pins','潮声书屋')
  await action('改楼层')
  await choose('加到三层')
  assert.match(await text('address'),/三层/)
  await action('换配色')
  await choose('蜂蜜')
  await action('搬家')
  await choose('东湾 · 中央')
  assert.equal(await text('address'),'东湾 · 中央 · 三层')
  const download=page.waitForEvent('download')
  await files('保存图纸')
  const d=await download
  assert.match(d.suggestedFilename(),/^Qworld-晴屿\.json$/)
  const data=JSON.parse(readFileSync(await d.path(),'utf8'))
  const book=data.islands[0].plots.find(t=>t.name==='潮声书屋')
  assert.equal(book.slot,'east-center')
  assert.equal(book.color,'honey')
  assert.equal(book.levels,3)
  await id('back').click()
  assert.equal(await text('address'),'主岸 · 中央 · 三层')
  await files('看平面图')
  assert.equal(await page.locator('[data-map-slot="center"]').getAttribute('data-levels'),'3')
  await files('重绘海岸')
  await files('恢复样岛')
  assert.equal(await text('address'),'主岸 · 中央 · 二层')
  await open(data)
  await page.locator('#notice').getByText('已打开晴屿').waitFor()
  await click('regions',/东湾/)
  assert.equal(await text('address'),'东湾 · 中央 · 三层')
  await open({...data,format:999})
  await page.locator('#notice').getByText(/无法打开/).waitFor()
  assert.equal(await text('address'),'东湾 · 中央 · 三层')
  await files('看三维实景')
  await action('搬家')
  await choose(/北岸 · 中央 ↔ 听风画室/)
  assert.equal(await text('address'),'北岸 · 中央 · 三层')
  assert.equal(await text('name'),'潮声书屋')
  await click('regions',/东湾/)
  assert.equal(await text('name'),'听风画室')
  await click('regions',/北岸/)
  await action('添一处')
  await choose('北岸 · 右侧')
  await choose('松果小屋')
  assert.equal(await text('name'),'松果小屋')
  await action('加一层')
  assert.match(await text('address'),/二层/)
  await action('添一处')
  await choose('月牙舞台')
  assert.equal(await text('island'),'晴屿 · 9 处')
  assert.ok(await page.getByRole('button',{name:'已建满'}).isDisabled())
  await action('换风景')
  await choose('群星之夜')
  for(const [width,height] of [[390,820],[320,548],[320,280],[812,375],[764,552],[1024,768]]){
    await page.setViewportSize({width,height})
    await page.waitForTimeout(190)
    await visible()
  }
  await action('收起')
  await choose('收起场所')
  assert.equal(await text('island'),'晴屿 · 8 处')
  await id('back').click()
  assert.equal(await text('name'),'月牙舞台')
  await page.addInitScript(()=>{
    const old=HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext=function(key,...args){
      return key.startsWith('webgl')?null:old.call(this,key,...args)
    }
  })
  await page.setViewportSize({width:375,height:720})
  await page.reload()
  await id('flat').locator('svg').waitFor()
  assert.equal(await text('island'),'晴屿 · 7 处')
  await visible()
  await id('roll').click()
  assert.doesNotMatch(await text('island'),/晴屿/)
  await id('back').click()
  await action('改楼层')
  await choose('降为一层')
  assert.equal(await page.locator('[data-map-slot="center"]').getAttribute('data-levels'),'1')
  await click('regions',/北岸/)
  await click('pins','听风画室')
  await action('加一层')
  assert.equal(await text('address'),'北岸 · 中央 · 二层')
  await context.close()
  assert.deepEqual(errors,[])
  console.log('通过 · '+engine+' 离线 ZIP、三维试建、平面图、满区、撤销、导入导出、无 WebGL 回退')
}finally{
  await browser?.close()
  rmSync(folder,{recursive:true,force:true})
}
