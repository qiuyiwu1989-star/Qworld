// Manually invoked. Every UI case owns ephemeral sessions and stub model providers.
import {spawn} from 'node:child_process'
import {existsSync, readdirSync, mkdirSync, writeFileSync, renameSync, globSync, openSync, writeSync, closeSync} from 'node:fs'
import {resolve,join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {stripVTControlCharacters} from 'node:util'

process.umask(0o077)
process.chdir(fileURLToPath(new URL('..',import.meta.url)))
const modes=new Map([['--unit','unit'],['--smoke','smoke'],[undefined,'full']])
const mode=modes.get(process.argv[2])
if(!mode || process.argv.length>3)throw Error('使用 npm test、npm run smoke 或 npm run verify')
const env={...process.env,NO_COLOR:'1'}
delete env.FORCE_COLOR
if(!env.PLAYWRIGHT_BROWSERS_PATH && existsSync('local/webkit'))env.PLAYWRIGHT_BROWSERS_PATH=resolve('local/webkit')
const binRoot=env.PLAYWRIGHT_BROWSERS_PATH||join(process.env.HOME||'',process.platform==='darwin'?'Library/Caches/ms-playwright':'.cache/ms-playwright')
const candidates=globSync('chromium_headless_shell-*/**/chrome-headless-shell',{cwd:binRoot}).sort((a,b)=>b.localeCompare(a,'en',{numeric:true}))
const chrome=env.CHROMIUM_PATH||(candidates.length?join(binRoot,candidates[0]):null)
if(!chrome||!existsSync(chrome))throw Error('找不到 Chromium。按 README 安装浏览器或设置 CHROMIUM_PATH。')
const inProcess=env.YIVERSE_TEST_GL==='in-process'
if(inProcess)env.YIVERSE_TEST_CHROMIUM=resolve(chrome)
if(!existsSync('local/library.json'))throw Error('先运行 npm run shelf 准备本机书架。')
mkdirSync('local',{recursive:true})
const id='verification'+(mode==='full'?'':'-'+mode)
const output='local/'+id+'.json',log=openSync('local/'+id+'.log','w',0o600)
const started=Date.now()
const report={mode,started:new Date(started).toISOString(),node:process.version,platform:process.platform,results:[],complete:false}
if(inProcess)report.chromiumGPU='in-process'
function save(){
 const temp=output+'.'+process.pid+'.tmp'
 writeFileSync(temp,JSON.stringify(report,null,2)+'\n')
 renameSync(temp,output)
}
async function run(name,args,engine='chromium'){
 const start=Date.now()
 const childEnv={...env,BROWSER:engine}
 if(engine==='chromium')childEnv.CHROMIUM_PATH=inProcess?resolve('scripts/chromium-test.sh'):chrome
 else delete childEnv.CHROMIUM_PATH
 console.log('开始 · '+name)
 writeSync(log,'\n### '+name+'\n')
 const child=spawn(process.execPath,args,{env:childEnv,stdio:['ignore','pipe','pipe'],timeout:600_000})
 let tail=''
 const record=b=>{writeSync(log,b);tail=(tail+b).slice(-12000)}
 child.stdout.on('data',record)
 child.stderr.on('data',record)
 const result=await new Promise((ok,fail)=>{
   child.once('error',fail)
   child.once('close',(code,signal)=>ok({name,seconds:Math.round((Date.now()-start)/100)/10,ok:code===0,code,signal}))
 })
 if(name==='本机测试'||name==='Qworld 独立引擎'){
  const stats=stripVTControlCharacters(tail)
  for(const key of ['tests','pass','fail','cancelled','skipped','todo']){
   const match=stats.match(new RegExp('\\b'+key+' (\\d+)\\b(?![\\s\\S]*\\b'+key+' \\d+\\b)'))
   result[key]=match?Number(match[1]):null
  }
  if(!result.tests||result.pass!==result.tests||result.skipped!==0)result.ok=false
 }
 report.results.push(result)
 save()
 if(!result.ok){
   console.error(tail.slice(-3300))
   throw Error(name+' 未全部通过。详见 local/'+id+'.log')
 }
 console.log('通过 · '+name+(result.tests?' '+result.pass+'/'+result.tests+'，跳过 '+result.skipped:'')+' · '+result.seconds+' 秒')
}
save()
try{
 await run('构建',['scripts/build.mjs'])
 if(mode!=='smoke'){
  await run('同题复测',['src/eval/run.mjs','--check'])
  await run('Qworld 独立引擎',['--test','--test-reporter=spec',...readdirSync('Qworld/test').filter(n=>n.endsWith('.test.js')).sort().map(n=>'Qworld/test/'+n)])
  if(mode==='full')await run('Qworld 离线打包',['scripts/build-qworld.mjs'])
  await run('本机测试',['--test','--test-reporter=spec',...readdirSync('tests').filter(n=>n.endsWith('.test.mjs')).sort().map(n=>'tests/'+n)])
 }
 if(mode==='full')for(const suite of ['rooms','voyage','council','relay-ui','plaza-motion'])await run('chromium / '+suite,['tests/'+suite+'.mjs'])
 if(mode!=='unit'){
  const suites=mode==='smoke'?['walk']:['walk','review-ui','comparison-ui','project-ui','crew-ui','follow-ui','shelf-ui','visit-ui','voice-ui','plan','plan-entry','island-journey','marks-browser','dictate-browser','conversation-ui','dialogue-scene','talk-world','archipelago-ui','qworld-voyage','qworld-ui']
  if(mode==='full')suites.push('qworld-sample','sea-chart-ui','life-ui')
  for(const suite of suites)for(const engine of ['webkit','chromium'])await run(engine+' / '+suite,['tests/'+suite+'.mjs'],engine)
 }
 report.complete=true
}finally{
 report.seconds=Math.round((Date.now()-started)/100)/10
 report.finished=new Date().toISOString()
 save()
 closeSync(log)
}
console.log('全部通过 · '+report.results.length+' 组 · '+report.seconds+' 秒 · '+output)
