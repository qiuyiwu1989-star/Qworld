// Pure ESM for browsers and the local Node service. No I/O, network, or model.
const plain = value => String(value ?? '').normalize('NFKC').toLowerCase()
const key = value => plain(value).replace(/[^\p{L}\p{N}]+/gu, '')
// Only related() segments a sentence. Direct search keeps phrase matching strict.
const ignored = new Set(('我们 我想 想要 你能 帮我 找找 查找 查询 找到 检索 搜索 推荐 提供 给我 相关 关于 介绍 一下 什么 有关 哪些 有没有 需要 分享 整理 如何 怎么 怎样 几个 一些 一份 材料 资料 内容 一篇 文章 书章 章节 演讲 方法论 课件 框架 还是 是否 以及 可以 能否 这个 这些 那些 一个 看看 参考 例子 问题 完全 起来 重点 例子 找不到 不存在 建议 几条 还有').split(' '))
const segmenter = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter('zh-CN', {granularity:'word'}) : null
const wordParts = text => segmenter ? Array.from(segmenter.segment(text), s => s.isWordLike && s.segment).filter(Boolean)
  : text.match(/[a-z0-9]+|[\u3400-\u9fff]{1,2}/gi) || []
function queryParts(value) {
  const raw = plain(value).trim().slice(0, 180)
  return {raw, phrase:key(raw)}
}
function relatedTerms(query) {
  const words = wordParts(query.raw)
  const meaningful = words.map(key).filter(word => word.length >= 2 && !ignored.has(word)
    && !/^[一二两三四五六七八九十\d]+[个篇本条份]$/.test(word))
  // Keep adjacent single characters when they belong to a chapter marker.
  const marker = query.phrase.match(/第[一二两三四五六七八九十\d]+[章讲]/)?.[0]
  if (marker) meaningful.push(marker)
  const unique = Array.from(new Set(meaningful)).slice(0, 16)
  // "AI" in an otherwise unrelated sentence has very little discriminative value.
  return unique.filter(term => term !== 'ai' || unique.length === 1)
}
function limitOf(n) {
  return Number.isFinite(Number(n)) ? Math.max(0, Math.floor(Number(n))) : 12
}
const groupBy = (array, prop) => {
  const groups = new Map()
  for (const item of array) {
    if (!groups.has(item[prop])) groups.set(item[prop], [])
    groups.get(item[prop]).push(item)
  }
  return groups
}
// Empty searches show several shelves, rather than only the first book.
function alternate(groups) {
  const result = []
  for (let i = 0, more = true; more; i++) {
    more = false
    for (const group of groups.values()) if (i < group.length) {
      result.push(group[i])
      more = true
    }
  }
  return result
}
function indexItem(input) {
  const {text, ...metadata} = input
  const card = Object.freeze({...metadata, tags:Object.freeze([...(input.tags || [])])})
  const title = key(input.title)
  const description = key(input.summary)
  const topics = [input.source, input.book, input.kind, input.date, ...card.tags].map(key).join('\n')
  return {card, full: text ? Object.freeze({...card, text}) : card, title, description, topics,
    body: text ? text.split('\n').map(key).join('\n') : '', exactAliases: new Set(card.tags.map(key))}
}
function neighborhood(body, a, b) {
  // Reward two query words used nearby. Do not conflate two different paragraphs
  // with a verbatim phrase, or present this as a confidence score.
  let left = body.indexOf(a), right = body.indexOf(b), closest = Infinity
  while (left >= 0 && right >= 0) {
    closest = Math.min(closest, Math.abs(right - left))
    if (left < right) left = body.indexOf(a, left + 1)
    else right = body.indexOf(b, right + 1)
  }
  return closest <= 64 ? 20 : closest <= 200 ? 8 : 0
}
function weight(document, term) {
  const {title, description, topics, body, exactAliases} = document
  if (title === term) return 120
  if (title.includes(term)) return 62 + Math.min(12, 12 * term.length / title.length)
  if (exactAliases.has(term)) return 45
  if (topics.includes(term)) return 31
  if (description.includes(term)) return 24
  if (body.includes(term)) return 12
  return 0
}
function windowAt(text, match, size = 156) {
  let start = 0
  if (match && text.length > size) {
    // Locate the match in the original rather than in normalized text. Retain punctuation.
    const escaped = [...match].join('[^\\p{L}\\p{N}]*')
    const pos = text.search(new RegExp(escaped, 'iu'))
    if (pos > 0) start = Math.max(0, Math.min(text.length - size, pos - 32))
  }
  if (start && /[\uDC00-\uDFFF]/.test(text[start])) start--
  let end = start + size
  if (/[\uD800-\uDBFF]/.test(text[end - 1])) end--
  return text.slice(start, end)
}
function passage(item, query) {
  let bestScore = 0, line = item.summary, match = '', field = 'summary'
  const terms = relatedTerms(query)
  const consider = (text, from) => {
    const normalized = key(text)
    const hasPhrase = normalized.includes(query.phrase)
    const found = terms.filter(term => normalized.includes(term))
    const score = (hasPhrase ? 1000 : 0) + found.reduce((n, term) => n + term.length, 0)
    if (score > bestScore) {
      bestScore = score; line = text; field = from
      match = hasPhrase ? query.phrase : found.sort((a,b) => b.length - a.length)[0]
    }
  }
  if (query.phrase) {
    consider(item.summary, 'summary')
    if (item.text && bestScore < 1000) {
      for (const part of item.text.split('\n')) {
        consider(part, 'text')
        if (bestScore >= 1000) break
      }
    }
  }
  return {field, excerpt: windowAt(line, match)}
}
/**
 * Cards returned by items/search omit long book text. get(id) reads the full record.
 * related(query) is a second, explicitly labelled lookup with evidence terms.
 * cite(id, query) returns an exact substring; verify(citation) checks it locally.
 */
