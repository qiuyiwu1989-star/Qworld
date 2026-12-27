import {btn,copy,disclose,el,empty,field,icon,input,line,link,note,p,primary,row,select,short,tab,title,wrap} from '../interface/dom.js'
import {createTrails,createReader,follow,discussion,MAX_SOURCES} from './index.js'
import {styles} from './style.js'

const colors={'书章':'#2d604e','演讲':'#945322','产品':'#165d79','方法论':'#75477b','知识体系':'#5b6330','文章':'#91504e','幻灯':'#964323'}
const fields={title:'标题',summary:'摘要',tag:'索引标签',text:'书章正文'}
const sessions=new WeakMap()
const pageSize=4
const lookup=async request=>{
  if (!sessions.has(request)) sessions.set(request,(async()=>{
    const index=createTrails(await request('shelves'))
    const read=createReader(index,request)
    return {index,read}
  })())
  try { return await sessions.get(request) }
  catch (error) { sessions.delete(request); throw error }
}

function curve(last,color) {
  const vector=(tag,attrs)=>{
    const n=document.createElementNS('http://www.w3.org/2000/svg',tag)
    for(const [k,v] of Object.entries(attrs)) n.setAttribute(k,v)
    return n
  }
  const svg=vector('svg',{class:'yt-curve',viewBox:'0 0 42 68',preserveAspectRatio:'none','aria-hidden':'true'})
  svg.append(vector('path',{d:(last?'M26 0V7':'M26 0V68')+' M26 5 C26 19 9 18 9 28 S26 38 42 38',
    fill:'none',stroke:'#8ca57d','stroke-linecap':'round'}))
  svg.append(vector('path',{d:'M9 28Q-1 22 4 16Q14 19 9 28Z',stroke:'none',fill:'#86a57b'}))
  svg.append(vector('circle',{cx:34,cy:38,r:4,fill:color,stroke:'#f5f3de','stroke-width':1.5}))
  return svg
}
function chooser(values,value,change,label) {
  const n=select(values,value,change)
  n.setAttribute('aria-label',label)
  return n
}
function quote(c,item,hit) {
  const text=copy(''), left=hit.excerpt.slice(0,hit.offset), right=hit.excerpt.slice(hit.offset+hit.match.length)
  text.append((hit.cutLeft?'…':'')+left,el('mark',hit.match),right+(hit.cutRight?'…':''))
  const box=wrap('yt-pair',
    wrap('yt-label',el('span',item.kind+' · '+fields[hit.field]),
      link(item.catalog?'查看目录出处':'回到资料',()=>c.open('read',{id:item.id,q:hit.match}))),
    hit.field!=='title' && el('div',item.title,'yt-title'),text,
    el('small',item.source))
  box.style.setProperty('--accent',colors[item.kind])
  return box
}

