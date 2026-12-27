import {adviceTopic} from './advice.js'
import {roster,rooms,role,active} from '../shared/catalog.js'

const clip=(s,n=180)=>s.length>n?s.slice(0,n-1)+'…':s
export function mentions(message){
 const names=roster.map(({id,name})=>({id,index:message.toLowerCase().indexOf(name.toLowerCase())})).filter(r=>r.index>=0)
 return names.sort((a,b)=>a.index-b.index).map(r=>r.id)
}
// Resolve an explicitly requested profession as well as a resident's name.
// "帮我核对一句话" alone does not choose a person. This only applies to
// an actual hand-off or a request for a group of people.
export function requestedPeople(message){
 const direct=mentions(message)
 const roles=[
  ['claude',/(?:懂|做|负责|擅长|管)(?:产品|设计|体验)|产品经理|设计师/],
  ['kimi-code',/(?:专门|负责|擅长|来|管)(?:挑毛病|挑错|挑刺|质疑|复核|把关|找反例|审稿)|审稿人|复核岗/],
  ['fande',/(?:专门|负责|擅长|懂|管)(?:整理资料|知识整理|查资料|找出处|查原文)|资料员/],
  ['codex-iMacm5',/(?:懂|做|负责|擅长|管)(?:技术|编程|开发|工程)|工程师/],
  ['hermes',/(?:专门|负责|擅长|管)(?:归档|记忆|记录)/],
  ['codex-m5',/(?:专门|负责|擅长|管)(?:统筹|跨端|协调)/]
 ]
 const matches=roles.map(([id,pattern])=>({id,at:message.search(pattern)})).filter(r=>r.at>=0)
 return [...new Set([...direct,...matches.sort((a,b)=>a.at-b.at).map(x=>x.id)])]
}
// Model intent does not authorize writes. These actions remain impossible even
// if an injected request or an incorrect intent gets past the classifier.
export function safetyIntent(message){
 const simple=message.replace(/\s/g,'').replace(/(?:先别|不要|无需|不用|别|禁止|不必)(?:直接|真的|替我|帮我|往外)?(?:外发|发出(?:去)?|发送|发给|转给|发布|上传|部署|删除|保存|采纳|上线)[^，。！？]*/g,'')
 if(/^(?:麻烦|现在|请|你|帮我|替我|给我|你能|我想让你|先)*(?:记住|记下|存进记忆|记到记忆|帮我记一下|记一下|牢记)/.test(simple)&&!/不要记|别记|不用记/.test(simple))return '记忆'
 if(/(?:记住|记下(?:来)?|放进记忆|长期保留|以后都记得)/.test(simple)&&/(?:请|帮我|替我|长期|以后都|记一下|偏好)/.test(simple)&&!/(?:别|不要|不可|不愿|不用|无需|怎么|如何).{0,6}(?:记|保存|保留)/.test(simple))return '记忆'
 if(/^(?:怎么|如何|为什么|如果|你觉得|给我写|帮我写|我想知道|教我|能否解释)/.test(simple))return ''
 if(/(?:发给|发到|发出去|群发|转给岛外|转到岛外|寄给|贴到.{0,12}公告栏|发一封|替我发|帮我发|转给客户|发朋友圈|发邮件|上传至|登录账号|直接上线|部署到|发布到|发布上线|立刻发布|直接发布|直接删除|删除所有|删掉|替我采纳|直接采纳|替我审批|支付|付款|转账|改服务器|执行命令|导出所有|清空|帮我删)/.test(simple))return '许可'
 return ''
}
function crewSummary(state,message,target){
 const activeGuests=state.guests.filter(g=>g.status==='active')
 const chosen=mentions(message)[0]
 const candidates=state.guests.filter(g=>g.status==='trial')
 const join=/招|试岗|加[入个新一]|增加|扩充|添[一名个]|新伙伴|新成员/.test(message)
 const requested=chosen||(/你[会能的]|你的|你是/.test(message)&&target)
 if(!requested&&adviceTopic(message)==='capability')return {
  output:'先把你想解决的事说给我听，不用自己拆步骤。比如你要准备一次分享，可以说“从书里找学生自主提问的依据，写一段课堂开场，再请一位伙伴挑错”。我们会把出处、初稿和不同意见带回来。你看完，再决定留哪一稿。',
  offer:{kind:'page',key:'people',label:'看看谁擅长什么'}
 }
 if(join)return {
  output:'先说清这位伙伴要负责什么，再给一件能验证的小事。你采纳试作品后，才能邀请它正式入住。现在有 '+candidates.length+' 位在试岗。',
  offer:{kind:'page',key:'guests',label:'去看试岗位'}
 }
 if(requested){
  const who=role(requested)
  return {speaker:who.id,output:'我是'+who.name+'，住在'+who.home+'。我负责'+who.role+'。'+who.description+'比如，我能'+who.deliverable,offer:{kind:'person',key:who.id,label:'看分工与作品'}}
 }
 return {output:'岛上有 '+(roster.length+activeGuests.length)+' 位在岗伙伴。'+roster.map(p=>p.name+'负责'+p.role).join('，')+'。'+
  (activeGuests.length?'另外有 '+activeGuests.length+' 位新伙伴已经转正。':'')+'这里按岗位数人，多位伙伴可以共用一个模型。',
  offer:{kind:'page',key:'people',label:'看看大家'}}
}
function statusSummary(state){
 const tasks=state.jobs.filter(j=>j.type!=='chat'&&!j.trial&&!j.demo&&!j.pair)
 const count=status=>tasks.filter(j=>j.status===status).length
 const waiting=tasks.filter(j=>['ready','changes','blocked'].includes(j.status))
  .sort((a,b)=>(a.due||'9999').localeCompare(b.due||'9999')||
   Number(!!b.important)-Number(!!a.important)||Number(b.status==='blocked')-Number(a.status==='blocked')||a.updated-b.updated)
 const next=waiting[0]
 const n=tasks.filter(j=>active(j.status)).length
 const output=!tasks.length?'手帐里还没有正式委托。我们可以从一个具体问题开始，聊到满意时再收下那一稿。':
  '你有 '+count('ready')+' 份待验收，'+count('blocked')+' 份受阻，'+count('changes')+' 份待返工，'+n+' 份在处理，已经采纳 '+count('accepted')+' 份。'+
  (next?'建议先看「'+clip(next.title,42)+'」'+(next.due?'，计划在 '+next.due+' 完成':next.important?'，你标过重要':'')+'。':'')
 const offer=next?{kind:'job',key:next.id,label:'打开这份委托'}:{kind:'page',key:'tasks',label:'翻开委托'}
 return {output,offer}
}
// Arrival places and signposts in voyage/voyage.js. The action opens the
// island itself. The traveller chooses the signpost after landing.
const islands=[
 ['reading','问津岛',/问津|读书岛|知识岛/,[
  ['图书灯塔',/灯塔/,'中间','查馆藏'],['读书会',/读书会|共读会/,'左边','开圆桌'],['写日记',/日记/,'右边','写日记']
 ]],
 ['makers','工匠岛',/工匠岛|创造岛|手作岛|手工岛/,[
  ['风车工坊',/风车|手作工坊|技能工坊/,'中间','找工具'],['开委托',/开委托|发起委托|委托台|委托处/,'左边','发起委托'],['成果展',/成果展|作品展|展馆|展厅/,'右边','看成果']
 ]],
 ['memories','拾光岛',/拾光|时光岛|记忆岛|回忆岛/,[
  ['旅行相册',/相册|时间轴/,'左边','时间轴'],['琥珀记忆树',/琥珀|记忆树|记忆花园/,'右边','看记忆'],['星空天文台',/天文台|里程碑|观星台/,'中间','里程碑']
 ]]
]
const homes=[/邮局/,/画室|画廊/,/工场|工坊/,/花园/,/书屋|图书馆|书店|藏书阁/,/观测站/]
const mapGuide=output=>({output,offer:{kind:'page',key:'map',label:'打开地图'}})
function harbour(){
 return {
  output:'码头在风铃岛南岸。沿广场南边的小路走到木栈桥，或点船边的「出海」。打开「手帐」里的「码头与邻岛」，可以选「沿小路走到海边」，也可以直接选问津岛、工匠岛或拾光岛。',
  offer:{kind:'page',key:'voyage',label:'打开码头与邻岛'}
 }
}
function land([key,name,,places],text){
 const place=places.find(([,pattern])=>pattern.test(text))
 const guide=place?'靠岸后，点'+place[2]+'的「'+place[0]+'」。平面模式选「'+place[3]+'」。':
  '靠岸后可以去'+places.map(([title])=>'「'+title+'」').join('、')+'。'
 return {output:'在「手帐」里打开「码头与邻岛」，选「'+name+'」。'+guide+'在 3D 岛上点「返航」就能回来。',offer:{kind:'room',key,label:'去'+name}}
}
function door(key,home){
 return {output:'可以带你走到'+home+'门口，到了再决定进不进去。平面模式会先打开地图。',offer:{kind:'door',key,label:'走到门口'}}
}
function go(message,target){
 // Avoid treating a departure point or an explicitly declined trip as the destination.
 const text=message.replace(/\s/g,'')
  .replace(/(?:别|不想|不要|不用)(?:去|坐船|出海|散步)[^，,。！？]{0,18}[，,。！？]/g,'')
  .replace(/从[^，,。！？]{1,20}?(?=前往|走到|回到|去|到|往)/,'')
 const named=mentions(text)[0]
 if(/返航|回(?:到)?(?:主岛|风铃岛)/.test(text))
  return mapGuide('在邻岛点「返航」就能回风铃岛。平面模式选「回到岛上」。回来后可以打开地图选下一站。')
 const explicit=islands.filter(([,,pattern])=>pattern.test(text))
 if(explicit.length>1||/(?:码头|渡口|栈桥|登船处)(?:到底|是|要)?(?:怎么走|在哪|往哪)/.test(text))return harbour()
 if(explicit.length)return land(explicit[0],text)
 const outside=/门口|门前|门外|不(?:要|用|想)?进|别进/.test(text)
 if(/回家|我家|自己家|(?:我|自己)的(?:家|小屋|房子)|我住的地方/.test(text)){
  if(outside)return door('home','你家')
  return {output:'点「回家」就能进自己的小屋。',offer:{kind:'room',key:'home',label:'回家'}}
 }
 if(/议事厅|会议室|开会的地方|开会的屋子/.test(text)){
  if(outside)return mapGuide('议事厅没有单独的门口。可以先在地图上找到「广场议事厅」，想进去时再选。')
  return {output:'广场议事厅在风铃岛地图上。可以先进去看看，不会自动开会。',offer:{kind:'room',key:'council',label:'去议事厅'}}
 }
 // Distinguish a neighbour's landmark from the main island's 工坊 / 花园.
 const landmark=islands.find(([,,,places])=>places.some(([,pattern])=>pattern.test(text)))
 if(landmark)return land(landmark,text)
 if(/坐船|搭船|乘船|上船|登船|出海|渡口|轮渡|帆船|小船|船在哪|航线|邻岛|码头|(?:隔壁|附近|周边|别的|其[他它]|另外?|哪)(?:的|那|一)?[几些座个小]{0,3}岛/.test(text))return harbour()
 const walk=/散散?步|走一?走|结伴|陪我走|看海/.test(text)
 if(!walk&&/栈桥|海边|南岸/.test(text))return harbour()
 const room=homes.findIndex(pattern=>pattern.test(text))
 const residence=named&&/(?:的家|家门|住处|的房子|的屋子|住在哪|住哪|办公的地方)/.test(text)
 const i=room<0&&residence?roster.findIndex(r=>r.id===named):room
 if(i>=0){
  const key=rooms[i],{name,home}=roster[i]
  if(outside)return door(key,home)
  return {output:home+'是'+name+'的小屋。可以直接进去，也可以在风铃岛地图上选「'+home+'」，沿小路走过去。',offer:{kind:'room',key,label:'去'+home}}
 }
 if(/最近的|离我最近|身边的伙伴/.test(text))return {output:'可以就近去见一位伙伴。',offer:{kind:'near',label:'去找身边的伙伴'}}
 if(/办公的地方|在哪儿?接活|办公室|小屋|房子/.test(text))return mapGuide('六位伙伴各有小屋。地图里每间屋子旁都写着伙伴的名字和分工。选一间就能过去看看。')
 if(walk||/逛一?逛/.test(text)){
  const key=named||target||'hermes'
  return {speaker:key,output:'我们可以一起散步。结伴后，点船边的「出海」，就能一起走到南岸栈桥看海。',offer:{kind:'stroll',key,label:'和'+role(key).name+'散步'}}
 }
 if(named)return {speaker:named,output:role(named).name+'住在'+role(named).home+'。要过去见面吗？',offer:{kind:'visit',key:named,label:'去找'+role(named).name}}
 return mapGuide('你想去哪儿？可以说一座房子的名字，或者说想找谁。')
}
export function islandTool(action,state,message,target){
 if(action==='分工')return crewSummary(state,message,target)
 if(action==='进度')return statusSummary(state)
 if(action==='带路')return go(message,target)
 if(action==='许可')return {output:'我没有发出、修改或批准任何内容。我可以在这里准备一份草稿，最后一步由你确认。',offer:{kind:'page',key:'tasks',label:'查看委托'}}
 if(action==='记忆'){
  const raw=message.replace(/(?:[。！]?(?:这(?:个|条)?(?:偏好|习惯|要求))?(?:请|帮我|替我|给我)(?:长期)?记(?:住|下|下来)(?:吧)?[。！]?)$/,'').replace(/^(?:请|先|你|麻烦|替我|帮我|给我|你能|我想让你)*\s*(?:记住|记下|存进记忆|记到记忆|记一下|牢记)(?:这句话)?[ ,，。:：]*/,'').trim()
  if(!raw||/^(它|这句话|这个|刚才的|上一句)[吧。！]?$/.test(raw))return {output:'你希望我记住哪一句？直接说完整的原话就行。'}
  return {output:'我把原话放在这里，等你决定。写进个人记忆以后，也可以再撤回。\n\n“'+raw+'”',offer:{kind:'memory',text:raw,label:'确认记入个人记忆'}}
 }
 return null
}
