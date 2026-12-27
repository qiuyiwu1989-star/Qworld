#!/usr/bin/env node
// Portable, manual and offline. No network, model or shell access is used.
import {generateKeyPairSync,createPrivateKey} from 'node:crypto'
import {mkdirSync,existsSync,readFileSync,writeFileSync,statSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {createInterface} from 'node:readline/promises'
import {MAX_BYTES,ensure,responseText,labelOf,stamp,makeCard,readPacket,available,makeReceipt} from './wire.mjs'

const help=[
  '懿世界 · 设备接力　使用 Node.js 24 或更新版本',
  '  node cli.mjs init <设备目录> <设备别名> <登记卡.json>',
  '  node cli.mjs card <设备目录> <登记卡.json>',
  '  node cli.mjs show <设备目录> <任务.json>',
  '  node cli.mjs claim <设备目录> <任务.json> <领取.json>',
  '  node cli.mjs deliver <设备目录> <任务.json> <答复.txt> <交付.json>',
  '  node cli.mjs block <设备目录> <任务.json> <原因.txt> <阻塞.json>',
  '只转交公开登记卡、任务包和回执。设备目录内有私钥，切勿分享。',
].join('\n')
const nouns={claim:'领取',deliver:'交付',block:'报告阻塞'}
function readText(path){
  const info=statSync(path)
  ensure(info.isFile()&&info.size>0&&info.size<=MAX_BYTES,'请使用不超过 16 KiB 的非空 UTF-8 文件')
  try{return new TextDecoder('utf-8',{fatal:true}).decode(readFileSync(path))}
  catch{ensure(false,'无法读取文件，请检查 UTF-8 编码')}
}
function save(path,record){
  const json=JSON.stringify(record,null,2)+'\n'
  ensure(Buffer.byteLength(json)<=MAX_BYTES,'输出内容过长')
  writeFileSync(path,json,{flag:'wx',mode:0o600})
}
function identity(folder){
  let key,label
  try{
    const record=JSON.parse(readText(join(folder,'identity.json')))
    ensure(record.format==='yiverse-private/1'&&typeof record.secret==='string','设备目录无效')
    key=createPrivateKey(record.secret)
    ensure(key.asymmetricKeyType==='ed25519','私钥类型不符')
    label=labelOf(record.label)
  }catch{ensure(false,'无法使用该设备目录，请检查目录和私钥文件，切勿把私钥发给他人')}
  return {key,card:makeCard(key,label)}
}
async function prompt(message){
  ensure(process.stdin.isTTY,'签名前请在本机交互式终端核对任务内容')
  const terminal=createInterface({input:process.stdin,output:process.stdout})
  try{return await terminal.question(message)}finally{terminal.close()}
}

export async function runCli(argv,{write=console.log,ask=prompt,clock=Date.now}={}){
  const [command,folder,input,extra]=argv
  if(!command||command==='help'||command==='--help'){write(help);return}
  const count={init:4,card:3,show:3,claim:4,deliver:5,block:5}
  ensure(Object.hasOwn(count,command)&&argv.length===count[command]&&argv.every(s=>typeof s==='string'&&s.trim()),help)
  const out=argv.at(-1)
  if(command!=='show'){
    ensure(/\.json$/i.test(out),'输出文件名请以 .json 结尾')
    ensure(!existsSync(out),'输出文件已存在，请换一个新文件名')
    ensure(resolve(out)!==resolve(folder,'identity.json'),'请将公开文件和设备私钥分开保存')
  }
  if(command==='init'||command==='card'){
    let card
    if(command==='init'){
      const label=labelOf(input)
      mkdirSync(folder,{recursive:true,mode:0o700})
      const path=join(folder,'identity.json')
      ensure(!existsSync(path),'设备目录已有密钥。请用 card 重新导出公开登记卡，或为新设备指定独立目录')
      const {privateKey}=generateKeyPairSync('ed25519')
      save(path,{format:'yiverse-private/1',label,secret:privateKey.export({type:'pkcs8',format:'pem'})})
      card=makeCard(privateKey,label)
    }else card=identity(folder).card
    save(out,card)
    write('设备别名　'+card.label+'\n公钥指纹　'+card.fingerprint)
    write('请岛主当面比对完整指纹。只交出登记卡，设备目录内有私钥。')
    return
  }
  const {key,card}=identity(folder)
  const packet=readPacket(readText(input))
  ensure(packet.to===card.fingerprint,'任务包的收件指纹与这台设备不符')
  available(packet,clock())
  const digest=stamp(packet)
  write('接收设备　'+card.label)
  write(JSON.stringify(packet,null,2))
  write('任务摘要　'+digest+'\n到期时间　'+new Date(packet.expires).toISOString()+'（UTC）')
  write('请与岛主核对完整摘要和当前状态。离线设备无法得知是否已撤回，文件内的文字仅供人工阅读。')
  if(command==='show')return
  if(command!=='claim')ensure(resolve(extra)!==resolve(folder,'identity.json'),'设备私钥文件不能作为答复')
  const text=responseText(command,command==='claim'?'':readText(extra))
  write('本次操作　'+nouns[command]+(text?'\n回执正文\n'+text:''))
  const code=await ask('确认无误后，输入任务摘要末 8 位以签名。按回车取消　')
  ensure(typeof code==='string'&&code.trim().toLowerCase()===digest.slice(-8),'已取消，未生成回执')
  save(out,makeReceipt(key,packet,command,text,clock()))
  write('已在本机生成'+nouns[command]+'回执，请亲自交给岛主。尚未导入或采纳。')
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  try{await runCli(process.argv.slice(2))}
  catch(e){
    console.error(e.status?e.message:'本机文件操作未完成。请核对输入路径、权限和输出位置。已有文件不会覆盖。')
    process.exitCode=1
  }
}
