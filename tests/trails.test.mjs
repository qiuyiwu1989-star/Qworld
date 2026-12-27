import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {createLibrary} from '../src/library/index.js'
import {createTrails,createReader,follow,discussion,MAX_SOURCES} from '../src/trails/index.js'

const data=new URL('../local/library.json',import.meta.url)
const installed=existsSync(data)
const synthetic=(id,kind,title,extra={})=>({
  id,kind,title,summary:'测试材料',tags:[],source:'公开出处',url:'https://qiuyiwu.com/long/example.html',...extra
})
const technique=synthetic('method-canvas','方法论','产品定义九宫格')
const lecture=synthetic('talk-canvas','演讲','分享产品定义',{summary:'在九宫格中记录观察。'})
const chapter=synthetic('chapter-canvas','书章','一次试验',{text:'第一段不应拼接。\n这一段谈到产品定义和用户画像。\n另一段的话题。'})
const noText=({text,...item})=>item
function checkHit(row,hit) {
  const originals=hit.field==='tag' ? row.tags : [row[hit.field]]
  assert.ok(originals.some(s=>s.includes(hit.excerpt)),row.id+' · '+hit.term+' 无法回查')
  assert.equal(hit.excerpt.slice(hit.offset,hit.offset+hit.match.length),hit.match)
  assert.ok(hit.excerpt.isWellFormed())
  assert.equal(hit.match.replace(/\s/g,'').toLowerCase(),hit.term.replace(/\s/g,'').toLowerCase())
  if (hit.field==='text') assert.equal(row.kind,'书章')
}

test('只有两端都有原样证据才连线，保留原始摘要、标签和章节段落',()=>{
  const tagged=synthetic('system-phases','知识体系','公开体系',{tags:['产品定义九宫格']})
  const rows=[technique,lecture,chapter,tagged]
  const graph=createTrails(rows)
  const result=graph.branches(technique.id)
  assert.equal(result.length,3)
  const book=result.find(e=>e.to.id===chapter.id)
  assert.equal(book.pairs[0].left.field,'title')
  assert.equal(book.pairs[0].right.field,'text')
  assert.equal(book.pairs[0].right.excerpt,'这一段谈到产品定义和用户画像。')
  const tag=result.find(e=>e.to.id===tagged.id)
  assert.equal(tag.pairs[0].right.field,'tag')
  assert.equal(tag.pairs[0].term,technique.title)
  assert.ok(graph.branches(chapter.id).some(e=>e.to.id===technique.id))
  assert.ok(!graph.items.some(x=>'text' in x))
  assert.deepEqual(graph.search('产品 定义','演讲').map(r=>r.id),[lecture.id])
  assert.equal(graph.search('不存在的主题').length,0)
  assert.equal(graph.search('','书章').length,1)
})

test('通用词、两个分类标签、跨标签与跨段拼接、非书章伪正文均不产生关联',()=>{
  const rows=[
    synthetic('method-ai','方法论','AI 时代',{tags:['创造力']}),
    synthetic('talk-ai','演讲','AI 时代的产品与教育',{tags:['创造力']}),
    synthetic('product-b','产品','人工智能时代的产品和工具',{text:'产品定义',tags:['产品','定义']}),
    synthetic('chapter-blank','书章','序言',{text:'产品\n定义。',tags:['产品定义']}),
    synthetic('slide-b','幻灯','产品',{summary:'定义'}),technique
  ]
  const graph=createTrails(rows)
  for (const r of rows) assert.deepEqual(graph.branches(r.id),[])
  assert.deepEqual(graph.branches('missing'),[])
  assert.deepEqual(graph.branches('',[]),[])
})

test('英文缩写按边界匹配，保留中文与拉丁字符间隙，摘录不会截断代理对',()=>{
  const source=synthetic('talk-a','演讲','Vibe Coding')
  const target=synthetic('slide-a','幻灯','关于 vibe   coding 的思考')
  const wrong=synthetic('product-a','产品','OpenVibe')
  const graph=createTrails([source,target,wrong])
  const edges=graph.branches(source.id)
  assert.equal(edges.length,1)
  const hit=edges[0].pairs.find(p=>p.term==='Vibe Coding').right
  assert.equal(hit.match,'vibe   coding')
  checkHit(target,hit)
  const long={...chapter,text:'😀'+'字'.repeat(27)+'产品定义'+'例'.repeat(50)+'🌊'+'长'.repeat(52)}
  const r=createTrails([long,technique]).branches(technique.id)[0].pairs[0].right
  assert.equal(r.cutRight,true)
  checkHit(long,r)
})

