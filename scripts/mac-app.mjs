// A small click-to-start wrapper for macOS, using the island's own vector icon.
import {execFileSync as exec} from 'node:child_process'
import {writeFileSync,readFileSync,mkdirSync,existsSync,renameSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
process.umask(0o077)
process.chdir(fileURLToPath(new URL('..',import.meta.url)))
if(process.platform!=='darwin')throw Error('此启动器用于 macOS')
const work='local/app-'+Date.now()+'/'
mkdirSync(work+'Yi.iconset',{recursive:true})
if(existsSync('local/webkit'))process.env.PLAYWRIGHT_BROWSERS_PATH??=process.cwd()+'/local/webkit'
const {chromium}=await import('playwright-core')
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH})
try{
 const page=await browser.newPage(),src=readFileSync('src/interface/favicon.svg','base64')
 const entries=await page.evaluate(async src=>{
  const img=new Image();img.src='data:image/svg+xml;base64,'+src;await img.decode()
  return [16,32,128,256,512].flatMap(n=>[1,2].map(k=>{
   const canvas=document.createElement('canvas')
   canvas.width=canvas.height=n*k
   canvas.getContext('2d').drawImage(img,0,0,n*k,n*k)
   return ['icon_'+n+'x'+n+(k===2?'@2x':'')+'.png',canvas.toDataURL().split(',')[1]]
  }))
 },src)
 for(const [name,base64] of entries)writeFileSync(work+'Yi.iconset/'+name,Buffer.from(base64,'base64'))
}finally{await browser.close()}
const app='懿世界.app'
exec('/usr/bin/osacompile',['-o',work+app,'scripts/launcher.applescript'])
exec('/usr/bin/iconutil',['-c','icns',work+'Yi.iconset','-o',work+app+'/Contents/Resources/applet.icns'])
// osacompile supplies placeholder descriptions for unrelated permissions.
const meta=work+app+'/Contents/Info.plist'
const plist=JSON.parse(exec('/usr/bin/plutil',['-convert','json','-o','-',meta]))
for(const key of Object.keys(plist))if(/^NS.*UsageDescription$/.test(key))exec('/usr/bin/plutil',['-remove',key,meta])
const pkg=JSON.parse(readFileSync('package.json','utf8'))
for(const [key,value] of Object.entries({CFBundleIdentifier:'com.qiuyiwu.yiverse.local',CFBundleDisplayName:'Qworld · 懿世界',CFBundleVersion:pkg.version,CFBundleShortVersionString:pkg.version,CFBundleDevelopmentRegion:'zh_CN'})){
 exec('/usr/bin/plutil',[Object.hasOwn(plist,key)?'-replace':'-insert',key,'-string',value,meta])
}
exec('/usr/bin/codesign',['--force','--sign','-',work+app])
exec('/usr/bin/codesign',['--verify',work+app])
if(existsSync(app))renameSync(app,work+'old.app')
renameSync(work+app,app)
console.log('已生成本机双击入口')
