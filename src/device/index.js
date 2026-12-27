// Island-side ledger. This module has no transport, model or access to a device's private key.
import {DatabaseSync} from 'node:sqlite'
import {randomBytes} from 'node:crypto'
import {mkdirSync,chmodSync} from 'node:fs'
import {join} from 'node:path'
import {roster} from '../shared/catalog.js'
import {screen} from '../exchange/protocol.js'
import {ensure,HOURS,stamp,readCard,sameFingerprint,makePacket,readReceipt,verifyReceipt} from './wire.mjs'

const nonce=()=>randomBytes(16).toString('hex')
const validId=id=>typeof id==='string'&&/^[a-f0-9]{32}$/.test(id)
const activeRole=(state,id)=>roster.some(r=>r.id===id)||state.guests?.some(g=>g.id===id&&g.status==='active')
const publicDevice=({id,label,role,fingerprint,created,revoked})=>({id,label,role,fingerprint,created,revoked})
const publicReceipt=({action,text,at})=>({action,text,at})
const closed={revoked:'任务已撤回或设备、岗位已停用',changed:'委托或稿件内容已变化，请重新开单',
  expired:'任务已过期或时钟异常',delivered:'已经交付，不能重复签收',blocked:'已报告阻塞，不能重复签收'}

// Keep the binding local. Even a restored draft with the same ID and ordinal must
// still match its title, input, content, provenance and recorded reviewer steps.
function edition(state,id,n){
  const job=state.jobs.find(j=>j.id===id),v=job?.versions?.at(-1)
  if(!v||job.type==='chat'||!['ready','changes','accepted','rejected'].includes(job.status)||
    !Number.isSafeInteger(n)||n!==v.n||n!==job.versions.length||!v.output?.trim())return null
  return stamp([job.id,job.type,job.skill,job.owner,job.team,job.title,job.goal,job.context,job.sourceIds,job.status,v])
}
function status(ticket,device,state,now){
  if(ticket.result)return ticket.result.action==='deliver'?'delivered':'blocked'
  if(ticket.revoked||!device||device.revoked||!activeRole(state,device.role))return 'revoked'
  const p=ticket.packet
  if(p.kind==='review'&&edition(state,ticket.job,p.version)!==ticket.tag)return 'changed'
  if(now<p.created||now>=p.expires)return 'expired'
  return ticket.claim?'claimed':'open'
}
function publicText(input,max,optional=false){
  try{return screen(input,max,optional)}catch(e){ensure(false,e.message)}
}
function unpack(row){
  return {...row,packet:JSON.parse(row.packet),claim:row.claim&&JSON.parse(row.claim),result:row.result&&JSON.parse(row.result)}
}

