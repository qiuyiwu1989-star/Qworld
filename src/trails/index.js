// A vocabulary selects which literal phrases are informative enough to connect.
// It does not contain any pair of documents, claims, paraphrases, or inferred synonyms.
export const MAX_SOURCES = 8
const kinds = new Set(['方法论','演讲','幻灯','产品','书章','文章','知识体系'])
const vocabulary = `
产品定义 九宫格 机会识别 五大构成 价值评估 形式追随 四象限 五阶模型 认知工程 四代思维 思维跃迁
智能密度 转化率 智能化分级 生产力悖论 判断让渡 组织重构 AI中枢 中枢型组织 组织认知 学习型组织 决策记忆
上下文模型 上下文工程 场景优选 铝箔纸定律 杠铃结构 软柿子 博士级智能 杰文斯悖论 六大机会 结构性机会
人机协作 人机共生 人机交互 人机思维 智能体 智能体经济 个人AGI 智能资本 智能鸿沟 认知组装者
认知五阶 认知框架 认知深度 认知革命 认知能力 认知产品 认知自我进化 超级个体 时间主权 注意力主权
创造力 判断力 设计思维 设计能力 元学习 终身学习 持续学习 即时学习 自主学习 自主提问 提问 因材施教
提出问题 自我进化 共同进化 共进化 家庭教育 教育变革 人才培养 能力结构 人才鸿沟
应用人才 业务价值 人才飞轮 真实任务 真实场景 真实反馈 义务教育 课程标准 课堂实践 AI素养 AI教育
深度思考 深度工作 设计系统 图书馆 生命周期 核心模型 艺术史 古典诗歌 数据集 知识图谱
护城河 无形资产 网络效应 成本优势 颠覆性创新 技术革命 价值创造 工业革命 历史数据
第一性原理 商业模式 商业创新 价值主张 用户画像 客户画像 产品画像 目标用户 用户行为 用户反馈
用户体验 用户需求 客户需求 客户成功 客户流失 定价战略 市场份额 核心指标 北极星 验证假设
增长飞轮 增长引擎 产品创新 提示词 场景驱动 设计民族志 消费趋势 路演分析 使用场景 战略幻觉
组织变革 战略方向 战略设计 资源分配 业务流程 业务匹配 训练模型 模型能力 能力边界 数据分析
竞争优势 死亡之谷 J曲线 场景价值 企业转型 企业AI转型 AI转型 AI战略 AI造物 AI编程 推荐算法
自动驾驶 意义建构 自下而上 市场信号 商业机会 同理心 连续追问 社会影响 自我实现 金字塔
思维模式 产品开发 差异化 正反馈 系统行为 供需错配 机会窗口 人才建设 社会结构 投资逻辑
颠覆性思维 成本趋近于零 文化符号 行为模式 产品价值 价值放大 身份认同 品牌认知 知识结构
商业价值 产品系统 深度洞察 多巴胺
C2S2B2B AIGD AIGC MEPR CCC KANO JTBD PMF MVP GTM VPC OKR K12 GPT Claude Gemini OpenAI
Vibe_Coding Vibe Skill Agent
`.trim().split(/\s+/).map(t=>t.replaceAll('_',' '))
const ignored = new Set(['方法论','人工智能','ai时代','ai工具','ai产品','核心能力','解决问题','创造未来'])
const clean = s => typeof s==='string' && s.trim() ? s : ''
const key = s => clean(s).toLowerCase().replace(/[ \t\u00a0\u3000]+/gu,'')
const word = c => !!c && /[a-z0-9]/i.test(c)
const addUnique = (array,item) => { if (!array.includes(item)) array.push(item) }

function dictionary(cards) {
  const phrases = new Map()
  for (const term of vocabulary) if (!ignored.has(key(term))) phrases.set(key(term),term)
  // An actual named method can also be a topic. Whole titles only, never arbitrary n-grams.
  for (const item of cards) {
    if (item.kind!=='方法论' || item.title.length>40) continue
    const k = key(item.title)
    if (/^[a-z0-9\p{Script=Han}]{3,14}$/u.test(k) && !ignored.has(k) && !phrases.has(k)) phrases.set(k,item.title)
  }
  return Array.from(phrases, ([k,term])=>({
    k,term,
    // Input characters are limited to Han, alphanumerics and whitespace above.
    pattern:new RegExp(Array.from(k).join('[ \\t\\u00a0\\u3000]*'),'giu')
  }))
}