test('不接收缺少出处、外站、工作台、重复编号和畸形条目',()=>{
  const broken=[null,undefined,{},...['','file:///etc/hosts','https://bad.example/','https://qiuyiwu.com/admin/login',
    'https://u:p@qiuyiwu.com/','https://qiuyiwu.com/api/backup','https://qiuyiwu.com/long/a.html?token=secret']
    .map((url,i)=>({...lecture,id:'talk-'+i,url})),
    {...lecture,id:'invalid_id'},{...chapter,source:''}, {...technique,kind:'私人记录'}]
  assert.deepEqual(createTrails(broken).items,[])
  const duplicate=createTrails([technique,lecture,{...lecture,title:'同一编号的另一份材料'}])
  assert.deepEqual(duplicate.items.map(r=>r.id),[technique.id])
  assert.deepEqual(duplicate.branches(technique.id),[])
})

test('路径须逐步相连、去重，保留本人选择的主题词，最多 8 份，只产生圆桌预填内容',()=>{
  const others=Array.from({length:8},(_,i)=>({...lecture,id:'talk-'+i}))
  const stray=synthetic('article-x','文章','断开的起点')
  const graph=createTrails([technique,lecture,stray,...others])
  const path=[technique.id]
  let chain=follow(graph,path,lecture.id,'九宫格')
  assert.deepEqual(path,[technique.id])
  assert.match(discussion(graph,chain,['九宫格']).title,/九宫格/)
  assert.equal(discussion(graph,chain,['假词']),null)
  assert.equal(follow(graph,path,lecture.id,'不存在'),null)
  assert.equal(follow(graph,chain,technique.id),null)
  assert.equal(follow(graph,chain,stray.id),null)
  for (let n=0;chain.length<MAX_SOURCES;n++) chain=follow(graph,chain,others[n].id)
  assert.equal(chain.length,8)
  const payload=discussion(graph,chain)
  assert.deepEqual(Object.keys(payload),['sourceIds','title'])
  assert.deepEqual(payload.sourceIds,chain)
  payload.sourceIds.pop()
  assert.equal(chain.length,8)
  assert.equal(follow(graph,chain,others.at(-1).id),null)
  for(const invalid of [[],['missing'],[lecture.id,lecture.id],[technique.id,stray.id],[...chain,others.at(-1).id]]) {
    assert.equal(discussion(graph,invalid),null)
  }
})

test('按需读取只使用本机书架和已知章节，拓展检索、错误候选或版本不一致不能充当正文',async()=>{
  const graph=createTrails([technique,noText(chapter)])
  assert.deepEqual(graph.branches(technique.id),[])
  const calls=[]
  const read=createReader(graph,async path=>{
    calls.push(path)
    if (path.startsWith('find?')) return {items:[{id:'../../not-local'},chapter],extra:[{item:chapter}]}
    assert.equal(path,'card?id=chapter-canvas')
    return {item:{...chapter,title:'另一版本的章节'}}
  })
  assert.equal((await read(technique.id)).partial,true)
  assert.equal(calls.filter(s=>s.startsWith('card?')).length,1)
  assert.deepEqual(graph.branches(technique.id),[])
  assert.equal(graph.addBody({...chapter,kind:'演讲'}),false)
  const relatedOnly=createReader(graph,async path=>{
    assert.ok(path.startsWith('find?'))
    return {items:[],extra:[{item:chapter}]}
  })
  assert.equal((await relatedOnly(technique.id)).partial,false)
  assert.deepEqual(graph.branches(technique.id),[])
  assert.equal((await read('not-on-shelf')).partial,true)
})

test('重试失败的本机请求，复用成功读取的章节，不把空匹配解释成依据',async()=>{
  const graph=createTrails([technique,noText(chapter)])
  let attempts=0
  const read=createReader(graph,path=>{
    attempts++
    if (attempts===1) throw Error('模拟停机')
    assert.equal(path,'card?id=chapter-canvas')
    return {item:chapter}
  })
  assert.ok((await read(chapter.id)).partial)
  assert.equal((await read(chapter.id)).partial,false)
  assert.equal((await read(chapter.id)).partial,false)
  assert.equal(attempts,2)
  assert.equal(graph.branches(technique.id).length,1)
  const empty=createTrails([technique,{...chapter,text:'没有这样的字句。'}])
  assert.deepEqual(empty.branches(technique.id),[])
})

