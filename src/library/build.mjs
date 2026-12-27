import {readFileSync, readdirSync, realpathSync, mkdirSync, writeFileSync, renameSync} from 'node:fs'
import {resolve, sep, dirname} from 'node:path'
import {fileURLToPath, pathToFileURL} from 'node:url'
import {createLibrary} from './index.js'

const here = fileURLToPath(new URL('../../', import.meta.url))
const defaultSite = resolve(here, '../qiuyiwu.com')
const origin = 'https://qiuyiwu.com'
const clean = text => typeof text === 'string' ? text
  .replaceAll('&quot;', '"').replaceAll('&#39;', "'").replaceAll('&amp;', '&')
  .replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&nbsp;', ' ')
  .replace(/\[\]/g, '').replace(/\s+/g, ' ').trim() : ''
const key = value => clean(value).normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '')
const pad = i => String(i).padStart(2, '0')
const part = list => list.flatMap(block => {
  if (block.kind === 'table') return [block.headers, ...block.rows].map(cells => cells.join('　'))
  return block.paragraphs || [block.text]
})
function requireTrue(condition, error) {
  if (!condition) throw new Error(error)
}
export function compileLibrary(site = defaultSite) {
  const root = realpathSync(site)
  const pages = new Map()
  const cards = []
  const read = filename => {
    const path = realpathSync(resolve(root, filename))
    requireTrue(path.startsWith(root + sep), '公开源必须在站点目录下')
    return readFileSync(path, 'utf8')
  }
  const data = file => JSON.parse(read(file))
  const page = path => {
    // No route outside the selected public sections, even if a source contains a bad URL.
    requireTrue(/^\/(?:(?:ai-revolution\/(?:c\/\d+\.html)?|ai-education\/(?:ch\d+\/)?|ai-transformation\/(?:read-[a-f0-9]+\.html)?|speakings\/[a-z0-9-]+\/)|(?:frameworks|long)\/[a-z0-9-]+\.html|slides-html\/atom-[0-9]+\.html|(?:methods|products|books)\.html)$/.test(path), '未登记的公开来源 ' + path)
    if (!pages.has(path)) {
      const html = read(path.slice(1) + (path.endsWith('/') ? 'index.html' : ''))
      requireTrue(/<title\b/i.test(html) && !/<meta\b[^>]*\bnoindex\b/i.test(html), '非公开页面 ' + path)
      pages.set(path, html)
    }
    return pages.get(path)
  }
  function add(id, kind, path, title, summary, source, tags = [], extra = {}) {
    const html = page(path)
    const catalog = /^\/(?:products|books|methods)\.html$/.test(path)
    title = clean(title)
    requireTrue(/^[a-z0-9-]+$/.test(id), '条目编号无法用于引用 ' + id)
    if (!catalog) {
      requireTrue(key(html).includes(key(title).slice(0, 8)) || key(html.replace(/<[^>]+>/g, ' ')).includes(key(title).slice(0, 8)), '页面未找到对应标题 ' + id + ' ' + path)
    } else if (path === '/methods.html') {
      requireTrue(html.includes(title), '公开方法目录未收录 ' + id)
    }
    const card = {id, kind, title, summary:clean(summary), source:clean(source),
      url:origin + path + (catalog ? '#:~:text=' + encodeURIComponent(title) : ''),
      tags:[...new Set(tags.map(clean).filter(Boolean))], ...extra}
    if (catalog) card.catalog = true
    requireTrue(card.title && card.summary && card.source, '资料不完整 ' + id)
    const visible = [card.title,card.summary,card.source,...card.tags,card.text].join('\n')
    requireTrue(!/https?:\/\/|\/Users\/|[\w.+-]+@[\w.-]+\.[a-z]{2,}|\b1[3-9]\d{9}\b|(?:api[_-]?key|token|password)\s*[:=]|<script\b/i.test(visible),
      '资料中存在需人工核对的信息 ' + id)
    cards.push(card)
  }
  function chapter({series, book, number, label, title, summary, path, paragraphs, tags}) {
    const lines = paragraphs.map(clean).filter(Boolean)
    const id = 'chapter-' + series + '-' + pad(number)
    const text = lines.join('\n')
    const pageText = key(page(path).replace(/<[^>]+>/g, " "))
    const samples = lines.map(key).filter(s => s.length > 16)
    // Verify the structured source still corresponds to the pre-rendered page.
    const matching = samples.filter(s => pageText.includes(s.slice(0, 16))).length
    requireTrue(text.length > 500 && matching >= samples.length * .93, '正文与发布页不一致 ' + id)
    const unit = series === 'revolution' ? '讲' : '章'
    const marker = label.startsWith('第') ? '第' + number + unit : ''
    add(id, '书章', path, title, summary, '《' + book + '》 · ' + label,
      [book, label, marker, ...tags], {book, number, text})
  }

  for (const c of data('ai-revolution/data/search-index.json').docs) {
    chapter({series:'revolution',book:'AI 认知革命',label:c.label,number:c.id,title:c.title,
      path:'/ai-revolution/c/' + c.id + '.html', summary:c.keyQuote,
      paragraphs:c.units.map(u => u.t), tags:[c.partName, c.subtitle]})
  }
  for (const c of data('ai-education/data/chapters.json').chapters) {
    chapter({series:'education',book:'AI 教育',label:c.chapter_heading_in_book.split(/[：:]/)[0],number:c.num,
      path:'/ai-education/' + c.slug + '/', title:c.title, summary:c.summary[0],
      paragraphs:[...c.sections.flatMap(s => [s.h2,...s.paragraphs]),...c.summary,...c.thinking],
      tags:[c.part_name,'培养不被 AI 替代的孩子']})
  }
  const rendered = new Map()
  for (const filename of readdirSync(resolve(root, 'ai-transformation')).sort()) {
    if (!/^read-[a-f0-9]+\.html$/.test(filename)) continue
    const path = '/ai-transformation/' + filename
    const html = page(path)
    const title = clean(html.match(/<title>([^<]+?) · AI 转型/i)?.[1])
    requireTrue(title && !rendered.has(title) && html.includes('href="' + origin + path + '"'), '无唯一的发布页 ' + path)
    rendered.set(title, path)
  }
  for (const c of data('data/book-chapters.json')) {
    const lead = part(c.lead_blocks)
    const path = rendered.get(c.title_zh)
    requireTrue(path, '《AI 转型》缺少发布页 ' + c.number)
    chapter({series:'transformation',book:'AI 转型',number:c.number,
      label:c.number ? '第 ' + c.number + ' 章' : '序言',title:c.title_zh,summary:lead[0],path,
      paragraphs:[...lead,...c.sections.flatMap(s => [s.title_zh,...part(s.blocks)])],tags:[c.title_en]})
  }

  for (const t of data('data/talks-index.json').talks) {
    // Keep punctuation and a published subtitle. A loose title prefix used to
    // select a different talk heading just because it appeared in the HTML.
    const heading = clean(page(t.url).match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1]?.replace(/<[^>]+>/g,''))
    requireTrue(heading && heading === clean(t.h1), '演讲页标题需复核 ' + t.slug)
    const title = [key(heading),key(heading + clean(t.sub))].includes(key(t.title)) ? t.title : heading
    add('talk-' + t.slug,'演讲',t.url,title,t.summary,'演讲实录 · ' + t.date,
      title === t.title ? t.tags : [t.title,...t.tags],{date:t.date})
  }
  for (const m of data('data/public/methods-full.json').methods) {
    // No draft usage or scene labels. Keep the origin even when the source is borrowed.
    const remote = m.source === 'innolab'
    requireTrue(remote ? /^https:\/\/innolab\.cc\/methods\/[a-z0-9-]+$/.test(m.url)
      : /^\/frameworks\/[a-z0-9-]+\.html$/.test(m.url), '方法链接需核对 ' + m.id)
    const place = remote ? '/methods.html' : m.url
    const source = [remote ? 'InnoLab 方法目录' : '方法卡', m.origin_zh, m.status === 'beta' ? '试用版' : ''].filter(Boolean).join(' · ')
    const summary = clean(m.tagline_zh).split(' > ')[0].replaceAll('**','')
    add('method-' + m.id.toLowerCase(),'方法论',place,m.name_zh,summary,source,[m.name_en,m.tier_label])
  }
  for (const p of data('data/public/products.json').items) {
    if (p.status !== 'live') continue
    add('product-' + p.id,'产品','/products.html',p.name,p.tagline,'产品目录 · ' + p.role,[p.name_en,p.role,p.how])
  }
  for (const a of data('data/public/articles.json').items) {
    if (!a.auto_summary) add('article-' + a.slug,'文章',a.href,a.title,a.summary,'文章 · ' + a.date,[a.cat],{date:a.date})
  }
  const localBooks = {'ai-revolution':'/ai-revolution/','ai-education':'/ai-education/','enterprise-ai-transform':'/ai-transformation/'}
  for (const b of data('data/public/books.json').items) {
    if (!b.live) continue
    add('system-' + b.id,'知识体系',localBooks[b.id] || '/books.html',b.id === 'enterprise-ai-transform' ? 'AI 转型' : b.title,b.for[0],
      '知识体系目录 · ' + b.kind,[b.core,b.title_en,...b.contains])
  }
  // Read only the standalone HTML remakes, never the admin slide database or HD images.
  for (const s of data('slides-html/manifest.json').slides) {
    const html = page(s.file)
    const summary = html.match(/<meta\s+name="description"\s+content="([^"]+)"/i)?.[1]
    add('slide-' + s.atom_id,'幻灯',s.file,s.title,summary,'单页幻灯 · ' + s.atom_id,[s.slide_type])
  }
  createLibrary(cards)
  return cards
}
export function statistics(cards) {
  return {
    total:cards.length,
    kinds:Object.fromEntries([...new Set(cards.map(c => c.kind))].map(kind => [kind,cards.filter(c => c.kind === kind).length])),
    books:Object.fromEntries([...new Set(cards.map(c => c.book).filter(Boolean))].map(book => [book,cards.filter(c => c.book === book).length])),
    chapterCharacters:cards.reduce((n,c) => n + (c.text?.replace(/\s/g,'').length || 0), 0),
    direct:cards.filter(c => !c.catalog).length, catalog:cards.filter(c => c.catalog).length
  }
}
export function buildLibrary(site = defaultSite, output = resolve(here,'local/library.json')) {
  const cards = compileLibrary(site)
  const file = resolve(output)
  mkdirSync(dirname(file), {recursive:true, mode:0o700})
  const tmp = file + '.' + process.pid + '.tmp'
  writeFileSync(tmp, JSON.stringify(cards) + '\n', {mode:0o600})
  renameSync(tmp,file)
  return statistics(cards)
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  console.log(JSON.stringify(buildLibrary(process.argv[2],process.argv[3]), null, 2))
}