function evidence(value,field,spec) {
  const {k,term,pattern} = spec
  pattern.lastIndex=0
  let match
  while ((match=pattern.exec(value))) {
    const pos=match.index, end=pos+match[0].length
    if ((word(k[0]) && word(value[pos-1])) || (word(k.at(-1)) && word(value[end]))) continue
    // Never join unrelated fields, tags or paragraphs. Preserve the exact source spelling.
    const left=value.lastIndexOf('\n',pos-1)+1
    const right=value.indexOf('\n',end)
    const stop=right<0 ? value.length : right
    let start=Math.max(left,pos-28), finish=Math.min(stop,end+51)
    if (start>left && /[\uDC00-\uDFFF]/.test(value[start])) --start
    if (finish<stop && /[\uD800-\uDBFF]/.test(value[finish-1])) ++finish
    return {term,field,match:match[0],excerpt:value.slice(start,finish),offset:pos-start,
      cutLeft:start>left,cutRight:finish<stop}
  }
}

function addField(hits,terms,field,text) {
  const normalized=key(text)
  if (!normalized) return
  for (const spec of terms) {
    if (hits.has(spec.k) || !normalized.includes(spec.k)) continue
    const hit=evidence(text,field,spec)
    if (hit) hits.set(spec.k,hit)
  }
}

function validCard(item) {
  if (!item || !kinds.has(item.kind) || !clean(item.id) || !/^[a-z][a-z0-9-]{0,99}$/.test(item.id)) return false
  if (!clean(item.title) || !clean(item.source) || typeof item.url!=='string') return false
  try {
    const url=new URL(item.url)
    return url.origin==='https://qiuyiwu.com' && !url.username && !url.password && !url.search &&
      !/^\/(?:admin|api|local|private|uploads|\.git)(?:\/|$)/i.test(url.pathname)
  } catch { return false }
}

const kindRank = {书章:6,方法论:5,演讲:4,产品:3,幻灯:3,文章:2,知识体系:1}
const strength = {title:12,summary:6,tag:2,text:7}
const byScore = (a,b) => b.score-a.score || (a.order-b.order)
function diversified(edges) {
  const categories=new Set(), first=[], rest=[]
  for (const edge of edges) {
    if (categories.has(edge.to.kind) || edge.to.kind===edge.from.kind) rest.push(edge)
    else { categories.add(edge.to.kind); first.push(edge) }
  }
  return [...first,...rest]
}

export function createTrails(input) {
  const records=Array.isArray(input) ? input.filter(validCard) : []
  const seen=new Set(), duplicates=new Set()
  for (const {id} of records) {
    if (seen.has(id)) duplicates.add(id)
    seen.add(id)
  }
  const rows=records.filter(r=>!duplicates.has(r.id))
  const terms=dictionary(rows)
  const entries=new Map()
  for (const [order,r] of rows.entries()) {
    const tags=Array.isArray(r.tags) ? r.tags.filter(clean) : []
    const item={id:r.id,kind:r.kind,title:r.title,source:r.source,summary:clean(r.summary),
      date:clean(r.date),catalog:r.catalog===true,url:r.url}
    const meta=new Map()
    addField(meta,terms,'title',r.title)
    addField(meta,terms,'summary',r.summary)
    // Book and chapter labels repeat across entire collections. They cannot prove a subject.
    if (r.kind!=='书章') for (const t of tags) addField(meta,terms,'tag',t)
    entries.set(item.id,{item,meta,body:new Map(),order,loaded:false,
      search:[item.title,item.summary,item.source,...tags].map(key)})
  }
  function addBody(record) {
    const entry=entries.get(record?.id)
    if (!entry || entry.item.kind!=='书章' || !clean(record.text)) return false
    if (!['id','title','summary','url','source','kind'].every(field=>entry.item[field]===record[field])) return false
    if (entry.loaded) return true
    addField(entry.body,terms,'text',record.text)
    entry.loaded=true
    return true
  }
  for (const r of rows) if (r.kind==='书章' && r.text) addBody(r)
  const items=Array.from(entries.values(),e=>e.item)
  const get=id=>entries.get(id)?.item
  function search(query='',kind='') {
    const needle=key(query)
    return Array.from(entries.values()).filter(e=>(!kind || e.item.kind===kind) &&
      (!needle || e.search.some(s=>s.includes(needle)))).map(e=>e.item)
  }
  function topics(id) {
    const entry=entries.get(id)
    if (!entry) return []
    return [...entry.meta.values()].sort((a,b)=>strength[b.field]-strength[a.field] ||
      key(b.term).length-key(a.term).length).map(hit=>hit.term)
  }
  function branches(id,omit=[]) {
    const current=entries.get(id)
    if (!current) return []
    const excluded=new Set([id,...omit])
    const edges=[]
    const keys=new Set([...current.meta.keys(),...current.body.keys()])
    for (const next of entries.values()) {
      if (excluded.has(next.item.id)) continue
      const pairs=[]
      for (const k of keys) {
        const a=current.meta.get(k), b=next.meta.get(k)
        // Body-to-body coincidences and common catalogue tags alone are too weak.
        if ((!a && !b) || (a?.field==='tag' && b?.field==='tag')) continue
        const left=current.body.get(k)||a, right=next.body.get(k)||b
        if (!left || !right) continue
        if (k.length<3 && a?.field!=='title' && b?.field!=='title' && left.field!=='text' && right.field!=='text') continue
        const score=Math.min(k.length,7)*3 + strength[a?.field || left.field] + strength[b?.field || right.field]
        pairs.push({left,right,term:left.term,score,order:pairs.length})
      }
      if (!pairs.length) continue
      pairs.sort(byScore)
      const score=pairs[0].score + Math.min(6,(pairs.length-1)*2) + kindRank[next.item.kind]
      edges.push({from:current.item,to:next.item,pairs,score,order:next.order})
    }
    return diversified(edges.sort(byScore))
  }
  return {items, get, topics, search, addBody, branches, loaded:id=>!!entries.get(id)?.loaded}
}

