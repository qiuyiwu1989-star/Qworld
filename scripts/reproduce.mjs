// Rebuild a committed tree in isolation. No application start, account, or remote repository.
import {strict as assert} from 'node:assert'
import {execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {join,resolve} from 'node:path'
import {mkdtempSync,rmSync,readdirSync,readFileSync,lstatSync,existsSync} from 'node:fs'
import {tmpdir} from 'node:os'

process.umask(0o077)
const root=fileURLToPath(new URL('..',import.meta.url))
const website=resolve(root,'../qiuyiwu.com')
const out=join(root,'dist')
const run=(cwd,file,args)=>execFileSync(file,args,{cwd,encoding:'utf8',timeout:90000,
 stdio:['ignore','pipe','pipe'],env:{...process.env,GIT_TERMINAL_PROMPT:'0',GIT_NO_LAZY_FETCH:'1',npm_config_offline:'true'}})
const head=run(root,'git',['rev-parse','HEAD']).trim()
const revision=head.slice(0,9)
const clean=()=>assert(!run(root,'git',['status','--porcelain=v1','--untracked-files=normal']),'请在源码提交后复建。')
clean()
assert(existsSync(website),'请提供同级 qiuyiwu.com 公开资料源。')
const tracked=run(root,'git',['ls-files','-z']).split('\0').filter(Boolean)
assert(!tracked.some(f=>/^(local|node_modules|dist|预览|懿世界\.app)\/|(^|\/)\.env|\.sqlite(-wal|-shm)?$/.test(f)),'源码中混入运行数据')
const copy=mkdtempSync(join(tmpdir(),'yi-rebuild-'))
let phase='检出提交'
function match(name){
 const a=join(copy,name),b=join(root,name)
 assert(lstatSync(a).isFile()&&lstatSync(b).isFile(),name+' 不是普通文件')
 assert(readFileSync(a).equals(readFileSync(b)),name+' 与当前结果不一致')
}
function zipped(where){
 const names=run(where,'unzip',['-Z1','dist/device.zip']).trim().split('\n').sort()
 assert.deepEqual(names,['README.md','cli.mjs','wire.mjs'])
 return names.map(name=>run(where,'unzip',['-p','dist/device.zip',name]))
}
try{
 console.log('复建本机提交 '+revision)
 run(root,'git',['clone','-q','--local','--no-hardlinks',root,copy])
 assert.equal(head,run(copy,'git',['rev-parse','HEAD']).trim())
 assert(!existsSync(join(copy,'local')),'副本含非源码数据')
 phase='离线恢复依赖'
 run(copy,'npm',['ci','--offline','--no-audit','--no-fund'])
 phase='构建并对照'
 run(copy,process.execPath,['scripts/build.mjs'])
 const files=readdirSync(join(copy,'dist')).sort()
 assert.deepEqual(files,readdirSync(out).sort(),'构建目录的文件清单不一致')
 for(const f of files)if(f!=='device.zip')match('dist/'+f)
 const original=zipped(root)
 assert(zipped(copy).every((body,i)=>body===original[i]),'设备包内容不一致')
 match('建设计划.html')
 match('建设计划.md')
 phase='Qworld 单文件和独立包复建'
 run(copy,process.execPath,['scripts/build-qworld.mjs'])
 match('预览/Qworld.html')
 const version=JSON.parse(readFileSync(join(copy,'Qworld/package.json'),'utf8')).version
 match('预览/Qworld-'+version+'.zip')
 phase='公开书架和作品重建'
 for(const script of ['build','build-links'])run(copy,process.execPath,['src/library/'+script+'.mjs',website])
 for(const f of ['library.json','library-links.json'])match('local/'+f)
 phase='基线和版本核对'
 run(copy,process.execPath,['src/eval/run.mjs','--check'])
 assert(!run(copy,'git',['status','--porcelain=v1','--untracked-files=normal']),'按提交构建后源码有变化')
 clean()
 assert.equal(head,run(root,'git',['rev-parse','HEAD']).trim())
 console.log('通过 · 离线安装、'+files.length+' 个构建文件、两份建设计划、Qworld 单文件与独立包、公开索引、作品引文和同题复测。临时副本将移除。')
}catch(e){
 console.error('未完成 · '+phase+(phase==='离线恢复依赖'?'。请先在本机备齐 package-lock.json 对应的 npm 缓存。':e.code==='ERR_ASSERTION'?'。'+e.message.split('\n')[0]:'。请核对本机依赖与公开资料源。'))
 process.exitCode=1
}finally{
 rmSync(copy,{recursive:true,force:true})
}
