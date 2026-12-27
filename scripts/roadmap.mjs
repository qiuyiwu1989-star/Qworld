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
const visited=new Set()
function visit(item,chain=[]){
 assert(item&&!chain.includes(item.id),'任务依赖存在环路或缺少条目 '+[...chain,item?.id].join(' → '))
 if(visited.has(item.id))return
 for(const id of item.requires.split('、'))if(id!=='—')visit(items.find(x=>x.id===id),[...chain,item.id])
 visited.add(item.id)
}
items.forEach(x=>visit(x))
for(let item of items) for(let id of item.requires.split('、'))assert(id==='—'||items.some(x=>x.id===id))
const overview='90 天拟定周期为 2026 年 12 月 27 日至 2027 年 3 月 26 日。阶段是目标窗口，可提前并行。状态以最后核验为准，未安排后台定时开发。'
const priorities='P0 影响真实交付或控制权，P1 提升工作与生活体验，P2 先用隔离样例探索。负责方向表示开发分工，居民账号与实际执行端分开核验。'
const gates='先让范德从自己的公开资料里找出与“自主提问”有关的材料。打开原文核对，要求换一个角度，再亲自采纳或驳回。返回小岛，旧稿、修改依据和最终作品都还在。'
const time=read('src/plan/verified-at.txt','utf8').trim()
const criteria='“已验证”指当前任务的本机验收条件已有证据。涉及外部身份和长期使用的部分单列。计划日期是复验窗口，可根据真实工作调整。'
const labels=['已验证','部分可用','开发中','待接入','待验证','计划中']
const counts=labels.map(k=>[k,items.filter(x=>x.state===k).length])
assert.equal(counts.reduce((n,[,k])=>n+k,0),64,'存在未知状态')
const md=['# 懿世界 · 建设计划',overview,'快照 '+time+'（北京时间）','## 首项验收',gates,priorities,counts.map(([k,v])=>k+' '+v).join('　')]
md.push(criteria,'## 接下来优先做什么',...items.filter(t=>t.state!=='已验证').map(t=>'**'+t.id+'　'+t.name+'　·　'+t.state+'**　'+t.entry),'## 第一周试用清单','以下是建议的日程，没有设置自动派单、消息或定时提醒。',...weekly.map(([d,t,n,m,e])=>'### '+d+'　'+t+'　'+n+'\n\n'+m+'\n\n**留下的证据**　'+e))
for(let [i,[n,date,d]] of phases.entries()){
 md.push('## '+n+'　'+date,d)
 for(let a of items.filter(x=>x.phase===i))md.push('### '+a.id+'　'+a.name+'　·　'+a.state,a.area+' / '+a.priority+' / '+a.owner+'负责 / 前置 '+a.requires,'- **做法**　'+a.action+'\n- **验收**　'+a.goal+'\n- **证据与缺口**　'+a.proof+'\n- **试用路径**　'+a.entry)
}
md.push('## 90 天目标与计数规则',...metrics.map(a=>'**'+a[0]+'**　'+a[1]+'。'+a[2]))
write('建设计划.md',md.join('\n\n')+'\n')
mkdirSync('dist',{recursive:true})
write('dist/plan-data.json',JSON.stringify({items,phases,metrics,counts,weekly,time}))
const cover=read('src/interface/assets/fallback.webp').toString('base64')
const page='<!doctype html><html lang="zh-CN"><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>懿世界 · 90 天建设计划</title><style>'+read('src/plan/page.css')+'</style><body><main><header><div class="hero"><div><small>懿世界　/　风铃岛　　'+time+' · 北京时间</small><h1>懿世界的<br>90 天建设计划</h1><p>六位岛民，四座岛。先和一位伙伴做成一件事，再让整个小队学会接力。</p><a href="#task-06" class="start">从第一份委托开始　↗</a></div><img width="1280" height="820" src="data:image/webp;base64,'+cover+'" alt="风铃岛实景，六位常住居民围绕广场和红枫书屋"></div><div class="summary"><b>64 项建设任务</b><a href="#next">还缺哪几步 ↓</a></div><section id="counts"></section><section id="route" aria-label="按阶段筛选"></section><p class="sub">'+criteria+'</p></header><details id="next"><summary>接下来优先做什么</summary><p>这里只列仍需实测、本人判断或外部接入的任务。点标题看具体做法。</p><div id="needs"></div></details><details id="week"><summary>第一周试用清单　·　每天做一件事</summary><p>这是建议的日程。没有设置自动派单、消息或定时提醒。</p></details><details id="rules"><summary>排期、分工与验收规则</summary><p>'+overview+'</p><p>'+priorities+'</p><blockquote><b>第一项验收</b><br>'+gates+'</blockquote></details><nav><input placeholder="搜任务、编号、岗位或目标…" aria-label="搜索"><select aria-label="阶段"></select><select aria-label="进度"></select><select aria-label="优先级"></select><select aria-label="方向"></select><button id="clear">重置</button><a href="#metrics">目标口径 ↓</a></nav><div id="found"></div><div id="tasks"></div><section id="metrics"><h2>怎么衡量成长</h2></section></main><script>const data='+JSON.stringify({items,phases,metrics,counts,weekly}).replaceAll('<','\\u003c')+';\n'+read('src/plan/page.js')+'</script></body></html>'
for(let file of ['建设计划.html','dist/plan.html'])write(file,page)
console.log(counts)

