import {el,btn,primary,line,row,p,title,note,copy,time,tag,short,tab,link,select,field,input,wrap,disclose,empty,say,external,download,safely} from './dom.js'
import {roster,rooms,active,dayKey,providerName} from '../shared/catalog.js'
import {soundPanel,speak} from './sound.js'
import {isAssignment} from '../shared/presence.js'

function more(c){
 const s=c.state(),a=s.settings
 const item=(name,info,key,glyph)=>line(name,info,()=>c.open(key),'next',glyph)
 const next=s.jobs.find(j=>isAssignment(j)&&['blocked','ready','changes'].includes(j.status))
 c.render('我的手帐',
 wrap('tinted',el('b','今天想弄清什么？'),p(a.desk==='今天我想弄清什么？'?'在岛上找到一位伙伴，带着一个问题回家。':a.desk),row(link('写下心愿',()=>c.open('decor')),link('写日记',()=>c.open('diary')))),
 next&&line('接着上次的委托',short(next.title),()=>c.open('detail',{id:next.id}),'next','paper'),
 item('大家在忙什么','工作、交接和未读进展','activity','circle'),
 item('项目书签',s.continuity?.bookmarks?.length?'回到上次留下的 '+s.continuity.bookmarks.length+' 页':'把原稿和你的问题一起留在桌上','bookmarks','book'),
 item('待办与来信',(s.todos||[]).filter(t=>!t.done).length+' 件待办　·　'+c.messages().length+' 条未读','news','mail'),
 item('建设手帐','Qworld · 应用与协作 64 项，造岛引擎 7 项','buildboard','flag'),
 item('登岛指南','拜访 '+a.visited.length+' / 6　·　看海 '+a.stamps.length+' / 6','help','compass'),
 item('我的群岛',s.atlas?.islands.length?'已开通 '+s.atlas.islands.length+' 条航线 · 继续逛逛或改建':'说出想去的地方，让伙伴搭一座岛','atlas','boat'),
 item('群岛航海图','从这里出发，直接到下一座岛','seaChart','compass'),
 item('码头与邻岛','读书、创造，或去拾光岛回忆','voyage','boat'),
 line('议事厅','围坐一桌，点成员看本次发言',()=>c.council(),'next','people'),
 item('召集圆桌','先写下自己的判断，再分别问大家','meet','people'),
 item('记忆花园',s.memories.length+' 条记忆 · 管理引用范围和有效期','memory','tree'),
 item('成果展','看采纳过的交付和历次修改','exhibits','star'),
 item('我的里程碑','看最近 7 天的交付、合作和判断复验','progress','flag'),
 item('回顾与时间轴','查看一天、一周或一个月的工作','timeline','circle'),
 item('我的项目夹','按目标整理委托，安排负责人和成员','projects','flag'),
 item('知识路径','从方法找到相关章节、演讲或产品','trails','book'),
 item('我的组织网络','岗位、搭档和实际交接关系','network','peoplePlus'),
 item('技能工坊','带上问题，选一样工具试一试','skills','pen'),
 item('交接档案馆','查找历史设备和工单号','history','mail'),
 item('布置我的家','搭配颜色、种花和记录心愿','decor','home'),
 item('设置与存档','文字通道、声音、权限与恢复','settings','settings'),
 item('同题对照','同一题分别交给两条已就绪通道，分开确认','comparisons','circle'),
 item('验收题库','对照版本，展开看每道题的证据','evaluations','paper'),
 row(external('查看两条建设路线','/plan')))
}
function help(c){
 const s=c.state(),a=s.settings,n=roster.findIndex(r=>!a.visited.includes(r.id))
 c.render('登岛指南',
 el('div',c.canTalk?.()?'见到伙伴，直接说想做的事。':'先去认识一位岛民吧。','big'),
 c.canTalk?.()&&line('从一句话开始','“查一下我书里的原文，写个能让学生主动提问的开场，再请 Kimi 挑错。” 按 / 也可以开口。',()=>c.talk(),'next','chat'),
 c.flat()?note('当前为平面模式。所有工作入口保留在下方导航和手帐。'):p('点地面走过去，按住拖动旋转。滚轮或双指调远近。点名字拜访，点房屋进门。左上角的「懿世界」可以直达每间屋子。'),
 row(primary(n>=0?'去找 '+roster[n].name:'看看大家',()=>n>=0?c.visit(n):c.open('people'),'people'),btn('打开地图',()=>c.open('map'),'secondary','compass')),
 title('在风铃岛做第一件事'),
 line('1 · 找一个你在意的问题','在书架里查“提问”，看哪一段值得深读。',()=>c.open('library',{q:'提问'})),
 line('2 · 和两位伙伴合作','请范德找资料，交 Kimi 岗位复核。先看范围，再由你决定是否开始。',()=>c.open('compose',{title:'自主提问',skill:'research',provider:'local',demo:true})),
 line('3 · 做一次判断','到委托簿核对来源、写意见、采纳或退回。',()=>c.open('tasks')),
 line('4 · 带走一条经验','只留下希望以后再用的内容。',()=>c.open('memory')),
 title('岛民印记 · '+a.visited.length+' / 6'),
 ...roster.map((r,i)=>line(r.name+' · '+r.home,(a.visited.includes(r.id)?'已拜访':'还没见过')+(a.stamps.includes(r.id)?'　·　已一起看海':''),()=>c.visit(i))),
 note('约一位居民散步，再去南边的木栈桥，就会收下一枚看海纪念章。'),
 disclose('键盘与操作',p('方向键或 WASD 移动。靠近时按 E 拜访。Esc 返回、出门或回正。可以用 Tab 选择导航、名字和手帐按钮，再按回车确认。')),
 disclose('哪些事情真的发生了？',p('漫步、聚会、天气与作息是岛内演出。工作标记来自本机实际记录。历史成员以岗位身份出现。「说句话」只用本机千问，点伙伴旁的模型名看它做了什么。普通模型委托另行预览和确认。'),btn('核对通道',()=>c.open('channels'))))
}
function map(c){
 const a=c.state().settings
 c.render('风铃岛地图',
 note(c.flat()?'点地点查看可进行的活动。':'点地点沿小路走过去。点「直达」可直接进屋。'),
 line('群岛航海图','风铃岛、三座邻岛和你的岛屿',()=>c.open('seaChart'),'next','boat'),
 line('广场议事厅','组队、开会、逐席听取意见',()=>c.council(),'next','people'),
 ...[...rooms,'home'].map((key,i)=>wrap('placeRow',
 line(c.titles[key],i===6?short(a.desk):roster[i].name+' · '+roster[i].role,()=>c.building(i),'next',i===6?'home':'path'),
 !c.flat()&&link('直达',()=>c.roomOpen(key)))),
 line('南岸码头','问津岛 · 工匠岛 · 拾光岛',()=>c.open('voyage'),'next','boat'),
 line('我的群岛','和伙伴造岛，或去看看以前建的地方',()=>c.open('atlas'),'next','compass'),
 !c.flat()&&btn('回到全岛视角',()=>{c.dismiss();c.world().reset()}))
}
const roomsFlat={
 home:['decor','diary','tasks'],library:['library','compose','exhibits'],studio:['meet','compose','exhibits'],
 archive:['history','timeline','team'],workshop:['skills','tasks','compose'],garden:['memory','decor','diary'],
 lookout:['timeline','meet','tasks'],reading:['library','meet','diary'],makers:['skills','compose','exhibits'],memories:['timeline','memory','progress']
}
const actions={decor:'换布置',diary:'写日记',tasks:'看委托',library:'查馆藏',compose:'发起委托',exhibits:'看成果',meet:'开圆桌',history:'交接档案',timeline:'时间轴',progress:'里程碑',team:'小队成员',skills:'找工具',memory:'看记忆'}
function flatRoom(c,{key}){
 const i=rooms.indexOf(key)
 c.render(c.titles[key],note('平面模式 · 屋里的活动都在这里。'),
 ['reading','makers','memories'].includes(key)&&line('群岛航海图','从这里直达另一座岛',()=>c.open('seaChart',{room:key}),'next','boat'),
 i>=0&&line('拜访 '+roster[i].name,roster[i].role,()=>c.visit(i),'next','chat'),
 ...roomsFlat[key].map(k=>line(actions[k],'',()=>c.open(k))),row(btn('去其他地方',()=>c.first('map')),btn('回到岛上',c.dismiss)))
}
function voyage(c){
 c.render('风铃岛码头',note('三座邻岛和风铃岛共用你的手帐。航行不连接外网。'),
 line('群岛航海图','看看各岛的方位，再选一处靠岸。',()=>c.open('seaChart'),'next','compass'),
 line('问津岛','读一段书，和伙伴聊聊，写下自己的判断。',()=>c.roomOpen('reading'),'next','book'),
 line('工匠岛','看风车转动，试一件工具，再去展馆看成果。',()=>c.roomOpen('makers'),'next','flag'),
 line('拾光岛','翻旅行相册，去琥珀树下整理记忆，在天文台看成长。',()=>c.roomOpen('memories'),'next','star'),
 line('我的群岛',c.state().atlas?.islands.length?'你已经开通 '+c.state().atlas.islands.length+' 条航线':'描述一个愿望，和伙伴建第一座岛',()=>c.open('atlas'),'next','boat'),
 line('打开参观窗口','只分享风景，15 分钟内可结束',()=>c.open('visitor'),'next','home'),
 !c.flat()&&btn('沿小路走到海边',()=>c.world().sail(),'secondary','boat'))
}
function camera(c){
 c.render('我的视角',...[
 ['island','全岛','看六位岛民、我的家和南岸码头'],
 ['follow','跟随','靠近一点，跟着我走'],
 ['first','第一人称','从眼前看风景，拖动可抬头和低头']
 ].map(([id,label,detail])=>line(label+(c.world()?.mode===id?' · 当前':''),detail,()=>{c.dismiss();c.world()?.changeMode(id)})),
 note('点右下方的十字标记，可随时回到全岛视角。'))
}
function choices(c,k,items,a={}){
 return row(...items.map(([id,text])=>tab(text,c.state().settings[k]===id,async()=>{
  if(a.track)a.track.push({[k]:c.state().settings[k]})
  await c.setting({[k]:id});c.repaint()
 })))
}
function climate(c){
 c.render('时间与天气',note('自动跟随这台电脑的时钟与月份。天气由你设定，仅改变岛上景色。'),
 title('时段'),choices(c,'time',[['auto','自动'],['day','白昼'],['night','夜晚']]),
 title('季节'),choices(c,'season',[['auto','自动'],['spring','春'],['summer','夏'],['autumn','秋'],['winter','冬']]),
 title('天气'),choices(c,'weather',[['clear','晴天'],['cloudy','多云'],['rain','下雨'],['snow','飘雪']]),
 title('环境动画'),choices(c,'motion',[[true,'开启'],[false,'减少动态']]),
 matchMedia('(prefers-reduced-motion: reduce)').matches&&note('系统已开启减少动态，优先按系统设置显示。'),
 row(btn('恢复自然时序',async()=>{await c.setting({time:'auto',season:'auto',weather:'clear'});c.repaint()}),btn('调声音',()=>c.open('soundPanel'))))
}
function decor(c,a){
 const s=c.state().settings
 a.track??=[]
 a.desk??=s.desk
 async function change(next){
  const before=Object.fromEntries(Object.keys(next).map(k=>[k,s[k]]))
  await c.setting(next);a.track.push(before);if(next.desk!==undefined)a.desk=next.desk;c.repaint()
 }
 const repaint=async()=>{const last=a.track.at(-1);if(!last)return;await c.setting(last);a.track.pop();if(last.desk!==undefined)a.desk=last.desk;c.repaint()}
 c.render('布置我的家',
 !c.flat()&&c.room()!=='home'&&line('回家动手布置','在客厅边看边换',()=>{c.roomOpen('home');c.first('decor',a)},'next','home'),
 title('选择配色'),choices(c,'decor',[['mint','薄荷绿'],['sunset','晚霞橙'],['ocean','海湾蓝']],a),
 title('窗边花盆 · '+s.plants+' / 8'),note('前三盆种在家里，后五盆种在薄荷花园。小路和门前留空。'),
 row(s.plants<8&&btn('种一盆',()=>change({plants:s.plants+1}),'secondary','tree'),s.plants>0&&btn('移走一盆',()=>change({plants:s.plants-1}))),
 field('今天的心愿',input(a.desk,'今天想做什么？',v=>a.desk=v,3,400),'写在手帐首页，不随委托发送。'),
 row(primary('写进手帐',async()=>{await change({desk:a.desk.trim()});say('心愿已更新')}),a.track.length&&btn('撤销上一步',repaint),link('恢复布置',()=>change({plants:0,decor:'mint'}))))
}
function settings(c){
 const s=c.state(),a=s.settings
 const count=s.jobs.filter(x=>active(x.status)).length
 const island=input(a.islandLimit??40,'0 到 200',()=>{})
 island.type='number';island.min=0;island.max=200;island.step=1
 const chats=(s.islandUsage||[]).filter(i=>i.day===dayKey())
 const limit=input(a.limit,'0 到 50',()=>{})
 limit.type='number';limit.min=0;limit.max=50;limit.step=1
 const toggle=async()=>{
  if(!a.paused&&count&&!confirm('暂停会取消当前 '+count+' 个进行中和等待中的请求，恢复时需要手动重提。继续吗？'))return
  await c.setting({paused:!a.paused});c.repaint()
 }
 const today=s.usage.filter(x=>x.day===dayKey())
 c.render('设置与存档',
 row(tag(a.paused?'已暂停':'可以接单',a.paused?'warn':''),tag('仅本机'),btn(a.paused?'恢复接单':'暂停接单',toggle,a.paused?'primary':'danger')),
 line('时间与天气','昼夜、季节与减少动态',()=>c.open('climate'),'next','sun'),
 line('声音和朗读','海风、音乐和本机语音',()=>c.open('soundPanel'),'next','voice'),
 line('备份与恢复',s.hasRollback?'有一次可撤销的恢复':'导出本机存档，或恢复进度',()=>c.open('backup'),'next','download'),
 line('设备接力','登记另一台电脑和签收记录',()=>c.open('relay'),'next','paper'),
 line('连接与权限','六个历史岗位和可用的实际执行端',()=>c.open('channels'),'next','people'),
 title('岛内提醒'),choices(c,'quiet',[[false,'显示提示'],[true,'只存收件箱']]),
 title('今天在岛上说了 '+(s.islandCalls||0)+' / '+(a.islandLimit??40)+' 轮'),
 note('本机千问每轮最多推理 3 次，包括选工具、拟稿和复核。取消也占一轮。语音转文字不计入。'),
 disclose('岛上对话用量和上限',field('每天最多聊几轮',island,'0 至 200 轮。设为 0 可关闭本机对话。'),
  btn('保存对话上限',async()=>{if(!island.value||!island.checkValidity())return say('请填入 0 至 200 的整数',true);await c.setting({islandLimit:Number(island.value)});c.repaint();say('对话上限已保存')}),
  ...chats.slice().reverse().map(x=>wrap('break',el('b',time(x.at)+(x.stopped?' · 已中止':'')),note(x.usage?.length?x.usage.map(r=>'输入 '+r.input+' · 输出 '+r.output+' tokens').join(' / '):'无用量回执')))),
 title('今日模型调用　'+s.calls+' / '+a.limit),
 note('正式委托、手帐内的对话、演练和圆桌每岗每次文字请求计一次。岛上对话单独计数，规则工具不占额度。一次只执行一个岗位，每次最多两分钟。按本机日期重计。'),
 field('每日最多调用几次',limit,'0 至 50 次。设为 0 可停用模型。'),
 row(btn('保存上限',async()=>{if(!limit.value||!limit.checkValidity())return say('请填入 0 至 50 的整数',true);await c.setting({limit:Number(limit.value)});c.repaint();say('上限已保存')})),
 disclose('查看今日用量',note('按客户端回执列出 token 用量。未报告的费用和用量不会估算。'),
 ...today.slice().reverse().map(x=>wrap('break',el('b',providerName[x.provider]+' · '+time(x.at)),note(x.usage?'输入 '+x.usage.input+' · 输出 '+x.usage.output+(x.usage.usd!=null?' · $'+x.usage.usd:' · 费用未报告'):'无用量回执')))),
 disclose('数据保存在哪里？',p('委托、问答、记忆和岛屿偏好保存在这台 Mac 的本机数据库里。外援邀请分开保存在当前浏览器。书架和旧交接快照均只读。'),p('岛上对话仅在本机处理，延续当前话题。未收下时只记录用量。通过其他入口调用模型会先显示本次要交给它的文字。已发送的内容由所选模型服务处理。暂停不能撤回已发出的数据。'),p('请勿转发启动文件、私有目录或未脱敏的存档。使用完可双击文件夹里的“停止懿世界.command”。')),
 row(link('登岛指南',()=>c.open('help')),external('建设计划','/plan')))
}
function backup(c,a){
 const s=c.state(),picker=el('input')
 picker.type='file';picker.accept='.json,application/json'
 const inspect=async(file)=>{
  if(file?.size>50*1024*1024)throw Error('备份大于 50 MB，暂无法在这里恢复')
  let data
  if(file)try{data=JSON.parse(await file.text())}catch{throw Error('读取失败，请选择从本机导出的 JSON 文件')}
  const preview=await c.post(file?'inspect':'rollbackInfo',file?{backup:data}:{})
  a.data=data;a.preview=preview;a.revision=c.state().revision;c.repaint()
 }
 picker.onchange=()=>{if(picker.files.length)safely(picker,()=>inspect(picker.files[0]))}
 const save=async()=>download('懿世界存档-'+dayKey()+'.json',JSON.stringify(await c.request('backup')),'application/json')
 const preview=a.preview
 const apply=async()=>{
  if(!confirm('将用已核对的版本替换本机手帐。系统会保留当前存档以便撤销，并暂停接单。确定恢复吗？'))return
  await c.post(a.data?'restore':'rollback',{backup:a.data,digest:preview.digest,revision:a.revision})
  c.first('settings');say('手帐已恢复，请核对后再恢复接单')
 }
 c.render('备份与恢复',note('当前共 '+s.jobs.length+' 条委托和对话，'+s.memories.length+' 条记忆。'),
 primary('下载本机存档',save,'download'),
 wrap('callout',p('存档是明文文件，可能包含私密内容，请妥善保管。'),note('包含岛上工作、群岛布局、记忆、偏好和事件。不含登录凭据、设备签收、外援邀请、书架及旧交接快照。')),
 title('恢复手帐'),note('仅使用自己保存的可信文件。选择后会先校验和预览，确认前不更改当前存档。每日额度与已用次数保留。'),
 field('选择本机备份',picker),
 s.hasRollback&&row(btn('预览上次恢复前的存档',()=>inspect()),link('移除旧副本',async()=>{if(confirm('永久移除上一次恢复前的旧副本？此操作无法撤销。')){await c.post('purgeRollback');c.open('backup',{},true)}})),
 preview&&wrap('tinted',title(a.data?'备份预览':'撤销恢复预览'),p(time(preview.updated)),p(preview.jobs+' 条委托和对话，'+preview.memories+' 条记忆，'+preview.projects+' 个项目，'+preview.todos+' 件待办，'+(preview.islands||0)+' 座自建岛，'+preview.checkins+' 条试用，'+preview.events+' 条记录。'),
 note((preview.bookmarks||0)+' 份项目书签，'+(preview.venueLinks||0)+' 处项目关联，含可随撤销恢复的关联。'),
 row(primary('确认恢复',apply),btn('放弃',()=>c.open('backup',{},true)))))
}
export const extras={settings,backup,help,map,camera,climate,more,decor,voyage,flatRoom,soundPanel,speak}