export function createLibrary(items = []) {
  if (!Array.isArray(items)) throw new TypeError('书目需要条目数组')
  const index = new Map()
  for (const item of items) {
    if (!item || !['id','kind','title','summary','url'].every(k => typeof item[k] === 'string' && item[k].trim()))
      throw new TypeError('书目条目缺少必要字段')
    if (index.has(item.id)) throw new Error('书目编号重复 ' + item.id)
    index.set(item.id, indexItem(item))
  }
  const docs = Array.from(index.values())
  const shelves = groupBy(docs.map(d => d.card), 'kind')
  const cards = Object.freeze(alternate(shelves))
  const books = Array.from(new Set(cards.filter(c => c.book).map(c => key(c.book))))
  const get = id => index.get(id)?.full
  function search(query = '', {limit = 12, kind} = {}) {
    const count = limitOf(limit)
    if (!count) return []
    const q = queryParts(query)
    if (!q.raw) return (kind ? shelves.get(kind) || [] : cards).slice(0, count)
    if (!q.phrase) return []
    const scores = []
    for (const doc of docs) {
      if (kind && doc.card.kind !== kind) continue
      const score = weight(doc, q.phrase)
      if (score > 0) scores.push({score, doc})
    }
    return scores.sort((a, b) => b.score - a.score).slice(0, count).map(({doc}) => doc.card)
  }
  function related(query = '', {limit = 12, kind} = {}) {
    const count = limitOf(limit)
    const q = queryParts(query)
    if (!count || !q.phrase || search(query, {kind, limit:1}).length) return []
    const terms = relatedTerms(q)
    if (!terms.length || (terms.length === 1 && terms[0] === 'ai')) return []
    // A named book and a requested chapter are hard constraints, not suggestions.
    const book = books.find(name => q.phrase.includes(name))
    const marker = q.phrase.match(/第[一二两三四五六七八九十\d]+[章讲]/)?.[0]
    const scored = []
    const occur = terms.map(() => 0)
    for (const doc of docs) {
      if (kind && doc.card.kind !== kind) continue
      if (book && key(doc.card.book) !== book) continue
      if (marker && !(doc.card.book && doc.topics.includes(marker))) continue
      const matches = []
      for (const [index, term] of terms.entries()) {
        const matched = weight(doc, term)
        if (matched && [doc.title, doc.description, doc.body, key(doc.card.source), ...doc.exactAliases].some(text => text.includes(term))) {
          occur[index]++
          matches.push({index, matched})
        }
      }
      if (matches.length) scored.push({doc, matches})
    }
    // Do not use an isolated incidental hit to answer an out-of-domain request.
    const supported = occur.filter(Boolean).length
    if (supported < terms.length) return []
    const minimum = Math.ceil(terms.length * .6)
    const results = []
    for (const {doc, matches} of scored) {
      if (matches.length < minimum && !(terms.length === 2 && matches.some(m => m.matched >= 62))) continue
      let total = 0, best, highest = -1
      for (const {index, matched} of matches) {
        const value = Math.log1p(docs.length / occur[index]) * Math.sqrt(matched)
        total += value
        if (value > highest) { best = terms[index]; highest = value }
      }
      const nearby = terms.length === 2 && matches.length === 2 ? neighborhood(doc.body, terms[0], terms[1]) : 0
      results.push({score:total * Math.sqrt(matches.length) + nearby, item:doc.card, term:best})
    }
    return results.sort((a,b) => b.score - a.score).slice(0,count).map(({item, term}) => ({item, term}))
  }
  function cite(id, query = '') {
    const item = get(id)
    if (!item) return undefined
    const {title,source,url,kind} = item
    return {id, kind, title, source, url, ...passage(item, queryParts(query))}
  }
  function verify(citation) {
    const item = get(citation?.id)
    if (!item || !['title','source','url','kind'].every(k => citation[k] === item[k])) return false
    if (citation.matched !== undefined) {
      const term = key(citation.matched)
      if (!term || !weight(index.get(item.id), term)) return false
    }
    const {field, excerpt} = citation
    return (field === 'text' || field === 'summary') && typeof excerpt === 'string' &&
      excerpt.trim().length > 0 && !!item[field]?.includes(excerpt)
  }
  return {items: cards, get, search, related, cite, verify}
}
