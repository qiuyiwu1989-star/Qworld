import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,writeFileSync,mkdtempSync,rmSync,readFileSync,symlinkSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {compileLibrary} from '../src/library/build.mjs'
import {createLibrary} from '../src/library/index.js'
import {verifyPublicPages} from '../src/library/verify-links.mjs'
import {buildWorkLinks,compileWorkLinks,publicSources} from '../src/library/build-links.mjs'
import {workIndex,readWorkLinks} from '../src/library/links.mjs'
import {checkedAt,selections} from '../src/library/links-reviewed.mjs'
import {talkSection,slideText,productCard,productDetail,localCatalogue} from '../src/library/links-source.mjs'

const site=fileURLToPath(new URL('../../qiuyiwu.com/',import.meta.url))
const available=existsSync(site+'data/talks-index.json') && existsSync(site+'ai-education/data/chapters.json')
const corpus=(label,fn)=>test(label,{skip:!available && '没有本机公开站点源码'},fn)
const temp=fn=>{
  const dir=mkdtempSync(join(tmpdir(),'island-public-links-'))
  try { return fn(dir) } finally { rmSync(dir,{recursive:true,force:true}) }
}
const cards=available ? compileLibrary(site) : []
const index=available ? compileWorkLinks(site,cards) : undefined
const resolveWork=workIndex(index)
const approved=cards.filter(row=>['演讲','幻灯','产品'].includes(row.kind))

