import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {execFileSync,spawnSync} from 'node:child_process'
import {chmodSync,constants,copyFileSync,existsSync,lstatSync,mkdirSync,mkdtempSync,readFileSync,
 readdirSync,readlinkSync,rmSync,symlinkSync,unlinkSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {offlineAssets,parseArgs} from '../scripts/offline/install.mjs'

const root=fileURLToPath(new URL('../',import.meta.url))
const files=join(root,'scripts/offline')
const manifest=JSON.parse(readFileSync(join(files,'assets.json'),'utf8'))
const digest=data=>createHash('sha256').update(data).digest('hex')
const mac=process.platform==='darwin'&&process.arch==='arm64'
const macOnly={skip:mac?false:'需要 macOS ARM64'}
function temporary(t){
 const folder=mkdtempSync(join(tmpdir(),'yi-components-'))
 t.after(()=>rmSync(folder,{recursive:true,force:true}))
 return folder
}
test('默认只校验，安装需完整标志，拼错目标或额外参数时停止',()=>{
 assert.deepEqual(parseArgs([]),{install:false,kind:'all',offline:false})
 assert.deepEqual(parseArgs(['--verify','voice']),{install:false,kind:'voice',offline:false})
 assert.deepEqual(parseArgs(['--install','text','--offline']),{install:true,kind:'text',offline:true})
 assert.deepEqual(parseArgs(['--install']),{install:true,kind:'all',offline:false})
 for(const args of [['--offline'],['--instal'],['--install','audio'],['--install','all','text'],
  ['--install','--offline','--offline'],['--verify','--install'],['--install','--root','/tmp']]){
  assert.throws(()=>parseArgs(args),/用法/)
 }
})
test('清单仅使用固定 HTTPS 原包、相对路径、内置动态库链接和独立语音依赖锁',()=>{
 const archives=manifest.assets.filter(a=>a.file)
 assert.equal(archives.length,3)
 assert.equal(archives.filter(a=>!a.folder&&a.kind==='text').length,1)
 for(const a of archives){
  assert.match(a.file,/^[\w.-]+$/)
  assert.ok(Number.isSafeInteger(a.bytes)&&a.bytes>0)
  assert.match(a.sha256,/^[a-f0-9]{64}$/)
  assert.match(a.url,/^https:\/\/(github\.com|huggingface\.co)\//)
  assert.ok(a.license)
  if(!a.folder)continue
  assert.match(a.folder,/^[\w-]+$/)
  assert.ok(a.files.LICENSE)
  for(const [name,value] of Object.entries(a.files)){
   assert.match(name,a.kind==='text'?/^(llama-server|LICENSE|[\w.-]+\.dylib)$/:/^(README\.md|LICENSE|tokens\.txt|model\.int8\.onnx)$/)
   if(value.startsWith('link:')){
    const target=value.slice(5)
    assert.ok(Object.hasOwn(a.files,target))
    assert.match(target,/^[\w.-]+\.dylib$/)
   }else assert.match(value,/^[a-f0-9]{64}$/)
  }
 }
 const speech=manifest.assets.find(a=>a.folder==='speech')
 for(const name of ['package.json','package-lock.json']){
  assert.equal(speech.files[name],digest(readFileSync(join(files,name))))
 }
 const deps=JSON.parse(readFileSync(join(files,'package-lock.json'),'utf8')).packages
 for(const name of ['sherpa-onnx-node','sherpa-onnx-darwin-arm64']){
  const sub='node_modules/'+name
  assert.ok(speech.files[sub+'/package.json'])
  assert.match(deps[sub].integrity,/^sha512-/)
 }
 assert.ok(speech.files['node_modules/sherpa-onnx-darwin-arm64/sherpa-onnx.node'])
})

// Copy the CLI to a disposable project with two tiny, inert files. No actual
// executable, microphone, model, user directory, network or npm is needed.
function fixture(t,{badTree=false}={}){
 const base=temporary(t),script=join(base,'scripts/offline'),bridge=join(base,'src/bridge')
 const folder='demo',input=join(base,'source'),local=join(base,'local/offline')
 for(const dir of [script,bridge,local,join(input,folder)])mkdirSync(dir,{recursive:true})
 const main=join(script,'install.mjs')
 copyFileSync(join(files,'install.mjs'),main)
 writeFileSync(join(bridge,'network.js'),"export function cliNetwork(){throw Error('unexpected network access')}")
 const content={'llama-server':'synthetic sample','LICENSE':'synthetic license','lib.1.dylib':'synthetic library'}
 for(const [name,value] of Object.entries(content))writeFileSync(join(input,folder,name),value)
 chmodSync(join(input,folder,'llama-server'),0o700)
 symlinkSync('lib.1.dylib',join(input,folder,'lib.dylib'))
 writeFileSync(join(input,folder,'unwanted'),'must not be extracted')
 const archive=join(local,'small.tgz')
 execFileSync('/usr/bin/tar',['-czf',archive,'-C',input,folder],{env:{PATH:'/usr/bin:/bin',COPYFILE_DISABLE:'1'}})
 const entries=Object.fromEntries(Object.entries(content).map(([name,value])=>[name,digest(value)]))
 entries['lib.dylib']='link:lib.1.dylib'
 if(badTree)entries.LICENSE=digest('mismatch')
 const bytes=readFileSync(archive),weight='fake-model'
 writeFileSync(join(local,'model.gguf'),weight)
 const assets=[
  {kind:'text',file:'model.gguf',bytes:weight.length,sha256:digest(weight)},
  {kind:'text',file:'small.tgz',bytes:bytes.length,sha256:digest(bytes),folder,files:entries},
  {kind:'voice',file:'missing-voice',bytes:1,sha256:digest('x')}
 ]
 writeFileSync(join(script,'assets.json'),JSON.stringify({...manifest,assets}))
 const run=(...args)=>{
  const r=spawnSync(process.execPath,[main,...args],{encoding:'utf8',timeout:12000,cwd:base,env:{PATH:'/usr/bin:/bin',HOME:base,npm_config_cache:join(base,'cache')}})
  assert.ifError(r.error)
  assert.doesNotMatch(r.stderr,/unexpected network access/)
  return r
 }
 return {base,script,local,archive,run,tree:join(local,folder)}
}
test('只读校验不会解压或下载，手动安装仅提取许可、服务和所需动态库',macOnly,t=>{
 const {local,tree,run,archive}=fixture(t)
 assert.equal(run('--verify','text').status,1)
 assert.deepEqual(readdirSync(local).sort(),['model.gguf','small.tgz'])
 const install=run('--install','text','--offline')
 assert.equal(install.status,0,install.stderr)
 assert.deepEqual(readdirSync(tree).sort(),['LICENSE','lib.1.dylib','lib.dylib','llama-server'])
 assert.equal(readlinkSync(join(tree,'lib.dylib')),'lib.1.dylib')
 const sentinel=join(tree,'my-file')
 writeFileSync(sentinel,'keep')
 const before=lstatSync(tree)
 assert.equal(run('--install','text','--offline').status,0)
 assert.equal(lstatSync(tree).mtimeMs,before.mtimeMs)
 assert.equal(readFileSync(sentinel,'utf8'),'keep')
 assert.equal(run('--verify').status,1)
 assert.equal(run('--verify','text').status,0)
 unlinkSync(archive)
 assert.equal(run('--verify','text').status,0)
 assert.equal(run('--install','voice','--offline').status,1)
 assert.ok(!existsSync(join(local,'missing-voice')))
})
test('已装文件被同长度替换、链接改指、失去执行权限时均拒绝，不覆盖原件',macOnly,t=>{
 const {run,tree,local}=fixture(t)
 assert.equal(run('--install','text','--offline').status,0)
 const server=join(tree,'llama-server'),lib=join(tree,'lib.dylib'),weights=join(local,'model.gguf')
 chmodSync(server,0o600)
 assert.match(run('--verify','text').stderr,/执行权限/)
 chmodSync(server,0o700)
 unlinkSync(lib);symlinkSync('../model.gguf',lib)
 assert.match(run('--install','text','--offline').stderr,/链接/)
 assert.equal(readlinkSync(lib),'../model.gguf')
 writeFileSync(weights,'fake-modeX')
 assert.match(run('--verify','text').stderr,/SHA-256/)
 assert.match(run('--install','text','--offline').stderr,/SHA-256/)
 assert.equal(readFileSync(weights,'utf8'),'fake-modeX')
})
test('不完整或校验失败的原包与临时解压内容不会发布，原包和既有目录保留',macOnly,t=>{
 const {local,tree,run,archive}=fixture(t,{badTree:true})
 assert.match(run('--install','text','--offline').stderr,/SHA-256/)
 assert.equal(existsSync(tree),false)
 assert.deepEqual(readdirSync(local).sort(),['model.gguf','small.tgz'])
 const bytes=readFileSync(archive)
 bytes[0]^=1
 writeFileSync(archive,bytes)
 assert.match(run('--install','text','--offline').stderr,/SHA-256/)
 assert.equal(existsSync(tree),false)
 assert.deepEqual(readFileSync(archive),bytes)
 unlinkSync(archive)
 symlinkSync('.',tree)
 assert.match(run('--install','text','--offline').stderr,/真实目录/)
 assert.ok(lstatSync(tree).isSymbolicLink())
})

test('语音依赖仅使用独立的锁文件，不触发包脚本或项目根目录的安装',macOnly,t=>{
 const {base,script,local,run}=fixture(t)
 const name='inert-test',version='1.0.0'
 const pkg=JSON.stringify({name,version,private:true,scripts:{postinstall:'touch DO_NOT_RUN'}})
 const lock=JSON.stringify({name,version,lockfileVersion:3,requires:true,packages:{'':{name,version,hasInstallScript:true}}})
 const files={'package.json':digest(pkg),'package-lock.json':digest(lock)}
 writeFileSync(join(script,'package.json'),pkg)
 writeFileSync(join(script,'package-lock.json'),lock)
 writeFileSync(join(script,'assets.json'),JSON.stringify({...manifest,assets:[{kind:'voice',folder:'speech',files}]}))
 const result=run('--install','voice','--offline')
 assert.equal(result.status,0,result.stderr)
 assert.ok(!existsSync(join(base,'node_modules')))
 assert.ok(!existsSync(join(local,'speech','DO_NOT_RUN')))
 assert.equal(readFileSync(join(local,'speech','package-lock.json'),'utf8'),lock)
 assert.equal(run('--verify','voice').status,0)
})

// Opt-in integration. Tests the real three cached files and the two packages
// in npm's cache without writing to the live installation or allowing network.
if(process.env.YIVERSE_OFFLINE_REBUILD==='1')test('真实离线包在隔离目录完整重建并校验',macOnly,async t=>{
 const dir=temporary(t)
 for(const a of manifest.assets.filter(a=>a.file)){
  const src=resolve(root,'local/offline',a.file)
  assert.ok(lstatSync(src).isFile())
  copyFileSync(src,join(dir,a.file),constants.COPYFILE_FICLONE|constants.COPYFILE_EXCL)
 }
 const published=await offlineAssets({root:dir,install:true,offline:true})
 assert.deepEqual(published.sort(),manifest.assets.filter(a=>a.folder).map(a=>a.folder).sort())
 assert.deepEqual(await offlineAssets({root:dir}),[])
 assert.deepEqual(await offlineAssets({root:dir,install:true,offline:true}),[])
 for(const a of manifest.assets.filter(a=>a.file&&a.folder)){
  assert.deepEqual(readdirSync(join(dir,a.folder)).sort(),Object.keys(a.files).sort())
 }
})
