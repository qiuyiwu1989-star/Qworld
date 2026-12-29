// Run only on a prepared local gallery with reviewed, disposable footage.
import assert from 'node:assert/strict'
import {access,stat} from 'node:fs/promises'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {resolve,join} from 'node:path'

process.umask(0o077)
process.chdir(fileURLToPath(new URL('../',import.meta.url)))
process.env.PLAYWRIGHT_BROWSERS_PATH??=resolve('local/webkit')
const {chromium,webkit}=await import('playwright-core')
const start=pathToFileURL(resolve('预览/上岛图鉴.html')).href
const sizes=[[320,568],[390,844],[820,1180],[1280,800]]
for(const engine of [webkit,chromium]){
 const browser=await engine.launch({headless:true,...(engine===chromium?{args:['--disable-gpu','--disable-background-networking']}:{} )})
 try{
  const p=await browser.newPage({offline:true})
  const issues=[]
  p.on('pageerror',e=>issues.push(e.message))
  p.on('request',r=>{if(!r.url().startsWith('file:'))issues.push('意外的非本机资源')})
  p.setDefaultTimeout(6000)
  await p.goto(start)
  const stations=p.locator('nav button')
  assert.equal(await stations.count(),28)
  assert.equal(await p.evaluate(()=>[...document.images].filter(i=>!i.complete||!i.naturalWidth).length),0)
  for(const [width,height] of sizes){
   await p.setViewportSize({width,height})
   const scenes=await p.evaluate(async()=>{
    const items=[]
    for(const button of document.querySelectorAll('nav button')){
     button.click()
     const image=document.querySelector('#view')
     await image.decode()
     const film=document.querySelector('#watch')
     items.push({
      valid:document.documentElement.scrollWidth<=innerWidth+1&&image.naturalHeight>0&&
       document.querySelectorAll('nav button[aria-pressed=true]').length===1&&
       button.getAttribute('aria-pressed')==='true'&&image.alt.includes(button.textContent),
      file:image.src,film:film.hidden?'':film.href,plan:document.querySelector('#read').href
     })
    }
    return items
   })
   assert.ok(scenes.every(i=>i.valid),width+' 像素有图片或排版问题')
   assert.equal(new Set(scenes.map(x=>x.file)).size,28)
   const movies=scenes.filter(x=>x.film).map(x=>x.film)
   assert.equal(movies.length,7)
   assert.equal(new Set(movies).size,2)
   for(const file of new Set(movies))assert.ok((await stat(fileURLToPath(file))).size>100000)
   for(const {plan} of scenes){
    await access(fileURLToPath(plan))
    assert.match(new URL(plan).hash,/^#task-(?:0[1-9]|[1-5]\d|6[0-4])$/)
   }
   await p.keyboard.press('ArrowRight')
   assert.equal(await stations.first().getAttribute('aria-pressed'),'true')
   await p.locator('#next').click()
   assert.ok(await p.locator('#watch').isVisible())
   if(process.env.QWORLD_GALLERY_PREVIEW){
    await p.locator('#view').evaluate(img=>img.decode())
    await p.screenshot({path:join('local','gallery-'+engine.name()+'-'+width+'.png'),fullPage:true})
   }
   await p.locator('#prev').click()
   assert.ok(await p.locator('#watch').isHidden())
   assert.deepEqual(issues,[])
  }
  console.log(engine.name(),'通过 28 站、2 份新实录、4 种宽度、键盘和上一站与下一站')
 }finally{await browser.close()}
}
