// Build portable artefacts from an explicit set of public code. No running
// server, connected model, library, user data directory or sign-in required.
import {build} from 'esbuild'
import {fileURLToPath} from 'node:url'
import {join,dirname,resolve} from 'node:path'
import {execFileSync} from 'node:child_process'
import {readFileSync,writeFileSync,renameSync,rmSync,mkdtempSync,mkdirSync,copyFileSync,utimesSync,lstatSync,chmodSync} from 'node:fs'
import {strict as assert} from 'node:assert'

process.umask(0o077)
process.chdir(fileURLToPath(new URL('..',import.meta.url)))
const output=resolve('预览')
mkdirSync(output,{recursive:true})
const stage=mkdtempSync(join(output,'.qworld-'))
const folder=join(stage,'Qworld')
const core=['index.js','blueprint.js','schema.js','regions.js','terrain.js','map.js']
const sources=[...core,'example.js','package.json','README.md','test/blueprint.test.js','test/terrain.test.js','test/sample.test.js',
  'sample/index.html','sample/style.css','sample/main.js','sample/island.js']
const bundle={platform:'browser',bundle:true,write:false,metafile:true,target:'es2022',minify:true,legalComments:'none',charset:'utf8'}
const text=path=>readFileSync(path,'utf8')
try{
  for(const path of sources){
    const source=join('Qworld',path)
    assert(lstatSync(source).isFile(),path+' 需要普通文件')
    mkdirSync(dirname(join(folder,path)),{recursive:true})
    copyFileSync(source,join(folder,path))
  }
  const license=text('src/world/Three-LICENSE.txt')
  writeFileSync(join(folder,'Three-LICENSE.txt'),license)
  const {version}=JSON.parse(text('Qworld/package.json'))
  assert(/^\d+\.\d+\.\d+$/.test(version))
  const archive='Qworld-'+version+'.zip'
  const adapter=await build({...bundle,format:'esm',entryPoints:['Qworld/sample/viewer.js']})
  const allowed=/^(?:node_modules\/three\/.+\.js|src\/(?:voyage\/[a-z-]+|rooms\/(?:furniture|kit)|world\/(?:navigation|traveller)|guide\/qworld-viewer)\.js|Qworld\/(?:sample\/viewer|regions|schema|terrain)\.js)$/
  for(const path of Object.keys(adapter.metafile.inputs))assert(allowed.test(path),'请核对三维适配器的依赖 '+path)
  const viewer='/*!\n'+license+'*/\n'+adapter.outputFiles[0].text
  writeFileSync(join(folder,'sample/viewer.js'),viewer)
  const tab=await build({...bundle,absWorkingDir:folder,format:'iife',entryPoints:['sample/main.js']})
  for(const path of Object.keys(tab.metafile.inputs))
    assert([...core,'sample/main.js','sample/island.js','sample/viewer.js'].includes(path),'样岛来源超出约定 '+path)
  const script=tab.outputFiles[0].text
  const shell=text(join(folder,'sample/index.html'))
    .replace('/* STYLE */',()=>text(join(folder,'sample/style.css')))
    .replace('/* SCRIPT */',()=>('/*!\n'+license+'*/\n'+script).replace(/<\/script/gi,'<\\/script'))
  assert(!/\/\* (STYLE|SCRIPT) \*\/|\/Users\/|\/api\/|127\.0\.0\.1|localhost:|\.sqlite/i.test(shell),'离线页面含未替换代码、绝对路径或服务入口')
  writeFileSync(join(folder,'Qworld.html'),shell)
  const files=[...sources,'Three-LICENSE.txt','sample/viewer.js','Qworld.html'].sort().map(n=>'Qworld/'+n)
  const date=new Date(Date.UTC(2026,11,29))
  for(const file of files){
    chmodSync(join(stage,file),0o600)
    utimesSync(join(stage,file),date,date)
  }
  execFileSync('zip',['-Xq',archive,...files],{cwd:stage,env:{...process.env,TZ:'UTC',COPYFILE_DISABLE:'1'}})
  execFileSync('unzip',['-tq',archive],{cwd:stage})
  renameSync(join(stage,archive),join(output,archive))
  renameSync(join(folder,'Qworld.html'),join(output,'Qworld.html'))
  console.log('Qworld '+version+' · 预览/Qworld.html · 预览/'+archive+' · '+files.length+' 个文件')
}finally{
  rmSync(stage,{recursive:true,force:true})
}
