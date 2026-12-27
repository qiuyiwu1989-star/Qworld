// These parsers recognise only the public templates reviewed for this shelf.
// Never execute scripts, load media, or use a URL from a document for I/O.
export const origin = 'https://qiuyiwu.com'
export const expect = (condition, id) => {
  if (!condition) throw new Error('公开作品需复核 · ' + id)
}
const plain = value => (value ?? '').replace(/\s+/g,' ').trim()
export const decode = value => plain(value).replace(/&(amp|nbsp|quot|lt|gt|#39);/g,
  (_,key)=>({amp:'&',nbsp:' ',quot:'"',lt:'<',gt:'>','#39':"'"})[key])
const stripInactive = value => value.replace(/<!--[^]*?-->|<(style|script|svg|noscript|template)\b[^>]*>[^]*?<\/\1>/gi,'')
const visible = value => decode(stripInactive(value).replace(/<[^>]*>/g,''))
function publicPage(html, path, canonical=true) {
  expect(typeof html === 'string' && !/<meta\b[^>]*\bnoindex\b/i.test(html),path)
  const content = stripInactive(html)
  expect(!canonical || content.includes('rel="canonical" href="' + origin + path + '"'), path)
  const body = content.match(/<body\b[^>]*>([^]*?)<\/body>/i)?.[1]
  expect(body && content.includes('<title>'),path)
  return body
}
function entity(html, type, path) {
  const entries = [...html.replace(/<!--[^]*?-->/g,'').matchAll(/<script\b[^>]*type="application\/ld\+json"[^>]*>([^]*?)<\/script>/gi)]
    .map(m=>JSON.parse(m[1])).filter(item=>item?.['@type']===type)
  expect(entries.length===1,path)
  return entries[0]
}
function heading(body, title, path) {
  const headers = [...body.matchAll(/<h1\b[^>]*>([^]*?)<\/h1>/gi)]
  expect(headers.length===1 && visible(headers[0][1])===title,path)
}
export function talkSection(html, path, title, date, anchor) {
  const body = publicPage(html,path)
  heading(body,title,path)
  const shownDate=path==='/speakings/design-future/'?date.slice(0,7):date
  const masthead=visible(body.split(/<article\b/i,1)[0])
  expect(entity(html,'Article',path).datePublished===date && masthead.includes(shownDate),path)
  const article = body.match(/<article\b[^>]*>([^]*?)<\/article>/i)?.[1]
  expect(article && /^[a-z0-9-]+$/.test(anchor),path)
  const paragraphs=[]
  let included=false, count=0
  for (const match of article.matchAll(/<(h2|p)\b([^>]*)>([^]*?)<\/\1>/gi)) {
    if (match[1]==='h2') {
      included = match[2].match(/\sid="([^"]+)"/)?.[1]===anchor
      if (included) count++
    } else if (included) paragraphs.push(visible(match[3]))
  }
  expect(count===1 && paragraphs.length,path)
  return paragraphs.join('\n')
}
export function slideText(html, path, title, atom) {
  const body=publicPage(html,path,false)
  const pageTitle=stripInactive(html).match(/<title>([^]*?)<\/title>/i)?.[1]
  expect(pageTitle && visible(pageTitle)===title+' · '+atom,path)
  return visible(body)
}
export function productFacts(p) {
  return [['一句话',p.tagline],['解决',p.pain],['给谁用',p.who],['怎么用',p.how]]
}
export function productPreview(p) {
  return productFacts(p).slice(1).map(([label,text])=>label+'　'+text).join('\n')
}
// The old local products page builds a card client-side. Verify the template
// without running it. This alone cannot establish a public detail page.
export function localCatalogue(html) {
  expect(!/<meta\b[^>]*\bnoindex\b/i.test(html) && html.includes("fetch('/data/public/products.json')")
    && ['p.name','p.url','p.tagline','p.pain','p.who','p.how'].every(key=>html.includes(key)), '本机产品目录')
}
export function productCard(html, expectedPath, p) {
  const body = publicPage(html,'/products.html')
  const candidates=[...body.matchAll(/<a\b[^>]*\shref="(\/products\/[a-z0-9-]+\.html)"[^>]*>([^]*?)<\/a>/g)]
    .filter(m=>m[1]===expectedPath)
  expect(candidates.length===1,p.id)
  const card=candidates[0][2]
  expect(visible(card.match(/<h2\b[^>]*>([^]*?)<\/h2>/)?.[1]||'')===p.name,p.id)
  const values=[...card.matchAll(/<dd>([^]*?)<\/dd>/g)].map(m=>visible(m[1]))
  expect(visible(card.match(/<p class="q">([^]*?)<\/p>/)?.[1]||'')===p.tagline &&
    [p.pain,p.who,p.how].every((v,i)=>v===values[i]),p.id)
}
export function productDetail(html, path, p) {
  const body=publicPage(html,path)
  heading(body,p.name,path)
  expect(/^https:\/\/[a-z0-9.-]+\/[a-z0-9/._-]*$/i.test(p.url),p.id)
  const ld=entity(html,'SoftwareApplication',path)
  expect(ld.name===p.name && ld.url===origin+path && ld.sameAs===p.url &&
    body.includes('href="'+p.url+'"'),p.id)
  const values=[...body.matchAll(/<h3>([^<>]+)<\/h3>\s*<p>([^]*?)<\/p>/g)]
    .map(m=>[visible(m[1]),visible(m[2])])
  expect(productFacts(p).every(([name,text])=>values.some(([n,v])=>n===name && v===text)),p.id)
}