test('定稿清单只含同站公开实录锚点、单页幻灯和明示的产品档案',()=>{
  assert.equal(selections.length,57)
  assert.equal(new Set(selections.map(s=>s.id)).size,57)
  assert.equal(new Set(selections.map(s=>s.path)).size,57)
  for (const entry of selections) {
    assert.match(entry.path,/^\/(?:speakings\/[a-z0-9-]+\/#[a-z0-9-]+|slides-html\/atom-\d+\.html|products\/[a-z0-9-]+\.html)$/)
    assert.match(entry.proof,/^[A-Za-z0-9_-]{43}$/)
    assert.ok(Number.isInteger(entry.start) && entry.start>=0)
    assert.ok(Number.isInteger(entry.length) && entry.length>=0)
  }
})
corpus('57 条均有独立可复核的短预览。书章、MCP 主索引和其余类型保持原有字段',()=>{
  assert.equal(approved.length,57)
  assert.equal(index.works.length,approved.length)
  assert.equal(cards.map(resolveWork).filter(Boolean).length,57)
  const library=createLibrary(cards)
  for (const card of approved) {
    const w=resolveWork(library.get(card.id))
    assert.ok(w?.verified,card.id)
    assert.equal(w.id,card.id)
    assert.equal(w.checkedAt,checkedAt)
    assert.equal(w.detailUrl.startsWith('https://qiuyiwu.com/'),true)
    assert.match(w.preview,/\p{Script=Han}/u)
    assert.doesNotMatch(w.preview,/https?:|\/Users\/|<[^>]+>|&quot;|@|<script/)
    assert.ok(w.preview.length>=15 && w.preview.length<=480)
    assert.ok(Object.isFrozen(w) && Object.isFrozen(w.notes))
    assert.ok(!('text' in card) && !('preview' in card) && !('work' in card))
    if(card.kind==='演讲'){
      assert.ok(w.detailUrl.startsWith(card.url+'#'))
      assert.equal(w.date,card.date)
      assert.ok(library.search(w.catalogTitle,{kind:'演讲',limit:30}).some(r=>r.id===card.id))
    }else if(card.kind==='幻灯'){
      assert.equal(w.detailUrl,card.url)
      assert.equal(w.dateLabel,'HTML 重制日期')
      assert.equal(w.date,'2026-08-11')
    }else{
      assert.ok(card.catalog)
      assert.equal(w.date,'')
      assert.match(w.dateLabel,/未标明/)
      assert.equal(w.preview.split('\n').length,3)
      assert.ok(w.notes.some(n=>n.includes('未访问')))
      assert.match(w.detailUrl,/^https:\/\/qiuyiwu\.com\/products\/[a-z0-9-]+\.html$/)
    }
  }
  assert.equal(resolveWork(undefined),null)
  assert.equal(resolveWork({id:'__proto__'}),null)
})
corpus('旧目录别名、版本差异和只精确到月的页首有明确说明',()=>{
  const card=id=>cards.find(c=>c.id==='talk-'+id)
  const work=id=>resolveWork(card(id))
  for (const id of ['tianyuan','operator','yuquan','sinomach','zheda-mba']) {
    assert.equal(card(id).title,work(id).pageTitle)
    assert.ok(card(id).tags.includes(work(id).catalogTitle))
    assert.match(work(id).notes.join(' '),/另题/)
    assert.ok(resolveWork({...card(id),title:work(id).catalogTitle}))
  }
  assert.match(work('zhepai-15').notes.join(' '),/版本差异/)
  assert.match(work('zhepai-15').detailUrl,/#agi$/)
  assert.match(work('design-future').dateLabel,/发布字段/)
  assert.match(work('design-future').notes.join(' '),/页首标到 2024 年 11 月/)
})
corpus('篡改正文、日期、锚点、目录或署名后只让受影响条目退回原卡',()=>{
  const [a,b]=approved
  const original=resolveWork(a)
  const broken=patch=>workIndex({...index,works:[{...original,...patch},resolveWork(b)]})
  for (const patch of [
    {checkedAt:'2001-01-01'},{notes:['新增说明']},{detailUrl:'https://qiuyiwu.com/admin/'},
    {detailUrl:resolveWork(b).detailUrl},{detailUrl:'https://bad.invalid/'},{verified:false},
    {date:''},{preview:'修改的一句话'},{previewLabel:'新标签'},{pageTitle:b.title},
    {private:'未登记字段'},{notes:null},{id:'__proto__'}
  ]) {
    assert.equal(broken(patch)(a),null)
    assert.deepEqual(broken(patch)(b),resolveWork(b))
  }
  for(const patch of [{date:''},{summary:'新摘要'},{url:b.url},{title:b.title},{kind:'文章'}])
    assert.equal(resolveWork({...a,...patch}),null)
  for(const data of [null,{}, {version:2,works:[original]}, {...index,checkedAt:''},
    {...index,works:[original,original]}, {...index,works:[...index.works,original]}])
    assert.equal(workIndex(data)(a),null)
  assert.throws(()=>compileWorkLinks(site,cards.filter(c=>c.id!==a.id)),/复核/)
  assert.throws(()=>compileWorkLinks(site,cards.map(c=>c.id===a.id?{...a,summary:'新版'}:c)),/复核/)
})
test('缺失、损坏、超限和软链接数据都安全退回',()=>temp(dir=>{
  const file=join(dir,'works.json'),link=join(dir,'link.json')
  const first={id:selections[0].id}
  assert.equal(readWorkLinks(file)(first),null)
  for(const bytes of ['x','null','[]',Buffer.alloc(262145)]){
    writeFileSync(file,bytes)
    assert.equal(readWorkLinks(file)(first),null)
  }
  symlinkSync(file,link)
  assert.equal(readWorkLinks(link)(first),null)
  assert.equal(readWorkLinks(dir)(first),null)
}))
corpus('仅向临时目录写入独立预览，旧版主索引也能识别，不自动覆盖主书架',()=>temp(dir=>{
  const file=join(dir,'library-links.json')
  assert.equal(buildWorkLinks(site,file).works,57)
  const fromFile=readWorkLinks(file)
  assert.equal(approved.filter(fromFile).length,57)
  const old=approved.map(c=>({...c,title:resolveWork(c).catalogTitle}))
  assert.equal(old.filter(fromFile).length,57)
  assert.deepEqual(JSON.parse(readFileSync(file)),index)
  const duplicate=join(dir,'copy')
  symlinkSync(file,duplicate)
  assert.equal(readWorkLinks(duplicate)(approved[0]),null)
}))
const base='https://qiuyiwu.com'
function page(path,body,ld={}) {
  return ' <html><head><title>测试 · atom-1234</title><link rel="canonical" href="'+base+path+'">'+
    '<script type="application/ld+json">'+JSON.stringify(ld)+'</script></head><body>'+body+'</body></html>'
}
test('按小节匹配可见段落，不将注释、脚本、模板或其他小节冒充引证',()=>{
  const path='/speakings/test/',date='2026-02-03'
  const body='<h1>思考<span>练习</span></h1><time>2026-02-03</time><article><h2 id="c1">提问</h2>'+
    '<p>看见<strong>原话</strong>，保留&quot;标点&quot;。</p>'+
    '<script><p>干扰</p></script><!--<p>干扰</p>--><template><p>干扰</p></template>'+
    '<h2 id="c2">另一个问题</h2><p>无关段落</p></article>'
  const good=page(path,body,{'@type':'Article',datePublished:date})
  const check=html=>talkSection(html,path,'思考练习',date,'c1')
  assert.equal(check(good),'看见原话，保留"标点"。')
  for(const bad of [good.replace('c1','c0'),good.replace('c2','c1'),good.replace(date,'2025-01-01'),good.replace('<time>2026-02-03','<time>2026-03-11'),
    good.replace(base,'https://other.invalid'),good.replace('思考','判断'),good.replace('<head>','<head><meta content="noindex">')])
    assert.throws(()=>check(bad),/复核/)
  assert.doesNotMatch(slideText(good,path,'测试','atom-1234'),/干扰/)
  assert.throws(()=>slideText(good,path,'测试','atom-9999'),/复核/)
})
test('目录卡片、详情、同源规范地址及标语逐项核对，拒绝仅在脚本或无脚本菜单中出现的条目',()=>{
  const p={id:'demo',name:'测试',url:'https://example.invalid/',tagline:'测试说明',pain:'找线索',who:'读者',how:'按"主题"查'}
  const path='/products/demo.html'
  const card='<a class="pc" href="'+path+'"><h2>测试</h2><p class="q">测试说明</p><dd>找线索</dd><dd>读者</dd><dd>按&quot;主题&quot;查</dd></a>'
  const check=html=>productCard(page('/products.html',html),path,p)
  check(card)
  for(const html of ['<script>'+card+'</script>','<noscript>'+card+'</noscript>',card+card,
    card.replace(path,'https://other.invalid/'),card.replace('测试说明','变更'),card.replace('读者','作者')])
    assert.throws(()=>check(html),/复核/)
  const html=page(path,'<h1>测试</h1><a href="'+p.url+'">访问</a><h3>一句话</h3><p>测试说明</p>'+
    '<h3>解决</h3><p>找线索</p><h3>给谁用</h3><p>读者</p><h3>怎么用</h3><p>按&quot;主题&quot;查</p>',
    {'@type':'SoftwareApplication',name:p.name,url:base+path,sameAs:p.url})
  productDetail(html,path,p)
  assert.throws(()=>productDetail(html.replace('读者','作者'),path,p),/复核/)
  assert.throws(()=>productDetail(html.replace(p.url,'https://changed.invalid/'),path,p),/复核/)
  assert.throws(()=>localCatalogue('<script>fetch("/other")</script>'),/复核/)
})

corpus('离线重放只读 58 个明示地址。目录卡片改指向时，在读取详情前停止',()=>{
  const sources=publicSources(site)
  const views=new Map()
  let catalogue=''
  const esc=s=>s.replaceAll('&','&amp;').replaceAll('"','&quot;')
  for(const record of selections.filter(s=>s.id.startsWith('product-'))) {
    const p=sources.byId.get(record.id),target=record.path
    const facts=[p.pain,p.who,p.how]
    catalogue+='<a class="pc" href="'+target+'"><h2>'+p.name+'</h2><p class="q">'+esc(p.tagline)+'</p>'+
      facts.map(text=>'<dd>'+esc(text)+'</dd>').join('')+'</a>'
    const labels=['一句话','解决','给谁用','怎么用']
    const detail='<h1>'+p.name+'</h1><a href="'+p.url+'">访问</a>'+
      [p.tagline,...facts].map((text,i)=>'<h3>'+labels[i]+'</h3><p>'+esc(text)+'</p>').join('')
    views.set(target,page(target,detail,{'@type':'SoftwareApplication',name:p.name,url:base+target,sameAs:p.url}))
  }
  views.set('/products.html',page('/products.html',catalogue))
  const seen=[]
  const read=path=>{
    seen.push(path)
    return views.get(path) || sources.html(path)
  }
  const result=verifyPublicPages(read,site)
  assert.equal(result.checked,57)
  assert.equal(result.pages,58)
  assert.equal(seen.length,58)
  assert.equal(new Set(seen).size,58)
  assert.ok(seen.every(path=>path.startsWith('/')&&!/[#?]|:\/\//.test(path)))
  const first=selections.find(s=>s.id.startsWith('product-'))
  views.set('/products.html',page('/products.html',catalogue.replace(first.path,'https://other.invalid/')))
  seen.length=0
  assert.throws(()=>verifyPublicPages(read,site),/复核/)
  assert.ok(!seen.includes(first.path))
  assert.ok(seen.every(path=>!path.includes('other.invalid')))
})
test('作品核对文档能逐一找到全部已审入口，无外部链接',()=>{
  const doc=readFileSync(new URL('../docs/作品核对.md',import.meta.url),'utf8')
  const urls=[...doc.matchAll(/\]\((https?:\/\/[^)]+)\)/g)].map(m=>m[1])
  assert.deepEqual([...urls].sort(),[base+'/products.html',...selections.map(s=>base+s.path)].sort())
})
