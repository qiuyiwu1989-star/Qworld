// Generate compact portraits from the exact same 3D rigs used by the island.
import {build} from 'esbuild'
import {chromium} from 'playwright-core'
import {mkdirSync,writeFileSync} from 'node:fs'
mkdirSync('src/interface/assets',{recursive:true})
const file=await build({stdin:{resolveDir:process.cwd(),contents:`
import * as THREE from 'three'
import {bot} from './src/world/town-bot.js'
const renderer=new THREE.WebGLRenderer({alpha:true,antialias:true})
renderer.setSize(160,160,false)
const s=new THREE.Scene(),cam=new THREE.OrthographicCamera(-.82,.82,.82,-.82,.1,40)
cam.position.set(1.18,1.92,5.65);cam.lookAt(0,.78,0)
const sun=new THREE.DirectionalLight(0xfff5de,2.5),fill=new THREE.DirectionalLight(0xd3f0ff,2)
sun.position.set(-6,7,5);fill.position.set(4,5,-7)
s.add(sun,fill,new THREE.HemisphereLight(0xf8ffff,0xf3e6da,2.1))
window.icons=[0,1,2,3,5,6].map(i=>{
 const m=bot(s,i);m.rotation.y=.02;renderer.render(s,cam);s.remove(m)
 return renderer.domElement.toDataURL('image/png').split(',')[1]
})
renderer.dispose()
`},bundle:true,write:false})
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-unsafe-swiftshader']})
try{
 const page=await browser.newPage()
 await page.addScriptTag({content:file.outputFiles[0].text})
 const imgs=await page.evaluate(()=>window.icons)
 imgs.forEach((src,i)=>writeFileSync('src/interface/assets/face-'+i+'.png',Buffer.from(src,'base64')))
}finally{await browser.close()}
