// Standalone, opt-in installer. Importing this module never starts an install.
import {createHash} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import {constants,createReadStream,copyFileSync,linkSync,lstatSync,mkdirSync,mkdtempSync,
 readFileSync,readlinkSync,realpathSync,renameSync,rmSync} from 'node:fs'
import {homedir} from 'node:os'
import {dirname,join,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {cliNetwork} from '../../src/bridge/network.js'

const here=dirname(fileURLToPath(import.meta.url))
const destination=resolve(here,'../../local/offline')
const catalog=JSON.parse(readFileSync(join(here,'assets.json'),'utf8'))
const usage='用法  node scripts/offline/install.mjs --verify [text|voice|all]\n      node scripts/offline/install.mjs --install [text|voice|all] [--offline]'
const validKind=kind=>['text','voice','all'].includes(kind)
const entry=path=>lstatSync(path,{throwIfNoEntry:false})
function requireThat(ok,message){if(!ok)throw Error(message)}

export function parseArgs(args){
 const [mode='--verify',...rest]=args
 const offline=rest.includes('--offline')
 const kinds=rest.filter(a=>a!=='--offline')
 const kind=kinds[0]??'all'
 requireThat(['--verify','--install'].includes(mode)&&(!offline||mode==='--install')&&
  kinds.length<=1&&rest.length===kinds.length+Number(offline)&&validKind(kind),usage)
 return {install:mode==='--install',kind,offline}
}

function folder(path,create=false){
 if(!entry(path)&&create)mkdirSync(path,{mode:0o700})
 requireThat(entry(path)?.isDirectory(),'需要真实目录，不能使用符号链接或普通文件  '+path)
}
async function fingerprint(path,expected,bytes){
 const st=entry(path)
 if(expected.startsWith('link:')){
  requireThat(st?.isSymbolicLink()&&readlinkSync(path)===expected.slice(5),'动态库链接缺失或指向错误  '+path)
  return
 }
 requireThat(st?.isFile(),'文件缺失或不是普通文件  '+path)
 if(bytes!==undefined)requireThat(st.size===bytes,'文件大小不符  '+path)
 const hash=createHash('sha256')
 const stream=createReadStream(path,{highWaterMark:1024*1024,flags:constants.O_RDONLY|constants.O_NOFOLLOW})
 for await(const chunk of stream)hash.update(chunk)
 requireThat(hash.digest('hex')===expected,'SHA-256 校验失败  '+path)
}
async function verifyTree(root,a){
 const base=join(root,a.folder)
 folder(base)
 for(const [name,sum] of Object.entries(a.files)){
  let parent=base
  for(const part of name.split('/').slice(0,-1)){
   parent=join(parent,part)
   folder(parent)
  }
  const path=join(base,name)
  await fingerprint(path,sum)
  if(name==='llama-server')requireThat(entry(path).mode&0o100,'llama-server 缺少执行权限')
 }
}

function run(command,args,cwd,env,timeout,message){
 try{
  execFileSync(command,args,{cwd,env,timeout,shell:false,stdio:['ignore','ignore','pipe']})
 }catch(e){
  // Never echo redirected asset URLs, proxy details or npm's local error logs.
  const reason=e.code??e.signal??e.status??'失败'
  throw Error(message+'（'+reason+'）')
 }
}
function environment(stage,online){
 return {HOME:stage,TMPDIR:stage,PATH:[dirname(process.execPath),'/usr/local/bin','/opt/homebrew/bin','/usr/bin','/bin'].join(':'),
  LANG:'en_US.UTF-8',COPYFILE_DISABLE:'1',...(online?cliNetwork():{})}
}
function download(stage,a){
 run('/usr/bin/curl',['--disable','--fail','--location','--silent','--show-error','--proto','=https',
  '--proto-redir','=https','--max-redirs','8','--retry','2','--connect-timeout','30','--max-time','3600',
  '--max-filesize',String(a.bytes),'--output',join(stage,a.file),a.url],
  stage,environment(stage,true),3800000,'下载失败，请检查网络、剩余空间或手动准备 '+a.file)
}
function unpack(stage,a,archive){
 // Extract the allowlist verbatim from an already verified, version-pinned tarball.
 const files=Object.keys(a.files).map(name=>a.folder+'/'+name)
 folder(join(stage,a.folder),true)
 run('/usr/bin/tar',['-xf',archive,'-C',stage,'--no-same-owner','--no-same-permissions','--',...files],
  stage,environment(stage,false),180000,'无法解压 '+a.file)
}
async function installSpeech(stage,a,offline){
 const dir=join(stage,a.folder)
 folder(dir,true)
 for(const file of ['package.json','package-lock.json']){
  const path=join(dir,file)
  copyFileSync(join(here,file),path,constants.COPYFILE_EXCL)
  await fingerprint(path,a.files[file])
 }
 // Use the two pinned packages from npm's cache in offline mode. The user's
 // .npmrc, credentials and lifecycle scripts are never needed by this install.
 const env={...environment(stage,!offline),npm_config_cache:process.env.npm_config_cache||join(homedir(),'.npm'),
  npm_config_userconfig:'/dev/null',npm_config_globalconfig:join(stage,'empty.npmrc'),
  npm_config_registry:'https://registry.npmjs.org/',npm_config_update_notifier:'false',npm_config_logs_max:'0'}
 run('npm',['ci','--ignore-scripts','--no-audit','--no-fund','--include=optional',...(offline?['--offline']:[])],
  dir,env,180000,offline?'离线语音依赖安装失败，请检查 npm 缓存是否齐全':'语音依赖安装失败，请检查 npm 与网络')
}

// The CLI always uses the project's own folder. A separate root is only for
// independent tests, which never write to the real installation.
export async function offlineAssets({kind='all',install=false,offline=false,root=destination,log=()=>{}}={}){
 requireThat(validKind(kind)&&typeof install==='boolean'&&typeof offline==='boolean',usage)
 requireThat(process.platform===catalog.platform&&process.arch===catalog.arch,'仅支持 Apple 芯片的 macOS 和 ARM64 版 Node.js。')
 root=resolve(root)
 folder(dirname(root),install)
 folder(root,install)
 const missing=[],problems=[]
 const assets=catalog.assets.filter(a=>kind==='all'||a.kind===kind)
 // Verify every existing part before preparing anything. A missing cache is
 // harmless when the full installed tree can be verified independently.
 for(const a of assets){
  try{
   const cache=a.file&&join(root,a.file)
   const cached=cache&&entry(cache)
   if(cached)await fingerprint(cache,a.sha256,a.bytes)
   if(a.folder&&entry(join(root,a.folder)))await verifyTree(root,a)
   else if(a.folder||!cached){
    requireThat(install,'缺少组件  '+(a.folder||a.file))
    requireThat(!offline||!a.file||cached,'离线安装缺少原包  '+a.file)
    missing.push({a,cached:Boolean(cached)})
    continue
   }
   log('已核对  '+(a.folder||a.file))
  }catch(e){problems.push(e.message)}
 }
 requireThat(!problems.length,problems.join('\n'))
 if(!missing.length)return []
 const stage=mkdtempSync(join(root,'.prepare-'))
 const publish=[]
 try{
  for(const {a,cached} of missing){
   log('正在准备  '+(a.folder||a.file))
   if(a.file&&!cached){
    download(stage,a)
    await fingerprint(join(stage,a.file),a.sha256,a.bytes)
    publish.push(a.file)
   }
   if(a.folder){
    if(a.file)unpack(stage,a,join(cached?root:stage,a.file))
    else await installSpeech(stage,a,offline)
    await verifyTree(stage,a)
    publish.push(a.folder)
   }
  }
  // Publish only after all selected assets pass. Only our private staging
  // directory is ever removed. Existing user files are never force-replaced.
  for(const name of publish)requireThat(!entry(join(root,name)),'目标已存在，请重新校验  '+name)
  for(const name of publish){
   const from=join(stage,name),to=join(root,name)
   if(entry(from).isDirectory())renameSync(from,to)
   else linkSync(from,to)
   log('已安装并校验  '+name)
  }
  return publish
 }finally{rmSync(stage,{recursive:true,force:true})}
}

if(import.meta.main??(process.argv[1]&&realpathSync(process.argv[1])===fileURLToPath(import.meta.url))){
 try{
  if(process.argv.length===3&&process.argv[2]==='--help')console.log(usage)
  else{
   process.umask(0o077)
   const options=parseArgs(process.argv.slice(2))
   await offlineAssets({...options,log:console.log})
   console.log('离线组件文件校验通过。未启动模型或麦克风。')
  }
 }catch(e){console.error(e.message);process.exitCode=1}
}