export async function trails(c,a={}) {
  const visible=()=>!c.visible || c.visible()
  const show=(...nodes)=>{
    if (!visible()) return
    c.render('知识路径',el('style',styles),wrap('yt',...nodes))
  }
  show(note('正在翻阅本机公开书架…'))
  let session
  try { session=await lookup(c.request) }
  catch {
    show(empty('暂时无法读取本机书架','检查本机连接后再试。',btn('重新读取',()=>trails(c,a)),link('返回',()=>c.pop())))
    return
  }
  if (!visible()) return
  const {index,read}=session
  if (!index.items.length) {
    show(empty('书架还没有可用的资料','需要带标题和公开出处的书架条目。',btn('回到书架',()=>c.open('library'))))
    return
  }
  let epoch=0
  const open=(item,q='')=>c.open('read',{id:item.id,q})
  const first=index.get('method-nine-grid') || index.items.find(r=>r.kind==='方法论') || index.items[0]
  if (!Array.isArray(a.path)) a.path=[a.id || first.id]
  if (!Array.isArray(a.terms)) a.terms=[]
  if (a.path.length>MAX_SOURCES || new Set(a.path).size!==a.path.length) a.path=[]
  function clearBranch() {
    a.page=0;a.kind='';a.choice=''
  }
  function reset(id) {
    a.id=id;a.path=[id];a.terms=[];a.picker=false
    clearBranch()
    return focus()
  }
  function rewind(i) {
    a.path=a.path.slice(0,i+1)
    a.terms=a.terms.slice(0,i)
    clearBranch()
    return focus()
  }
  function choose(missing=false) {
    ++epoch
    a.picker=true
    const out=wrap('yt-list')
    const reload=()=>{
      const rows=index.search(a.q,a.sourceKind)
      const limit=a.limit || 12
      out.replaceChildren(
        note('本机书架 · '+rows.length+' 份'),
        ...rows.slice(0,limit).map(r=>line(r.title,
          [r.kind,r.date || short(r.source,30),r.catalog && '目录定位'].filter(Boolean).join(' · '),
          ()=>reset(r.id),'next','book')))
      if (!rows.length) out.append(note('没有命中。请换个关键词，或清除分类。'))
      if (rows.length>limit) out.append(link('继续浏览',()=>{a.limit=limit+12;reload()}))
    }
    const keyword=input(a.q,'查标题、摘要、标签或出处',v=>{a.q=v;a.limit=12;reload()},0,100)
    keyword.setAttribute('aria-label','搜索公开资料')
    const types=[...new Set(index.items.map(x=>x.kind))]
    const byKind=chooser([['','全部分类'],...types.map(x=>[x,x])],a.sourceKind || '',v=>{
      a.sourceKind=v;a.limit=12;reload()
    },'起点分类')
    show(missing && wrap('callout',p('原资料已不可用，请重新选一个起点。')),
      wrap('yt-toolbar',title('从一份资料出发'),el('span','','yt-space'),
        !missing && btn('回到原路径',()=>{a.picker=false;return focus()},'chip','back')),
      note('选择后会开始一条新路径。每条分支都能核对两端的文字。'),
      keyword,field('起点分类',byKind),out)
    reload()
  }
  function trail() {
    const records=a.path.map(id=>index.get(id))
    const steps=records.map((r,i)=>{
      const edge=i ? index.branches(records[i-1].id).find(e=>e.to.id===r.id) : null
      const hit=edge?.pairs.find(p=>p.term===a.terms[i-1]) || edge?.pairs[0]
      const item=btn(short(r.title,45),()=>open(r,hit?.right.match),'link')
      const text=wrap('grow',el('small',(i+1)+' · '+r.kind+(hit?' · 同词“'+hit.term+'”':'')),item)
      return wrap('yt-crumb',text,i<records.length-1 && btn('退回这里',()=>rewind(i),'chip'))
    })
    const group=disclose('已选路径 · '+records.length+' / '+MAX_SOURCES,...steps,
      note('沿分支继续时增加一份。选择之前的节点可以缩短路径。'))
    const send=primary('带 '+records.length+' 份去圆桌',()=>{
      const payload=discussion(index,a.path,a.terms)
      if (payload) c.open('meet',payload)
      else choose(true)
    },'people')
    return wrap('',wrap('yt-toolbar',btn('换起点',()=>choose(),'chip','search'),
      records.length>1 && btn('退一步',()=>rewind(records.length-2),'chip','back'),send),
      group)
  }
  function compare(edge) {
    const panel=wrap('yt-evidence')
    const pathFull=a.path.length>=MAX_SOURCES
    let selected=edge.pairs[0]
    const proceed=primary('加入路径，继续看',()=>{
      const path=follow(index,a.path,edge.to.id,selected.term)
      if (!path) return
      a.path=path
      a.terms=[...a.terms,selected.term]
      clearBranch()
      return focus()
    },'arrow')
    proceed.disabled=pathFull
    const pick=pair=>{
      selected=pair
      const terms=edge.pairs.length>1 && row(...edge.pairs.map(hit=>tab(hit.term,pair===hit,()=>pick(hit))))
      panel.replaceChildren(...[
        title('两边都出现了“'+pair.term+'”'),terms,
        note('同词是阅读线索。是否讨论同一件事、观点是否一致，请对照出处判断。'),
        quote(c,edge.from,pair.left),quote(c,edge.to,pair.right),
        pathFull && note('已选满 8 份。可以退一步，或换个起点。'),
        row(proceed,link('先读这一份',()=>open(edge.to,pair.right.match)))
      ].filter(Boolean))
    }
    pick(edge.pairs[0])
    return panel
  }
  function graph(root,edges) {
    const links=wrap('yt-map')
    links.setAttribute('role','group')
    links.setAttribute('aria-label','资料共现分支。选择一份可查看两端证据。')
    const origin=btn('',()=>open(root),'yt-origin')
    origin.append(el('span',icon('tree'),'yt-seed'),
      wrap('grow',el('small','第 '+a.path.length+' 站 · '+root.kind+(root.date?' · '+root.date:'')),el('b',root.title)),icon('next'))
    links.append(origin)
    const detail=wrap('')
    detail.setAttribute('aria-live','polite')
    const buttons=[]
    const active=edges.find(edge=>edge.to.id===a.choice) || edges[0]
    const highlight=edge=>{
      a.choice=edge.to.id
      buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(edges[i]===edge)))
      detail.replaceChildren(compare(edge))
    }
    for (const [i,edge] of edges.entries()) {
      const {to,pairs}=edge
      const name=el('small',pairs[0].term)
      name.append(el('span','· '+to.kind,'yt-kind'))
      const leaf=btn('',()=>{
        highlight(edge)
        detail.scrollIntoView({block:'nearest'})
      },'yt-edge')
      leaf.style.setProperty('--accent',colors[to.kind])
      leaf.setAttribute('aria-label',to.kind+' · '+to.title+' · 查看“'+pairs[0].term+'”的依据')
      leaf.append(wrap('grow',name,el('b',to.title)),icon('next'))
      buttons.push(leaf)
      links.append(wrap('yt-branch',curve(i===edges.length-1,colors[to.kind]),leaf))
    }
    if (active) highlight(active)
    return wrap('',links,detail)
  }
  function list(root,edges) {
    return wrap('yt-list',line(root.title,'当前 · '+root.kind+' · '+root.source,()=>open(root),'next','book'),
      ...edges.map(edge=>disclose(edge.to.kind+' · '+edge.to.title+'　“'+edge.pairs[0].term+'”',compare(edge))))
  }
  function draw(root,partial) {
    const all=index.branches(root.id,a.path)
    const counts=new Map()
    for (const {to} of all) counts.set(to.kind,(counts.get(to.kind)||0)+1)
    if (!counts.has(a.kind)) a.kind=''
    const filtered=all.filter(e=>!a.kind || e.to.kind===a.kind)
    const pages=Math.max(1,Math.ceil(filtered.length/pageSize))
    a.page=Math.max(0,Math.min(Number.isInteger(a.page)?a.page:0,pages-1))
    const batch=filtered.slice(a.page*pageSize,(a.page+1)*pageSize)
    const mode=value=>{a.textOnly=value;draw(root,partial)}
    const byKind=chooser([['','全部分支 · '+all.length],...[...counts].map(([k,n])=>[k,k+' · '+n])],a.kind,k=>{
      a.kind=k;a.page=0;a.choice='';draw(root,partial)
    },'按分类筛选分支')
    const paging=(dir,label,image)=>{
      const b=btn('',()=>{a.page+=dir;a.choice='';draw(root,partial)},'chip',image)
      b.setAttribute('aria-label',label)
      b.disabled=a.page+dir<0 || a.page+dir>=pages
      return b
    }
    const pager=wrap('yt-page',paging(-1,'上一页分支','back'),el('span',(a.page+1)+' / '+pages),paging(1,'下一页分支','next'))
    show(trail(),
      wrap('yt-toolbar',tab('分支图',!a.textOnly,()=>mode(false)),tab('文字',!!a.textOnly,()=>mode(true)),
        el('span','','yt-space'),el('span','仅预填，确认后才发送','yt-number')),
      partial && wrap('callout',note('部分章节尚未取得，仅显示已经核对的线索。'),link('重试核对',()=>focus())),
      all.length && wrap('yt-filter',byKind,pages>1 && pager),
      a.textOnly ? list(root,batch) : graph(root,batch),
      !all.length && empty('暂时没有新的共现分支','已排除走过的资料。当前能核对的内容不足以继续连线，可以直接读资料，或换个起点。',
        btn('阅读这份资料',()=>open(root)),btn('换一个起点',()=>choose())),
      disclose('这些分支怎样找到？',
        note('只在公开书架的标题、摘要、主题标签和本机书章正文里找实际出现的词。优先展示不同分类，正文按少量候选逐份核对。'),
        note('没有演讲全文、产品实测或幻灯原图时，保留已有的文字与出处。资料之间没有自动建立引用或因果关系。')))
  }
  async function focus() {
    const root=index.get(a.path.at(-1))
    if (!root || !discussion(index,a.path,a.terms)) return choose(true)
    const current=++epoch
    show(note('正在核对“'+short(root.title,35)+'”的本机出处…'))
    const {partial}=await read(root.id)
    if (current===epoch && visible()) draw(root,partial)
  }
  if (a.picker) return choose(!index.get(a.path.at(-1)))
  return focus()
}
