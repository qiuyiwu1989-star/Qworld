// Render the actual empty world as the no-WebGL cover. Never open a personal handbook.
import {mkdtempSync,rmSync,writeFileSync,existsSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {fileURLToPath} from 'node:url'
import {serve} from '../server.mjs'
import {createLibrary} from '../src/library/index.js'
process.umask(0o077)
process.chdir(fileURLToPath(new URL('..',import.meta.url)))
if(existsSync('local/webkit'))process.env.PLAYWRIGHT_BROWSERS_PATH??=join(process.cwd(),'local/webkit')
const {chromium}=await import('playwright-core')
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']})
const folder=mkdtempSync(join(tmpdir(),'island-still-'))
let app
try{
 app=await serve({port:0,folder,history:{at:'',items:[]},library:createLibrary([]),providers:[]})
 app.engine.action('settings',{values:{time:'day',season:'spring',weather:'clear',motion:false}})
 const p=await browser.newPage({viewport:{width:1280,height:820}})
 await p.goto(app.origin+'/#'+app.key)
 await p.locator('#labels .person').first().waitFor({timeout:50000})
 const picture=await p.evaluate(async()=>{
  const scene=document.querySelector('#scene')
  const copy=document.createElement('canvas')
  copy.width=1280;copy.height=820
  const ctx=copy.getContext('2d')
  for(let i=0;i<10;i++){
   const ok=await new Promise(resolve=>requestAnimationFrame(()=>{
    ctx.drawImage(scene,0,0,copy.width,copy.height)
    const samples=ctx.getImageData(0,410,1280,1).data
    resolve(new Set(samples).size>60)
   }))
   if(ok)return copy.toDataURL('image/webp',.92)
  }
  throw Error('未读到 3D 画布')
 })
 if(!picture.startsWith('data:image/webp;base64,'))throw Error('当前浏览器不支持导出 WebP')
 writeFileSync('src/interface/assets/fallback.webp',Buffer.from(picture.split(',')[1],'base64'))
 console.log('已生成无界面的空岛封面')
}finally{
 await browser.close();app?.close();rmSync(folder,{recursive:true,force:true})
}
