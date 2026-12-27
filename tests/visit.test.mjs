import test from 'node:test'
import assert from 'node:assert/strict'
import {createVisits} from '../src/visit/server.mjs'
import {resolve} from 'node:path'
const post=(origin,url,key,from=origin)=>fetch(origin+url,{method:'POST',headers:{'x-visit':key,origin:from},signal:AbortSignal.timeout(2000)})
test('参观仅在本机独立端口接受一人，无业主存档入口，重复或过期入口立即失效',async t=>{
 let now=Date.now()
 const visits=createVisits(resolve('dist'),()=>now)
 t.after(()=>visits.close())
 assert.deepEqual(visits.info(),{open:false})
 await assert.rejects(visits.begin('home'))
 const show=await visits.begin('reading'),url=new URL(show.url),key=url.hash.slice(1)
 assert.equal(url.hostname,'127.0.0.1')
 assert.equal(show.expires-now,15*60000)
 assert.ok(!JSON.stringify(visits.info()).includes(key))
 await assert.rejects(visits.begin('makers'))
 assert.equal((await post(url.origin,'/enter',key,'http://other.invalid')).status,403)
 const entry=await post(url.origin,'/enter',key)
 assert.equal(entry.status,200)
 const details=await entry.json()
 assert.deepEqual(Object.keys(details).sort(),['expires','place','token'])
 assert.equal(details.place,'reading')
 assert.equal((await post(url.origin,'/enter',key)).status,403)
 assert.equal((await post(url.origin,'/active',key)).status,403)
 assert.ok((await post(url.origin,'/active',details.token)).ok)
 assert.equal(visits.info().entered,true)
 for(const path of ['/api/launch','/api/state','/api/backup','/api/submit','/api/history','/app.js','/plan','/local/session']){
  assert.equal((await fetch(url.origin+path)).status,404)
  assert.equal((await post(url.origin,path,details.token)).status,404)
 }
 assert.throws(()=>visits.revoke('stale'),/更换/)
 now+=15*60000+1
 assert.equal((await post(url.origin,'/active',details.token)).status,410)
 assert.equal(visits.info().open,false)
 const next=await visits.begin('memories')
 assert.throws(()=>visits.revoke(show.id),/更换/)
 assert.equal(visits.revoke(next.id).open,false)
 assert.equal(visits.info().open,false)
})
