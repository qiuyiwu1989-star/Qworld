// Run the preceding release on temporary data before reopening the same DB.
// Both processes use ephemeral ports. No default installation or port is read.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {randomUUID} from 'node:crypto'
import {mkdirSync,mkdtempSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {setTimeout as wait} from 'node:timers/promises'
import {createLibrary} from '../src/library/index.js'
import {continuityRequest,resumeProject,projectAt} from '../src/shared/continuity.js'
import {serve,release} from '../server.mjs'
import {resolveBuild} from './switch-build.mjs'

process.umask(0o077)
const root=fileURLToPath(new URL('..',import.meta.url))
process.chdir(root)
mkdirSync('local',{recursive:true})
const work=mkdtempSync(join(root,'local','upgrade-check-')),source=join(work,'source'),folder=join(work,'data')
mkdirSync(source)
let app
const settings={port:0,providers:[],history:{items:[],at:''},folder,library:createLibrary([]),
 model:()=>assert.fail('不应调用任何模型')}
const post=(name,args)=>app.engine.action(name,args)
const state=()=>app.engine.getState()
const read=(path,body)=>fetch(app.origin+path,{method:body?'POST':'GET',redirect:'error',signal:AbortSignal.timeout(3500),
 headers:{origin:app.origin,'content-type':'application/json','x-isle-key':app.key},body:body?JSON.stringify(body):undefined})
const api=async(route,body)=>{
 const res=await read('/api/'+route,body)
 assert.equal(res.status,200,route)
 return res.json()
}
const ping=async()=>{
 try{return (await read('/ping')).ok}catch(e){if(e.cause?.code==='ECONNREFUSED')return false;throw e}
}
try{
 const binary=execFileSync('git',['archive','e5189ba','src','Qworld','package.json','server.mjs'],{maxBuffer:96*1024*1024})
 execFileSync('tar',['-xf','-','-C',source],{input:binary})
 const previous=await import(pathToFileURL(join(source,'server.mjs')))
 app=await previous.serve(settings)
 const team=['hermes','fande'],venueId=randomUUID()
 const projectId=post('project',{action:'create',name:'试课观察',goal:'看清两次观察的不同',lead:'hermes',team,due:''}).id
 const place={id:randomUUID(),name:'试课岛',seed:128,biome:'coast',plots:[
  {venueId,slot:'center',name:'书屋',kind:'library',color:'mint',action:'library',host:'fande'}]}
 app.engine.applyBuild({island:place,version:0,remove:false})
 const jobId=post('submit',{type:'task',skill:'notes',title:'第一节课',context:'决定分享观察笔记。\n待办 制作日记本。',goal:'梳理决定和待办',
  owner:team[0],team,projectId,projectUpdated:state().projects[0].updated,provider:'local'}).id
 for(let i=0;i<200&&state().jobs[0].status!=='ready';i++)await wait(5)
 assert.equal(state().jobs[0].status,'ready')
 const initial=await api('backup'),key=app.key
 assert.ok(!initial.state.continuity)
 const oldPage=initial.state.jobs[0].versions[0].output
 assert.equal(await resolveBuild({mode:'--version-state',release,api,ping}),'legacy')
 assert.equal(await resolveBuild({release,api,ping}),'legacy')
 assert.deepEqual(await api('backup').then(b=>b.state),initial.state)
 console.log('通过 · 旧版真实代码建立临时手帐，普通启动保留旧实例')
 assert.equal(await resolveBuild({mode:'--switch',release,api,ping}),'boot')
 app=await serve(settings)
 assert.equal(app.key===key,true,'安装身份未复用')
 assert.equal((await api('revision')).release,release)
 assert.equal(await resolveBuild({mode:'--switch',release,api,ping}),'current')
 assert.deepEqual((await api('backup')).state,initial.state,'升级前后初始数据应相同')
 const save=(action,fields)=>post('continuity',continuityRequest(state(),action,{projectId,...fields}))
 save('link',{venueId})
 save('bookmark',{jobId,n:1,question:'一周后怎样复验？'})
 app.close()
 app=await serve(settings)
 assert.equal(resumeProject(state(),projectId).version.output,oldPage)
 assert.equal(projectAt(state(),venueId).id,projectId)
 console.log('通过 · 沿用原服务身份、数据库、项目、岛屿与稿件，留书签后重启可读')
 post('restore',{backup:initial,digest:initial.digest,revision:state().revision})
 assert.equal(resumeProject(state(),projectId).bookmark,null)
 assert.equal(state().jobs[0].versions[0].output,oldPage)
 const old=post('rollbackInfo',{})
 post('rollback',{digest:old.digest,revision:state().revision})
 assert.equal(resumeProject(state(),projectId).bookmark.question,'一周后怎样复验？')
 assert.equal(projectAt(state(),venueId).id,projectId)
 console.log('通过 · 原版备份可恢复，撤回恢复后书签和岛上场所重新出现')
}finally{
 app?.close()
 rmSync(work,{recursive:true,force:true})
}