test('逐一核对公开书架的双向连接、完整原始证据、开放分类与不重复分支',{skip:!installed},t=>{
  const rows=JSON.parse(readFileSync(data,'utf8'))
  const graph=createTrails(rows)
  const source=new Map(rows.map(r=>[r.id,r]))
  assert.equal(graph.items.length,rows.length)
  const directed=new Set(), covered=new Set(), kinds=new Set(), words=new Set()
  for (const row of rows) {
    const edges=graph.branches(row.id)
    const peers=new Set()
    for (const edge of edges) {
      assert.equal(edge.from.id,row.id)
      assert.notEqual(edge.to.id,row.id)
      assert.ok(!peers.has(edge.to.id))
      peers.add(edge.to.id)
      assert.ok(edge.pairs.length)
      directed.add(row.id+'|'+edge.to.id)
      covered.add(row.id)
      kinds.add(row.kind)
      for (const pair of edge.pairs) {
        checkHit(source.get(row.id),pair.left)
        checkHit(source.get(edge.to.id),pair.right)
        words.add(pair.term)
        assert.equal(pair.left.term,pair.right.term)
        assert.ok(!['AI','产品','方法论','时代','教育','工作'].includes(pair.term))
      }
    }
  }
  for (const pair of directed) assert.ok(directed.has(pair.split('|').reverse().join('|')))
  assert.equal(kinds.size,7)
  assert.ok(covered.size)
  t.diagnostic('有分支 '+covered.size+' / '+rows.length+' · 不重复连接 '+directed.size/2+' 对 · 连接词 '+words.size+' 个')
})

test('从实际元数据开始补查正文，方法、演讲、幻灯和产品都有可追溯的入口',{skip:!installed},async()=>{
  const library=createLibrary(JSON.parse(readFileSync(data,'utf8')))
  for (const id of ['method-nine-grid','talk-zhepai-15','slide-atom-0777','product-bookpress','chapter-education-10']) {
    const graph=createTrails(library.items)
    const calls=[]
    const read=createReader(graph,async path=>{
      calls.push(path)
      const [route,text]=path.split('?'), params=new URLSearchParams(text)
      if (route==='card') return {item:library.get(params.get('id'))}
      assert.equal(route,'find')
      assert.equal(params.get('kind'),'书章')
      return {items:library.search(params.get('q'),{kind:'书章',limit:320})}
    })
    await read(id)
    const branches=graph.branches(id)
    assert.ok(branches.length)
    assert.ok(calls.filter(path=>path.startsWith('card?')).length<=6)
    assert.ok(calls.filter(path=>path.startsWith('find?')).length<=4)
    for (const e of branches) {
      checkHit(library.get(id),e.pairs[0].left)
      checkHit(library.get(e.to.id),e.pairs[0].right)
    }
    if (id==='method-nine-grid') {
      const chapter=branches.find(e=>e.to.id==='chapter-revolution-12')
      assert.ok(chapter)
      assert.equal(chapter.pairs[0].right.field,'text')
      assert.equal(chapter.pairs[0].term,'产品定义')
      assert.deepEqual(new Set(branches.slice(0,4).map(e=>e.to.kind)),new Set(['书章','演讲','幻灯','知识体系']))
    }
  }
})

test('逐项模拟首次打开，按类别汇总可读分支与可达书章，服务只取公开索引',{skip:!installed},async t=>{
  const library=createLibrary(JSON.parse(readFileSync(data,'utf8')))
  const summary=new Map()
  for (const item of library.items) {
    const graph=createTrails(library.items)
    const read=createReader(graph,async path=>{
      const [name,query]=path.split('?')
      const p=new URLSearchParams(query)
      if (name==='card') {
        const book=library.get(p.get('id'))
        assert.equal(book.kind,'书章')
        return {item:book}
      }
      assert.equal(name,'find')
      assert.equal(p.get('kind'),'书章')
      return {items:library.search(p.get('q'),{kind:'书章',limit:320})}
    })
    assert.equal((await read(item.id)).partial,false)
    if (!summary.has(item.kind)) summary.set(item.kind,{total:0,linked:0,chapters:0})
    const counts=summary.get(item.kind)
    const edges=graph.branches(item.id)
    counts.total++
    if (edges.length) counts.linked++
    if (edges.some(e=>e.to.kind==='书章')) counts.chapters++
    for (const edge of edges) {
      checkHit(library.get(item.id),edge.pairs[0].left)
      checkHit(library.get(edge.to.id),edge.pairs[0].right)
    }
  }
  for (const [kind,n] of summary) {
    t.diagnostic(kind+' · 共 '+n.total+' 份 · 有分支 '+n.linked+' 份 · 可直接找到书章 '+n.chapters+' 份')
  }
})
