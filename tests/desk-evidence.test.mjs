// Synthetic island and a disposable server, never the resident's own workspace.
import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {tables,deskHint,markedVenues} from '../src/shared/desks.js'
import {roleEvidence} from '../src/device/evidence.js'
import {createLibrary} from '../src/library/index.js'
import {serve} from '../server.mjs'

const hidden='项目私有问题不随建议走'
const job=(id,change={})=>({id,title:hidden,team:['fande'],skill:'research',status:'accepted',type:'task',
 versions:[{n:1,status:'accepted',output:hidden,steps:[{actor:'fande',tool:'本机千问',output:hidden}]}],...change})
const sample=()=>({projects:[{id:'p',status:'open',name:hidden,tasks:['a','b','c']}],
 jobs:[job('a'),job('b'),job('c',{skill:'brief'})],
 atlas:{islands:['1','2','3'].map((id,i)=>({id,name:'同名岛',plots:[{slot:'center',name:'同名书屋',venueId:i?id:undefined}]}))}})
test('海图只显示关联了书签的场所编号。共享一页、移位、解关联和撤销不会泄漏项目名或问题',()=>{
 const s=sample(),link=venueId=>({venueId,projectId:'p'})
 assert.equal(markedVenues(s).size,0)
 s.continuity={links:[link('2'),link('3'),{venueId:'4',projectId:'unrelated'}],bookmarks:[]}
 assert.equal(markedVenues(s).size,0)
 s.continuity.bookmarks.push({projectId:'p',jobId:'a',n:1,question:hidden})
 assert.deepEqual([...markedVenues(s)],['2','3'])
 s.atlas.islands[1].plots[0].slot='north-left'
 assert.deepEqual([...markedVenues(s)],['2','3'])
 s.continuity.links.shift()
 assert.deepEqual([...markedVenues(s)],['3'])
 s.continuity.bookmarks.pop()
 assert.equal(markedVenues(s).size,0)
})
test('同一名字不等于同一地方，旧场所先确认改建，关联和迁移认场所编号',()=>{
 const s=sample()
 assert.deepEqual(tables(s).map(t=>t.venueId),['2','3'])
 s.continuity={links:[{projectId:'p',venueId:'2'}]}
 assert.deepEqual(tables(s).map(t=>t.project?.id),['p',undefined])
 s.atlas.islands[2].plots.push({...s.atlas.islands[1].plots.pop(),slot:'north-right',name:'移走'})
 const moved=tables(s).find(t=>t.project)
 assert.equal(moved.name,'移走')
 assert.equal(moved.region,'north')
 assert.equal(moved.project.id,'p')
 assert.equal(deskHint(s,s.projects[0]),null)
})
test('建议基于至少两份不同的采纳稿，排除演练、试岗、未核实、仅检索及项目外委托',()=>{
 const s=sample(),p=s.projects[0],before=structuredClone(s)
 const plan=deskHint(s,p)
 assert.deepEqual(plan.ids,['a','b','c'])
 assert.equal(plan.kind,'书屋')
 assert.ok(!JSON.stringify(plan).includes(hidden))
 assert.deepEqual(s,before)
 assert.equal(deskHint(s,{...p,status:'closed'}),null)
 const piece=job('b').versions[0]
 for(const change of [{pair:'duo'},{trial:true},{demo:true},{test:true},{simulated:true},{status:'ready'},{type:'chat'},{versions:[]},
  {versions:[{...piece,flags:['待核实']}]},{versions:[{...piece,steps:[{actor:'fande',tool:'本机书架 · 选文',output:hidden}]}]}]){
  const small={...s,jobs:[job('a'),job('a'),job('b',change),job('d')]}
  assert.equal(deskHint(small,p),null,JSON.stringify(change))
 }
})
test('设备证明区分已撤回和过期，只给相应岗位的八张近单，不复制签收正文或秘密',()=>{
 const devices=[{id:'a',label:'北岸',role:'fande',fingerprint:hidden},{id:'b',label:'南岸',role:'fande',revoked:4},{id:'c',role:'claude',label:hidden}]
 const tickets=Array.from({length:11},(_,i)=>({ref:'r'+i,device:i===10?'c':i===9?'b':'a',kind:'test',packet:hidden,digest:hidden,
  state:i===9?'revoked':i===8?'expired':'claimed',created:i,expires:100+i,receipts:i<8?[{at:10+i,text:hidden}]:[]}))
 const report=roleEvidence({devices,tickets},'fande',789)
 assert.equal(report.count,10)
 assert.equal(report.receipts.length,8)
 assert.deepEqual(report.active,['北岸'])
 assert.equal(report.retired,1)
 assert.equal(report.receipts[0].at,17)
 assert.doesNotMatch(JSON.stringify(report),new RegExp(hidden))
 assert.deepEqual(roleEvidence({devices,tickets:tickets.slice(8)},'fande').receipts.map(t=>t.state),['revoked','expired'])
})
test('只有本人可核对现役岗位，无设备不会新建接力库，未登记不得推断独立端',async t=>{
 const folder=mkdtempSync(join(tmpdir(),'yi-receipt-'))
 const app=await serve({folder,port:0,history:{at:'',items:[]},library:createLibrary([]),providers:[]})
 t.after(async()=>{await app.close();rmSync(folder,{recursive:true,force:true})})
 const read=(params='role=fande',headers={'x-isle-key':app.key})=>fetch(app.origin+'/api/role-evidence?'+params,{headers,redirect:'error'})
 assert.equal((await read(undefined,{})).status,401)
 assert.equal((await read('',{origin:'https://example.invalid','x-isle-key':app.key})).status,403)
 for(const params of ['','role=unknown','role=fande&role=claude','role=fande&packet=1'])assert.equal((await read(params)).status,404,params)
 const r=await read()
 assert.equal(r.status,200)
 const body=await r.json()
 assert.equal(body.count,0)
 assert.deepEqual(body.active,[])
 assert.equal(existsSync(join(folder,'device','relay.sqlite')),false)
})
