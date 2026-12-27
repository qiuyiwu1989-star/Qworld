import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,existsSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {createLibrary} from '../src/library/index.js'
import {compileLibrary,statistics} from '../src/library/build.mjs'

const site = fileURLToPath(new URL('../../qiuyiwu.com/',import.meta.url))
const generated = fileURLToPath(new URL('../local/library.json',import.meta.url))
const canCompile = existsSync(site + 'ai-revolution/data/search-index.json')
const records = canCompile ? compileLibrary(site) :
  existsSync(generated) ? JSON.parse(readFileSync(generated,'utf8')) : []
const library = createLibrary(records)
const corpus = (name,fn) => test(name, {skip:!records.length && 'No local site or compiled corpus'}, fn)
const sample = {id:'one',kind:'书章',title:'小岛的时光',source:'公开课',summary:'测试摘要',tags:['甲片','乙片'],url:'https://qiuyiwu.com/'}

test('严格搜索不跨标签或段落拼词，拒绝空记录和重复编号', () => {
  const lib = createLibrary([{...sample,text:'开始上课\n以后再说'}])
  assert.equal(lib.search('  ').length,1)
  assert.equal(lib.search('上课以后').length,0)
  assert.equal(lib.search('甲片乙片').length,0)
  assert.equal(lib.search('！').length,0)
  assert.equal(lib.search('小岛',{limit:0}).length,0)
  assert.equal(lib.search('小岛',{limit:-4}).length,0)
  assert.equal(lib.get('unknown'),undefined)
  assert.equal(lib.cite('unknown'),undefined)
  assert.equal(lib.verify(null),false)
  assert.throws(() => createLibrary([sample,sample]), /编号重复/)
  assert.throws(() => createLibrary([{}]), /缺少必要字段/)
})
test('正文长段按原始位置截取，保留标点和有效 Unicode 码点', () => {
  const text = '开篇'.repeat(218)+'🌱'+ '在'.repeat(31)+'AI / 教育'+'晴天'.repeat(172)
  const lib = createLibrary([{...sample,text}])
  const c = lib.cite('one','ＡＩ教育')
  assert.equal(c.field,'text')
  assert.ok(c.excerpt.includes('AI / 教育'))
  assert.ok(text.includes(c.excerpt))
  assert.ok(c.excerpt.isWellFormed())
  assert.ok(c.excerpt.length <= 156)
  assert.ok(lib.verify(c))
})
test('核对引用时拒绝改写、伪造命中词、替换来源和链接', () => {
  const lib = createLibrary([{...sample,text:'瓢虫在草叶上'}])
  const c = lib.cite('one','草叶')
  assert.ok(lib.verify({...c,matched:'瓢虫'}))
  for (const patch of [
    {id:'unknown'},{kind:'文章'},{source:'另一来源'},{title:'换题'},
    {url:'https://example.org/'},{field:'summary'},{field:'constructor'},
    {excerpt:'瓢虫在树叶上'},{excerpt:''},{matched:'蝴蝶'}
  ]) assert.equal(lib.verify({...c,...patch}), false)
})
corpus('七类公开材料和三本书逐章覆盖，首页按类别轮转', () => {
  const stats=statistics(records)
  assert.deepEqual(stats.books,{'AI 认知革命':41,'AI 教育':16,'AI 转型':18})
  const expected={'书章':75,'演讲':28,'方法论':124,'产品':14,'文章':9,'知识体系':14,'幻灯':15}
  for (const [kind,n] of Object.entries(expected)) {
    assert.ok(stats.kinds[kind]>=n,kind)
    assert.equal(library.search('',{kind,limit:1e5}).length,stats.kinds[kind])
  }
  assert.ok(stats.chapterCharacters>=340000)
  assert.equal(new Set(library.search('',{limit:7}).map(c=>c.kind)).size,7)
  assert.equal(library.search('第40讲',{kind:'书章'}).length,0)
  assert.equal(library.get('chapter-revolution-40').source,'《AI 认知革命》 · 终章')
  assert.ok(!library.items.some(c => Object.hasOwn(c,'text')))
  assert.ok(records.filter(c=>c.text).every(c=>c.kind==='书章'))
})
corpus('所有标题均可按原题找回，出处和摘录可逐条复核', () => {
  for (const record of records) {
    assert.ok(library.search(record.title,{limit:6}).some(r => r.id===record.id),record.id)
    const citation=library.cite(record.id)
    assert.ok(library.verify(citation), record.id)
    assert.ok(record.summary.includes(citation.excerpt))
    assert.equal(citation.field,'summary')
  }
})
corpus('章节深处的文字能被召回，检索结果可按书追溯', () => {
  // Pick a mid-chapter line in each chapter; check text-only retrieval beyond index labels.
  for (const record of records.filter(r=>r.kind==='书章')) {
    const lines=record.text.split('\n').filter(l=>l.length>22)
    const term=lines[Math.floor(lines.length/2)].slice(4,18)
    assert.ok(library.search(term,{limit:100}).some(r=>r.id===record.id),record.id)
    assert.ok(library.verify(library.cite(record.id,term)),record.id)
  }
  const flywheel=library.search('数据是前置导航',{kind:'书章'})[0]
  assert.equal(flywheel.title,'飞轮逻辑')
  const quote=library.cite(flywheel.id,'数据是前置导航')
  assert.equal(quote.field,'text')
  assert.match(quote.excerpt,/数据是前置导航/)
  assert.equal(library.search('新家庭成员')[0].title,'大分离时代')
  assert.equal(library.search('AI 认知革命 第十八讲')[0].title,'五类不可交出的判断力')
  assert.equal(library.search('个 人 ａｇｉ')[0].id,'talk-zhepai-15')
  assert.equal(library.search('BookPress')[0].kind,'产品')
})
corpus('关键词拓展只在严格搜索落空时启用，每个词都能在对应材料里找到', () => {
  const queries=['自主提问','如何判断孩子是自主提问还是复述']
  for (const q of queries) {
    assert.deepEqual(library.search(q),[])
    const matches=library.related(q,{kind:'书章',limit:3})
    assert.equal(matches.length,3)
    assert.equal(matches[0].item.book,'AI 教育')
    for (const {item,term} of matches) {
      assert.equal(item.kind,'书章')
      assert.ok(q.includes(term))
      assert.ok(library.search(term,{limit:1000}).some(r=>r.id===item.id))
      const ref=library.cite(item.id,term)
      assert.ok(ref.excerpt.includes(term),item.id)
      assert.ok(library.verify({...ref,matched:term}))
    }
  }
  assert.equal(library.related('自主提问')[0].term,'提问')
  assert.equal(library.related('如何判断孩子是自主提问还是复述')[0].term,'复述')
  assert.deepEqual(library.related('AI 教育 第 3 章').map(o=>o.item.id),['chapter-education-03'])
  assert.deepEqual(library.related('AI 教育 第 30 章'),[])
  assert.deepEqual(library.related('个人 AGI'),[])
  for(const q of ['','不要XQZ987654321','完全不存在XYZ不存在','外星人开咖啡馆','如何制造量子隐形时空穿梭机','星际冰淇淋与火星中微子','给我举一个例子','帮我整理几条耕地自动化建议']){
    assert.deepEqual(library.related(q),[],q)
  }
})
corpus('全部出处均为本地站点对应的公开网页，不携带私有路径、凭据或原始工作台数据', () => {
  assert.equal(new Set(records.map(c=>c.url)).size,records.length)
  const allowed=new Set(['id','kind','title','summary','source','url','tags','book','number','date','text','catalog'])
  for (const record of records) {
    const loc=new URL(record.url)
    assert.equal(loc.origin,'https://qiuyiwu.com')
    assert.equal(loc.search,'')
    assert.doesNotMatch(loc.pathname,/^\/(?:data|uploads|admin|api)\//)
    if(record.catalog)assert.ok(decodeURIComponent(loc.hash).includes(record.title))
    if(canCompile)assert.ok(existsSync(site+loc.pathname.slice(1)+(loc.pathname.endsWith('/')?'index.html':'')),record.url)
    assert.ok(Object.keys(record).every(k=>allowed.has(k)))
    assert.doesNotMatch(JSON.stringify(record),/\/Users\/|[\w.+-]+@[\w.-]+\.[a-z]{2,}|\b1[3-9]\d{9}\b|(?:api[_-]?key|token|password)\s*[:=]|<script\b/i)
    assert.doesNotMatch(record.summary,/\*\*| > \*\*|\uFFFD/)
  }
})
