// This file and cli.mjs are the entire portable kit. Only Node built-ins are used.
import {createHash,createPublicKey,sign,verify} from 'node:crypto'

const CARD='yiverse-device/1', TASK='yiverse-task/1', RECEIPT='yiverse-receipt/1'
export const MAX_BYTES=16*1024
export const HOURS=[1,6,24,72]
export const ACTIONS=['claim','deliver','block']
export const ensure=(ok,message,status=400)=>{
  if(!ok)throw Object.assign(new Error(message),{status})
}
export const stamp=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex')
const hex=(s,n)=>typeof s==='string'&&s.length===n&&/^[0-9a-f]+$/.test(s)
const time=n=>Number.isSafeInteger(n)&&n>0&&n<=8640000000000000

// Fixed field order makes signatures independent of JSON indentation and key order.
// All transport records are flat. A raw file with duplicate keys is rejected.
function fields(input,names){
  let obj=input
  if(typeof input==='string'){
    ensure(Buffer.byteLength(input)<=MAX_BYTES,'JSON 文件不能超过 16 KiB')
    try{obj=JSON.parse(input)}catch{ensure(false,'请选择有效的 JSON 文件')}
    ensure(input.replace(/"(?:\\.|[^"\\])*"/gu,'').split(':').length===names.length+1,'文件有重复、多余或缺失字段')
  }
  ensure(obj&&typeof obj==='object'&&!Array.isArray(obj)&&Object.keys(obj).length===names.length&&
    names.every(k=>Object.hasOwn(obj,k)),'文件有多余或缺失字段')
  return obj
}

export function plain(value,max,optional=false){
  ensure(typeof value==='string'&&value.length<=max,'请提供不超过 '+max+' 字的纯文本')
  const s=value.replace(/\r\n?/g,'\n').trim()
  ensure(optional||s,'请补全必填文字')
  ensure(!/[\p{Cc}\p{Cf}\p{Cs}\u2028\u2029]/u.test(s.replace(/\n/g,'')),'请移除控制字符或隐藏字符')
  return s
}
export function labelOf(value){
  const label=plain(value,32)
  ensure(!label.includes('\n'),'设备别名只能写一行')
  return label
}
function encoded(bytes){return bytes.toString('base64')}
function decoded(text){
  ensure(typeof text==='string'&&text.length>0&&text.length<=128,'公钥或签名字段不完整')
  const data=Buffer.from(text,'base64')
  ensure(encoded(data)===text,'公钥或签名编码不正确')
  return data
}
function publicKey(text){
  const key=decoded(text)
  let pk
  try{pk=createPublicKey({key,type:'spki',format:'der'})}catch{ensure(false,'登记卡公钥无法读取')}
  ensure(pk.asymmetricKeyType==='ed25519'&&pk.export({type:'spki',format:'der'}).equals(key),'仅支持 Ed25519 设备公钥')
  return pk
}
const fingerprint=spki=>createHash('sha256').update(spki).digest('hex').toUpperCase().match(/.{4}/g).join('-')
export function sameFingerprint(value,expected){
  return typeof value==='string'&&value.length<=128&&value.replace(/[-:\s]/g,'').toUpperCase()===expected.replaceAll('-','')
}
function signed(data,privateKey){
  const signature=encoded(sign(null,Buffer.from(JSON.stringify(data)),privateKey))
  return {...data,signature}
}
function checked(data,signature,key){
  const bytes=decoded(signature)
  ensure(bytes.length===64&&verify(null,Buffer.from(JSON.stringify(data)),key,bytes),'签名与登记的设备或文件内容不符')
}
export function makeCard(privateKey,label){
  const spki=createPublicKey(privateKey).export({type:'spki',format:'der'})
  return signed({format:CARD,label:labelOf(label),publicKey:encoded(spki),fingerprint:fingerprint(spki)},privateKey)
}
export function readCard(input){
  const c=fields(input,['format','label','publicKey','fingerprint','signature'])
  ensure(c.format===CARD&&labelOf(c.label)===c.label,'请使用原始登记卡')
  const key=publicKey(c.publicKey)
  ensure(c.fingerprint===fingerprint(decoded(c.publicKey)),'公钥与指纹不一致')
  const card={format:CARD,label:c.label,publicKey:c.publicKey,fingerprint:c.fingerprint}
  checked(card,c.signature,key)
  return card
}

export function makePacket({ref,kind,to,version,created,expires,question,excerpt,expectation}){
  return readPacket({format:TASK,ref,kind,to,version,created,expires,question,excerpt,expectation})
}
export function readPacket(input){
  const p=fields(input,['format','ref','kind','to','version','created','expires','question','excerpt','expectation'])
  ensure(p.format===TASK&&hex(p.ref,32)&&typeof p.to==='string'&&/^([0-9A-F]{4}-){15}[0-9A-F]{4}$/.test(p.to),'任务包格式或收件指纹无效')
  ensure(p.kind==='review'?Number.isSafeInteger(p.version)&&p.version>0:p.kind==='test'&&p.version===0,'任务种类或稿号无效')
  ensure(time(p.created)&&time(p.expires)&&HOURS.includes((p.expires-p.created)/3600000),'任务有效期无效')
  for(const [name,max] of [['question',260],['excerpt',1200],['expectation',260]]){
    ensure(plain(p[name],max,name==='excerpt')===p[name],'请使用原始任务包')
  }
  return {format:TASK,ref:p.ref,kind:p.kind,to:p.to,version:p.version,created:p.created,expires:p.expires,
    question:p.question,excerpt:p.excerpt,expectation:p.expectation}
}
export function available(packet,now){
  ensure(time(now)&&now>=packet.created,'时钟早于任务创建时间，请先校准设备时间',409)
  ensure(now<packet.expires,'任务已过期，请重新开单',409)
}
export function responseText(action,text){
  ensure(ACTIONS.includes(action),'回执动作无效')
  if(action==='claim'){ensure(text==='','领取回执不能包含答复');return ''}
  const result=plain(text,3000)
  ensure(!/"format"\s*:\s*"yiverse-private\/1"|-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY-----/iu.test(result),
    '答复中疑似包含私钥，请选择普通文字稿')
  return result
}
export function makeReceipt(privateKey,packet,action,text,at){
  available(packet,at)
  const ref=packet.ref,digest=stamp(packet)
  return signed({format:RECEIPT,ref,digest,action,at,text:responseText(action,text)},privateKey)
}
export function readReceipt(input){
  const r=fields(input,['format','ref','digest','action','at','text','signature'])
  ensure(r.format===RECEIPT&&hex(r.ref,32)&&hex(r.digest,64)&&time(r.at),'回执格式无效')
  ensure(responseText(r.action,r.text)===r.text,'请导入设备导出的原始回执')
  decoded(r.signature)
  return {format:RECEIPT,ref:r.ref,digest:r.digest,action:r.action,at:r.at,text:r.text,signature:r.signature}
}
export function verifyReceipt(receipt,packet,publicText,now){
  const {signature,...data}=receipt
  ensure(receipt.ref===packet.ref&&receipt.digest===stamp(packet),'回执与原始任务包不一致',409)
  checked(data,signature,publicKey(publicText))
  available(packet,now)
  ensure(receipt.at>=packet.created&&receipt.at<=now,'签收时间不在有效范围内，请校准两台设备时间',409)
}