export function createRelay({folder,getState,clock=Date.now}){
  ensure(typeof folder==='string'&&folder&&typeof getState==='function','请提供独立的接力存储目录和只读手帐入口')
  mkdirSync(folder,{recursive:true,mode:0o700})
  const file=join(folder,'relay.sqlite'),db=new DatabaseSync(file)
  try{
    chmodSync(file,0o600)
    db.exec('PRAGMA busy_timeout=3000; PRAGMA synchronous=FULL; PRAGMA secure_delete=ON; '+
      'CREATE TABLE IF NOT EXISTS devices(id TEXT PRIMARY KEY,label TEXT,role TEXT,fingerprint TEXT UNIQUE,publicKey TEXT,created INTEGER,revoked INTEGER);'+
      'CREATE TABLE IF NOT EXISTS tickets(ref TEXT PRIMARY KEY,device TEXT,job TEXT,tag TEXT,packet TEXT,revoked INTEGER,claim TEXT,result TEXT);')
  }catch(e){db.close();throw e}
  let stopped=false
  const previews=new Map()
  function remember(kind,data,now){
    for(const [key,item] of previews)if(now>=item.until)previews.delete(key)
    if(previews.size>=64)previews.delete(previews.keys().next().value)
    const key=nonce()
    previews.set(key,{kind,data:structuredClone(data),until:now+300000})
    return key
  }
  function take(kind,key,now){
    const item=previews.get(key)
    ensure(item&&item.kind===kind&&now<item.until,'确认已使用或过期，请重新预览',409)
    previews.delete(key)
    return item.data
  }
  const findDevice=id=>validId(id)&&db.prepare('SELECT * FROM devices WHERE id=?').get(id)
  function lookup(ref){
    const row=validId(ref)&&db.prepare('SELECT * FROM tickets WHERE ref=?').get(ref)
    ensure(row,'没有找到此接力单，请回到发出任务的工作区',404)
    return unpack(row)
  }
  function live(ticket,state,now){
    const device=findDevice(ticket.device)
    const current=status(ticket,device,state,now)
    ensure(!closed[current],closed[current],409)
    return device
  }
  function validateReceipt(receipt,state,now){
    const ticket=lookup(receipt.ref),device=live(ticket,state,now)
    verifyReceipt(receipt,ticket.packet,device.publicKey,now)
    if(receipt.action==='claim')ensure(!ticket.claim,'已经领取，不能重复签收',409)
    else{
      ensure(ticket.claim,'请先导入领取回执，再导入交付或阻塞回执',409)
      ensure(receipt.at>=ticket.claim.at,'交回时间早于领取时间',409)
    }
    return ticket
  }
  function list(){
    ensure(!stopped,'接力记录已关闭',503)
    const state=getState(),now=clock()
    const devices=db.prepare('SELECT * FROM devices ORDER BY rowid DESC').all().map(publicDevice)
    const byId=new Map(devices.map(d=>[d.id,d]))
    const tickets=db.prepare('SELECT * FROM tickets ORDER BY rowid DESC').all().map(unpack).map(t=>{
      const {kind,version,created,expires}=t.packet
      return {ref:t.ref,device:t.device,kind,job:t.job,version,created,expires,packet:t.packet,digest:stamp(t.packet),
        state:status(t,byId.get(t.device),state,now),receipts:[t.claim,t.result].filter(Boolean).map(publicReceipt)}
    })
    return {devices,tickets}
  }
  function run(kind,b,state,now){
    if(kind==='card'||kind==='bind'){
      const card=readCard(b.card)
      const {label,fingerprint,publicKey}=card
      if(kind==='card')return {label,fingerprint}
      ensure(sameFingerprint(b.fingerprint,fingerprint),'请对照设备屏幕核实完整公钥指纹')
      ensure(activeRole(state,b.role),'请选择现有岗位或已转正的成员')
      ensure(!db.prepare('SELECT id FROM devices WHERE fingerprint=?').get(fingerprint),'该设备已登记或已解除。若需重新接入，请生成新的设备密钥。',409)
      const id=nonce()
      db.prepare('INSERT INTO devices VALUES (?,?,?,?,?,?,0)').run(id,label,b.role,fingerprint,publicKey,now)
      return publicDevice(findDevice(id))
    }
    if(kind==='unbind'){
      const device=findDevice(b.id)
      ensure(device&&!device.revoked,'设备不存在或已经解除绑定',409)
      db.prepare('UPDATE devices SET revoked=? WHERE id=?').run(now,b.id)
      return {id:b.id}
    }
    if(kind==='preview'){
      const device=findDevice(b.device)
      ensure(device&&!device.revoked&&activeRole(state,device.role),'设备未登记或岗位已停用',409)
      ensure(b.kind==='review'||b.kind==='test','请选择审阅或单次试题')
      ensure(HOURS.includes(b.hours),'有效期可选 1、6、24 或 72 小时')
      const review=b.kind==='review',job=review?b.job:'',version=review?b.version:0
      const tag=review?edition(state,job,version):''
      if(review)ensure(tag,'请选择已有交付内容的当前稿件，稿号或状态可能已变化',409)
      else ensure(!b.job&&!b.version,'单次试题不应关联任务')
      const packet=makePacket({ref:nonce(),kind:b.kind,to:device.fingerprint,version,created:now,expires:now+b.hours*3600000,
        question:publicText(b.question,260),excerpt:publicText(b.excerpt??'',1200,true),expectation:publicText(b.expectation,260)})
      const key=remember('issue',{device:b.device,job,tag,packet},now)
      return {key,packet,digest:stamp(packet)}
    }
    if(kind==='issue'){
      const ticket=take(kind,b.key,now)
      live(ticket,state,now)
      const {device,job,tag,packet}=ticket
      db.prepare('INSERT INTO tickets VALUES (?,?,?,?,?,0,NULL,NULL)').run(packet.ref,device,job,tag,JSON.stringify(packet))
      return {packet,digest:stamp(packet)}
    }
    if(kind==='revoke'){
      const ticket=lookup(b.ref)
      ensure(!ticket.result&&!ticket.revoked,'接力已结束或撤回',409)
      db.prepare('UPDATE tickets SET revoked=? WHERE ref=?').run(now,b.ref)
      return {ref:b.ref}
    }
    if(kind==='inspect'){
      const receipt=readReceipt(b.receipt)
      const ticket=validateReceipt(receipt,state,now)
      return {key:remember('receive',receipt,now),ref:receipt.ref,device:ticket.device,...publicReceipt(receipt)}
    }
    if(kind==='receive'){
      const receipt=take(kind,b.key,now)
      validateReceipt(receipt,state,now)
      const sql=receipt.action==='claim'?'UPDATE tickets SET claim=? WHERE ref=?':'UPDATE tickets SET result=? WHERE ref=?'
      db.prepare(sql).run(JSON.stringify(receipt),receipt.ref)
      return {ref:receipt.ref,...publicReceipt(receipt)}
    }
    ensure(false,'没有这项接力操作',404)
  }
  function action(kind,body){
    ensure(!stopped,'接力记录已关闭',503)
    ensure(body&&typeof body==='object'&&!Array.isArray(body),'接力请求格式错误')
    const writes=['bind','unbind','issue','receive','revoke'].includes(kind)
    if(writes)db.exec('BEGIN IMMEDIATE')
    try{
      const data=run(kind,body,getState(),clock())
      if(writes)db.exec('COMMIT')
      return data
    }catch(e){
      if(writes)db.exec('ROLLBACK')
      throw e
    }
  }
  return {list,action,close(){if(!stopped){stopped=true;previews.clear();db.close()}}}
}