// The browser receives metadata from /shelves. For each visited item, only ask
// the island's own read API for an exact chapter candidate, then verify its text.
export function createReader(index,request) {
  const pending = new Map(), lookups=new Map()
  async function body(id) {
    if (index.get(id)?.kind!=='书章' || index.loaded(id)) return true
    if (!pending.has(id)) pending.set(id, (async()=>{
      try { return index.addBody((await Promise.resolve().then(()=>request('card?id='+encodeURIComponent(id)))).item) }
      catch { return false }
      finally { pending.delete(id) }
    })())
    return pending.get(id)
  }
  async function find(term) {
    if (!lookups.has(term)) lookups.set(term,(async()=>{
      try {
        const reply=await Promise.resolve().then(()=>request('find?q='+encodeURIComponent(term)+'&kind='+encodeURIComponent('书章')))
        if (!Array.isArray(reply.items)) throw new Error()
        // Related suggestions never count as literal evidence.
        return reply.items.filter(i=>index.get(i?.id)?.kind==='书章').map(i=>i.id)
      } catch { lookups.delete(term); return null }
    })())
    return lookups.get(term)
  }
  return async id=>{
    const item=index.get(id)
    if (!item) return {partial:true}
    if (item.kind==='书章') return {partial:!await body(id)}
    const hits=await Promise.all(index.topics(id).slice(0,4).map(find))
    const ids=[]
    for (let rank=0;rank<2;rank++) for (const list of hits) if (list?.[rank]) addUnique(ids,list[rank])
    const checks=await Promise.all(ids.slice(0,6).map(body))
    return {partial:hits.includes(null) || checks.includes(false)}
  }
}

export function follow(index,path,next,term) {
  if (!Array.isArray(path) || !path.length || path.length>=MAX_SOURCES ||
      new Set(path).size!==path.length || !path.every(id=>index.get(id))) return null
  const edge=index.branches(path.at(-1),path).find(e=>e.to.id===next)
  return edge && (!term || edge.pairs.some(p=>p.term===term)) ? [...path,next] : null
}

export function discussion(index,path,selected=[]) {
  if (!Array.isArray(path) || !path.length || path.length>MAX_SOURCES ||
      new Set(path).size!==path.length || !path.every(id=>index.get(id))) return null
  if (!Array.isArray(selected) || (selected.length && selected.length!==path.length-1)) return null
  const terms=[]
  for (let i=1;i<path.length;i++) {
    const edge=index.branches(path[i-1]).find(e=>e.to.id===path[i])
    const pair=selected.length ? edge?.pairs.find(p=>p.term===selected[i-1]) : edge?.pairs[0]
    if (!pair) return null
    addUnique(terms,pair.term)
  }
  const subject=Array.from(terms.length ? terms.join('、') : index.get(path[0]).title).slice(0,100).join('')
  return {sourceIds:[...path],title:'围绕“'+subject+'”，逐份核对材料的依据、分歧与局限。'}
}
