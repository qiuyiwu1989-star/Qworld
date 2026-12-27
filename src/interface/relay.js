import {role,roster} from '../shared/catalog.js'
import {el,btn,primary,line,row,p,title,note,tag,short,copy,time,link,field,input,select,wrap,disclose,say,download,safely} from './dom.js'
const action=(c,k,b)=>c.post('relay/'+k,b)
const statuses={open:'等待领取',claimed:'已签收',delivered:'已交回',blocked:'阻塞',revoked:'已撤回',expired:'已过期',changed:'原稿已变动'}
const verbs={claim:'领取',deliver:'交回',block:'报告阻塞'}
const who=(s,key)=>role(key,s.guests)?.name||'岗位已离岛'
const reader=(name,fn)=>{
 const file=el('input')
 file.type='file';file.accept='.json,application/json'
 file.onchange=async()=>{
  const f=file.files[0];if(!f)return
  file.value=''
  await safely(file,async()=>{
   if(f.size>16384||!f.size)throw Error('文件必须是 16 KiB 以内的非空 JSON')
   let data,raw
   try{raw=new TextDecoder('utf-8',{fatal:true}).decode(await f.arrayBuffer());data=JSON.parse(raw)}
   catch{throw Error('请使用设备工具生成的 JSON 文件。')}
   if(data?.secret||data?.format==='yiverse-private/1')throw Error('这是设备私钥文件，只能留在原设备。请选择公开文件。')
   await fn(raw,data)
  })
 }
 return field(name,file)
}
const fileName=p=>'接力-'+p.ref.slice(0,10)+'.json'
const save=p=>download(fileName(p),JSON.stringify(p,null,2),'application/json')
const showPacket=t=>disclose('核对导出文件的完整内容',copy(JSON.stringify(t.packet,null,2)),note('任务摘要，与另一台电脑上显示的完整值逐位核对。'),copy(t.digest))
const labelDevice=(s,d)=>d?d.label+' · '+who(s,d.role):'原设备已移除'
function validDevices(s,devices){return devices.filter(d=>!d.revoked&&role(d.role,s.guests)&&role(d.role,s.guests).status!=='retired')}
async function relay(c,a){
 c.render('设备接力',note('正在读取这台电脑的签收记录…'))
 const {devices,tickets}=await c.request('relay')
 const s=c.state(),available=validDevices(s,devices)
 const loadReceipt=reader('导入领取、交付或阻塞回执',async receipt=>{
  const data=await action(c,'inspect',{receipt})
  c.open('receive',{data})
 })
 const list=a.id?tickets.filter(t=>t.job===a.id):tickets
 const name=d=>labelDevice(s,d)
 c.render('设备接力',row(tag('手动传文件'),tag('已登记 '+available.length)),
 note('任务文件只带上你另填的文字。收回的签名仅说明对应密钥签过这份内容，由你判断操作者、模型及意见是否可信。'),
 a.id&&line('带走这一稿里的一个问题','不自动附上正文、记忆、登录信息或整个档案。',()=>c.open(available.length?'issue':'register',{id:a.id}),'next','paper'),
 row(primary('登记设备',()=>c.open('register',a),'peoplePlus'),available.length>0&&btn('出一份试题',()=>c.open('issue',{})),btn('刷新列表',c.repaint)),
 ...devices.map(d=>disclose(name(d)+' · '+(d.revoked?'已解除':available.includes(d)?'已登记':'岗位已停用'),
 note('登记于 '+time(d.created)+'　·　公钥指纹'),copy(d.fingerprint),
 !d.revoked&&btn('解除设备',async()=>{
  if(!confirm('解除后不再接受该设备的在途回执。已带走的文件无法收回，再次登记需新建密钥。确定解除吗？'))return
  await action(c,'unbind',{id:d.id});c.repaint()
 },'danger'))),
 tickets.length>0&&loadReceipt,
 title((a.id?'这份委托的':'全部')+'签收记录 · '+list.length),
 !list.length&&note('还没有接力单。可先给自己的另一台电脑发一份不含私密资料的试题。'),
 ...list.map(t=>line(short(t.packet.question,46),statuses[t.state]+' · '+name(devices.find(d=>d.id===t.device))+' · '+time(t.created),()=>c.open('ticket',{ref:t.ref}))),
 a.id&&link('查看全部记录',()=>c.open('relay')),
 note('设备与签收单独保存在这台电脑中，不随手帐备份导出。回执不自动计入采纳或模型成绩。'))
}
function register(c,a){
 const members=[...roster,...c.state().guests.filter(g=>g.status==='active')]
 a.role??=members[0].id
 const load=reader('选择公开登记卡',async card=>{
  const info=await action(c,'card',{card});a.info=info;a.card=card;a.fingerprint='';c.repaint()
 })
 const bind=async()=>{
  await action(c,'bind',{card:a.card,role:a.role,fingerprint:a.fingerprint})
  c.open('relay',{id:a.id},true);say('设备已登记，建议先试一份合成题。')
 }
 c.render('登记另一台电脑',p('用设备工具新建身份，把公开登记卡带回来。私钥只在那台电脑上保管。'),
 btn('下载设备工具',async()=>{const kit=await c.request('device-kit');download('懿世界设备工具.zip',kit,'application/zip')},'secondary','download'),
 disclose('第一次怎样操作？',p('把工具包带到另一台已装 Node.js 24 的电脑上。解压并进入工具所在目录，再运行以下命令。'),
 copy('node cli.mjs init ./设备私有目录 书房电脑 ./登记卡.json'),note('请给每台设备独立的别名。只带回登记卡，保留原设备屏幕显示的指纹以便比对。')),
 load,
 a.info&&wrap('tinted',el('b',a.info.label),note('公开登记卡的指纹'),copy(a.info.fingerprint),
 field('选择岗位',select(members.map(r=>[r.id,r.name+' · '+r.role]),a.role,x=>a.role=x)),
 field('当面核对后，填入原设备屏幕上的完整指纹',input(a.fingerprint,'原设备显示的 64 位指纹',v=>a.fingerprint=v,3,150),'请与另一台设备现场比对，单凭登记卡的名称不能证明身份。'),
 primary('确认登记',bind)))
}
async function issue(c,a){
 const s=c.state(),available=validDevices(s,(await c.request('relay')).devices)
 const j=s.jobs.find(j=>j.id===a.id),version=j?.versions.length
 if(!available.length)return c.render('设备接力',primary('请先登记设备',()=>c.open('register',{id:a.id})))
 if(a.id&&!j)return c.render('委托已移除')
 a.device??=available[0].id;a.hours??=6;a.version??=version
 const check=async()=>{
  const data=await action(c,'preview',{device:a.device,kind:j?'review':'test',job:j?.id,version:a.version,hours:a.hours,question:a.question,excerpt:a.excerpt,expectation:a.expectation})
  c.open('issueCheck',{data,device:labelDevice(s,available.find(d=>d.id===a.device))})
 }
 c.render(j?'请设备复核第 '+a.version+' 稿':'一次性设备试题',
 note('下载后由你转交。只填写允许带走的内容，原始摘录默认留空。'),
 field('接收设备',select(available.map(d=>[d.id,labelDevice(s,d)]),a.device,v=>a.device=v)),
 field('有效期',select([1,6,24,72].map(n=>[String(n),n+' 小时']),String(a.hours),v=>a.hours=Number(v))),
 field('本次问题',input(a.question,'例如，两版清单中减少了哪一项？',v=>a.question=v,2,260)),
 field('允许带走的脱敏片段',input(a.excerpt,'只摘录这次需要核实的内容',v=>a.excerpt=v,5,1200)),
 field('交回标准',input(a.expectation,'要收到哪些证据？',v=>a.expectation=v,2,260)),
 primary('预览接力单',check))
}
function issueCheck(c,{data,device}){
 c.render('核对接力单',tag(device),copy(JSON.stringify(data.packet,null,2)),note('这是全部导出内容。接收者可以复制文件。撤回只阻止新的签收。'),
 row(primary('确认并下载',async()=>{
  const {packet}=await action(c,'issue',{key:data.key})
  save(packet);c.open('ticket',{ref:packet.ref},true)
 },'download'),btn('返回修改',c.pop)))
}
async function ticket(c,{ref}){
 const {devices,tickets}=await c.request('relay')
 const t=tickets.find(x=>x.ref===ref)
 if(!t)return c.render('未找到接力单')
 const live=['open','claimed'].includes(t.state),d=devices.find(d=>d.id===t.device)
 c.render('接力单 · '+statuses[t.state],row(tag(labelDevice(c.state(),d)),tag(t.kind==='review'?'第 '+t.version+' 稿':'合成试题')),p(t.packet.question),note('到期　'+time(t.expires)),
 showPacket(t),live&&row(btn('再次下载',()=>save(t.packet),'secondary','download'),btn('撤回接力',async()=>{
  if(!confirm('撤回后无法继续签收这份接力单。无法收回已交出的文件，确定吗？'))return
  await action(c,'revoke',{ref});c.repaint()
 },'danger')),
 live&&reader('选择本单回执',async (receipt,record)=>{
  if(record?.ref!==ref)throw Error('这份回执对应另一张单。')
  c.open('receive',{data:await action(c,'inspect',{receipt})})
 }),
 ...t.receipts.map(r=>wrap('break',el('b',verbs[r.action]+' · '+time(r.at)),r.text&&copy(r.text))),
 t.job&&line('打开原委托','回执只供核对，原稿和裁决由你掌握。',()=>c.open('detail',{id:t.job,n:t.version})),
 link('所有签收记录',()=>c.first('relay')))
}
async function receive(c,{data}){
 const {devices,tickets}=await c.request('relay'),t=tickets.find(x=>x.ref===data.ref)
 if(!t)return c.render('原接力单已移除')
 c.render('收存前核对',tag('设备签名已核对'),title(verbs[data.action]+' · '+labelDevice(c.state(),devices.find(d=>d.id===data.device))),note(time(data.at)),p(t.packet.question),data.text&&copy(data.text),
 note('收存回执不会更改原稿、发起新任务或替你采纳。'),
 row(primary('收存回执',async()=>{await action(c,'receive',{key:data.key});c.open('ticket',{ref:data.ref},true)}),btn('放弃',c.pop)))
}
export const relayViews={relay,register,issue,issueCheck,ticket,receive}
