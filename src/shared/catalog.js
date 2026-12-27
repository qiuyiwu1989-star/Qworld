import {roster} from '../runtime/roster.js'
export {roster}
export const role = (id,guests=[])=>roster.find(r=>r.id===id)||guests.find(r=>r.id===id)
export const names = (ids,guests)=>(ids||[]).map(id=>role(id,guests)?.name||'已离岛').join('、')
export const rooms=['archive','studio','workshop','garden','library','lookout']
export const palette=['#317bae','#c6562c','#5a54ac','#15836c','#c54a50','#aa6909']
export const skills=[
 {id:'research',label:'找资料',lead:'fande',team:['fande','kimi-code'],hint:'输入主题或从书架指定资料',example:'自主提问',goal:'找出三条相关材料，附可查证的出处，列出仍需核对之处。'},
 {id:'versions',label:'对版本',lead:'codex-m5',team:['codex-m5','codex-iMacm5'],hint:'按行粘贴两份清单。中间用单独一行 --- 分隔',example:'核对两版发布清单',sample:'首页读图\n上传入口\n旧版备份\n---\n首页读图\n旧版备份\n移动端验证',goal:'报告新增、移除、重复项与下一步需要复查的变化。'},
 {id:'brief',label:'评需求',lead:'claude',team:['claude','kimi-code'],hint:'贴入一段想验证的产品需求',example:'首次进岛，怎样让新用户知道可以做什么？',sample:'第一次进岛的人点名字拜访居民，输入问题就能看到回答。',goal:'提取可见的操作与验收依据，指出缺失的步骤和测试条件。'},
 {id:'check',label:'验数据',lead:'codex-iMacm5',team:['codex-iMacm5','kimi-code'],hint:'粘贴 JSON 对象或对象数组。只解析数据，不执行代码',example:'检查导入清单的一致性',sample:'[{"id":"01","title":"书屋"},{"id":"02","title":""},{"id":"02","title":"广场"}]',goal:'检查格式、字段缺失、空值和重复 ID，返回可复核的行号。'},
 {id:'notes',label:'理笔记',lead:'hermes',team:['hermes','fande'],hint:'粘贴本次笔记，按行为单位保留出处',example:'梳理共创讨论中的决定和未决问题',sample:'决定先试一节课。\n周五前整理试讲材料。\n如何验证迁移能力？',goal:'区分决定、待办、疑问与其他原话，不自动写入长期记忆。'},
 {id:'test',label:'找反例',lead:'kimi-code',team:['kimi-code','claude'],hint:'粘贴要测试的规则或一组例子，每行一条',example:'检验课堂问句的判定边界',sample:'含有为什么就是自主提问\n老师指定原句后照读\n缺少前文，无法判断',goal:'找出绝对化断言、重复和证据缺口，给出一组可运行的对照问题。'},
 {id:'write',label:'自由委托',lead:'claude',team:['claude'],hint:'按需附上允许发给模型的材料',example:'设计一节让学员主动提出问题的 20 分钟体验课',goal:'给出可操作的步骤、所需材料、时间和复验方法。'},
 {id:'round',label:'圆桌讨论',lead:'claude',team:['claude','fande','kimi-code'],hint:'可补充本次所有参会者可见的材料',example:'怎样判断一句课堂提问是孩子自己想出来的？',goal:'各自提出依据、不同解释、一个能改变判断的实验。'}
]
export const skill=id=>skills.find(x=>x.id===id)
export const statuses={queued:'待领取',running:'处理中',blocked:'需处理',ready:'等你验收',changes:'待修改',accepted:'已采纳',rejected:'已驳回',cancelled:'已取消'}
export const providerName={local:'本机工具',codex:'Codex CLI',claude:'Claude CLI',manual:'人工交回'}
export const active=s=>s==='running'||s==='queued'
export const dayKey=(when=Date.now())=>{
 const d=new Date(when);return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')
}
export const latest=job=>job.versions.at(-1)
export const unique=a=>[...new Set(a)]
export const memoryAvailable=(m,owner,team,job,now=Date.now())=>{
 if(m.withdrawn||m.until&&m.until<dayKey(now))return false
 if(m.scope==='resident')return m.owner===owner&&team.length===1
 if(m.scope==='team')return team.length===m.team.length&&team.every(id=>m.team.includes(id))
 if(m.scope==='project')return job!=null&&job===m.job
 return m.scope==='personal'
}
export const recommend=text=>/版本|差异|对照|跨端/.test(text)?'versions':/JSON|字段|清单|格式/i.test(text)?'check':/笔记|待办|记忆|纪要/.test(text)?'notes':/产品|需求|体验|界面|交互/.test(text)?'brief':/反例|边界|测试/.test(text)?'test':'research'
export function stats(s,days,now=Date.now()){
 const start=new Date(now);start.setHours(0,0,0,0);start.setDate(start.getDate()-days+1)
 const since=t=>t>=Number(start)&&t<=now
 const jobs=s.jobs.filter(j=>j.type!=='chat'&&!j.trial)
 const accepted=jobs.filter(j=>j.status==='accepted'&&since(j.updated))
 const events=s.events.filter(e=>since(e.at))
 return {accepted,created:jobs.filter(j=>since(j.created)),returned:unique(events.filter(e=>e.kind==='changes').map(e=>e.ref)),blocked:jobs.filter(j=>j.status==='blocked'),needs:jobs.filter(j=>j.status==='ready'),days:unique(events.filter(e=>e.actor==='owner'&&!e.trial).map(e=>dayKey(e.at))).length,
 team:accepted.filter(j=>new Set(latest(j).steps.filter(s=>s.actor&&s.output).map(s=>s.actor)).size>=2), memories:s.memories.filter(m=>!m.withdrawn&&since(m.created)), learned:jobs.filter(j=>j.reflection&&since(j.reflected))}
}
export function safeURL(url){
 try{let u=new URL(url);if(!u.username&&!u.password&&u.protocol==='https:'&&(u.hostname==='qiuyiwu.com'||u.hostname.endsWith('.qiuyiwu.com')))return u.href}catch{}
 return ''
}
