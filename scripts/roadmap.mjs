import {readFileSync as read,writeFileSync as write,mkdirSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'
process.chdir(fileURLToPath(new URL('..',import.meta.url)))
const phases=[
 ['01 · 第一单','12.27 — 01.02','一次交付能看见出处、返工和验收。开发以私有版本为先。'],
 ['02 · 居民接入','01.03 — 01.16','从真实通道得到答复，能辨认谁实际执行、发出什么和怎样停下。'],
 ['03 · 小队协作','01.17 — 01.30','至少两岗留下不同产物，出现分歧能回到证据。'],
 ['04 · 知识与空间','01.31 — 02.13','从岛上的房间找到资料，带回工作台，形成可追踪的作品。'],
 ['05 · 共同记忆','02.14 — 02.27','保留一个判断、改正一次记忆、在新问题上重新检验。'],
 ['06 · 有边界的自主行动','02.28 — 03.13','居民只在授权内推进，提醒与建议可以逐条追溯。'],
 ['07 · 开放和验收','03.14 — 03.26','用隔离样本验证协作边界，再按实际使用结果决定是否扩展。']
]
const metrics=[
 ['居民','6 份稳定档案，3 个独立端真实对话','按执行器身份核验，共用同一通道的角色只计一次。'],
 ['交付','每周至少 10 个真实验收','按已采纳的不同委托计，返工版本和演示不计。'],
 ['协作','每周 3 项多人协作','需要不同成员的有效步骤，另列独立执行端数。'],
 ['知识','至少 5 类可追溯的资产','按能检索并定位来源的独立资料类别计。'],
 ['记忆','每项重要委托都有复盘','查看已验收项与人主动保留的记忆，允许保留为空。'],
 ['使用','每周至少 5 天主动使用','按本机日期去重，测试和仅打开网页不计。'],
 ['成长','每周复验一个判断','先写初判，保留异议，换一个问题检验是否能独立判断。']
]
const weekly=JSON.parse(read('src/plan/weekly.json'))
const status=JSON.parse(read('src/plan/status.json'))
const items=read('src/plan/tasks.tsv','utf8').trim().split('\n').map((line,i)=>{
 const [id,area,priority,name,action,goal,owner,requires]=line.split('|')
 assert.equal(id,String(i+1).padStart(2,'0'))
 assert(requires&&line.split('|').length===8)
 const [state,proof,entry]=status[id]
 assert(state&&proof&&entry,'缺少状态或验证路径 '+id)
 return {id,area,priority,name,action,goal,owner,requires,state,proof,entry,phase:[12,21,30,44,50,56,64].findIndex(n=>i<n+0)}
})
assert.equal(items.length,64)
// Keep the original 01–64 and their existing review notes intact. The parallel
// Qworld route can use original dependencies but does not change their targets.
const qworld=JSON.parse(read('src/plan/qworld.json'))
const words=v=>typeof v==='string'&&v.trim()
const fieldwork=JSON.parse(read('src/plan/fieldwork.json'))
assert.equal(fieldwork.length,8,'在岛上做事需提供八个入口')
for(const [i,entry] of fieldwork.entries())assert(entry.length===5&&entry.every(words)&&entry[0]==='P'+i,'在岛上做事缺少 P'+i)
for(const key of ['overview','time','gates'])assert(words(qworld[key]),'缺少 Qworld 说明 '+key)
for(const name of ['phases','metrics']){
 assert(Array.isArray(qworld[name])&&qworld[name].length,'缺少 Qworld '+name)
 for(const row of qworld[name])assert(Array.isArray(row)&&row.length===3&&row.every(words),'Qworld '+name+' 内容不完整')
}
assert.equal(qworld.items.length,7)
for(const [i,item] of qworld.items.entries()){
 assert.equal(item.id,'Q'+String(i+1).padStart(2,'0'),'Qworld 按 Q01 至 Q07 编排')
 for(const k of ['area','owner','name','action','goal','entry','proof','state','requires'])assert(words(item[k]),item.id+' 缺少 '+k)
 assert(['P0','P1','P2'].includes(item.priority),item.id+' 优先级无效')
 assert(Number.isInteger(item.phase)&&qworld.phases[item.phase],item.id+' 阶段无效')
}
qworld.phases.forEach((_,i)=>assert(qworld.items.some(item=>item.phase===i),'Qworld 阶段缺少交付任务'))
const all=new Map([...items,...qworld.items].map(t=>[t.id,t]))
const visited=new Set()
function visit(id,chain=[]){
 assert(all.has(id)&&!chain.includes(id),'任务依赖存在环路或缺少条目 '+[...chain,id].join(' → '))
 if(visited.has(id))return
 for(const dep of all.get(id).requires.split('、'))if(dep!=='—'){
  assert(id.startsWith('Q')||!dep.startsWith('Q'),'原计划不依赖 Qworld')
  visit(dep,[...chain,id])
 }
 visited.add(id)
}
for(const id of all.keys())visit(id)
const overview='90 天拟定周期为 2026 年 12 月 27 日至 2027 年 3 月 26 日。阶段是目标窗口，可提前并行。状态以最后核验为准，未安排后台定时开发。'
const priorities='P0 影响真实交付或控制权，P1 提升工作与生活体验，P2 先用隔离样例探索。负责方向表示开发分工，居民账号与实际执行端分开核验。'
const gates='先让范德从自己的公开资料里找出与“自主提问”有关的材料。打开原文核对，要求换一个角度，再亲自采纳或驳回。返回小岛，旧稿、修改依据和最终作品都还在。'
const time=read('src/plan/verified-at.txt','utf8').trim()
const criteria='“已验证”指当前任务的本机验收条件已有证据。涉及外部身份和长期使用的部分单列。计划日期是复验窗口，可根据真实工作调整。'
const labels=['已验证','部分可用','开发中','待接入','待验证','计划中']
function countsFor(rows){
 const result=labels.map(k=>[k,rows.filter(x=>x.state===k).length])
 assert.equal(result.reduce((n,[,k])=>n+k,0),rows.length,'存在未知状态')
 return result
}
const counts=countsFor(items)
qworld.counts=countsFor(qworld.items)
const data={items,phases,metrics,counts,weekly,time,overview,gates,qworld,fieldwork}
const summary=values=>values.map(([k,v])=>k+' '+v).join('　')
const md=['# 懿世界 Qworld · 建设计划',overview,'协作 64 项　·　[造岛 7 项](#qworld)　·　两条路线分别计数。','原计划快照 '+time+'（北京时间）',
 '## 从风铃岛走到伙伴桌前','在「手帐 → 建设手帐」中试试这八个入口。它们贯穿两条路线，不重复计入开发进度。',
 ...fieldwork.map(([id,name,tryIt,rule])=>'### '+id+'　'+name+'\n\n'+tryIt+'\n\n'+rule),'## 首项验收',gates,priorities,summary(counts)]
md.push(criteria,'## 接下来优先做什么',...items.filter(t=>t.state!=='已验证').map(t=>'**'+t.id+'　'+t.name+'　·　'+t.state+'**　'+t.entry),'## 第一周试用清单','以下是建议的日程，没有设置自动派单、消息或定时提醒。',...weekly.map(([d,t,n,m,e])=>'### '+d+'　'+t+'　'+n+'\n\n'+m+'\n\n**留下的证据**　'+e))
function outline(track,level,heading){
 for(const [i,[name,date,goal]] of track.phases.entries()){
  md.push(level+' '+name+'　'+date,goal)
  for(const a of track.items.filter(x=>x.phase===i))md.push(level+'# '+a.id+'　'+a.name+'　·　'+a.state,a.area+' / '+a.priority+' / '+a.owner+'负责 / 前置 '+a.requires,'- **做法**　'+a.action+'\n- **验收**　'+a.goal+'\n- **证据与缺口**　'+a.proof+'\n- **试用路径**　'+a.entry)
 }
 md.push(level+' '+heading,...track.metrics.map(a=>'**'+a[0]+'**　'+a[1]+'。'+a[2]))
}
outline(data,'##','90 天目标与计数规则')
md.push('## Qworld',qworld.overview,'并行计划快照 '+qworld.time+'（北京时间）',summary(qworld.counts),'**首次试用**　'+qworld.gates)
outline(qworld,'###','世界生成引擎验收口径')
write('建设计划.md',md.join('\n\n')+'\n')
mkdirSync('dist',{recursive:true})
write('dist/plan-data.json',JSON.stringify(data))
const cover=read('src/interface/assets/fallback.webp').toString('base64')
const page=`<!doctype html><html lang="zh-CN"><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1">
<title>懿世界 Qworld · 90 天建设计划</title><style>${read('src/plan/page.css')}</style>
<body><main>
<header>
 <div class="hero">
  <div><small id="stamp"></small><h1>懿世界的<br>90 天建设计划</h1><p id="intro"></p><a class="start"></a></div>
  <img width="1280" height="820" src="data:image/webp;base64,${cover}" alt="风铃岛实景，六位常住居民围绕广场和红枫书屋">
 </div>
 <div id="tracks" role="group" aria-label="并行建设路线">
  <a href="#original"><b>应用与协作</b><span></span></a>
  <a href="#qworld"><b>造岛与扩建</b><span></span></a>
 </div>
 <div class="summary"><b></b><a href="#next">还缺哪几步 ↓</a></div>
 <section id="counts" aria-label="按进度筛选"></section>
 <section id="route" aria-label="按阶段筛选"></section><p class="sub">${criteria}</p>
</header>
<details id="next"><summary>接下来优先做什么</summary><p>这里列出本路线尚未完成验证的任务。点标题看具体做法。</p><div id="needs"></div></details>
<details id="fieldwork"><summary>从风铃岛走到伙伴桌前　·　八个体验入口</summary><p>在「手帐 → 建设手帐」中试试这八个入口。它们贯穿两条路线，不重复计入开发进度。</p></details>
<details id="week"><summary>第一周试用清单　·　每天做一件事</summary><p>这是建议的日程。没有设置自动派单、消息或定时提醒。</p></details>
<details id="rules"><summary>排期、分工与验收规则</summary><p>${overview}</p><p>${priorities}</p><blockquote><b>第一项验收</b><br><span></span></blockquote></details>
<nav><input placeholder="搜任务、编号、岗位或目标…" aria-label="搜索"><select aria-label="阶段"></select><select aria-label="进度"></select><select aria-label="优先级"></select><select aria-label="方向"></select><button id="clear">重置</button><a href="#metrics">目标口径 ↓</a></nav>
<div id="found" role="status"></div><div id="tasks"></div><section id="metrics"></section>
</main>
<script>const data=${JSON.stringify(data).replaceAll('<','\\u003c')};
${read('src/plan/page.js')}</script></body></html>`
for(const file of ['建设计划.html','dist/plan.html'])write(file,page)
console.log('原计划',summary(counts))
console.log('Qworld',summary(qworld.counts))
