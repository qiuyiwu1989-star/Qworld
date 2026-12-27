// Explicitly launched, read-only stdio endpoint. There is no network transport,
// caller-selected file, auto-build hook, or write API.
import {closeSync, constants, fstatSync, realpathSync, openSync, readFileSync} from 'node:fs'
import {once} from 'node:events'
import {fileURLToPath} from 'node:url'
import {createLibrary} from './index.js'
import {createProtocol, rpcError} from './mcp-protocol.mjs'

const dir = new URL('../../local/', import.meta.url)
const source = new URL('library.json', dir)
const frameBytes = 16 * 1024
const decoder = new TextDecoder('utf-8', {fatal:true})
const kinds = new Map([
  ['chapter','书章'],['talk','演讲'],['method','方法论'],['product','产品'],
  ['article','文章'],['system','知识体系'],['slide','幻灯']
])
const permittedFields = new Set(['id','kind','title','summary','source','url','tags','date','book','number','catalog','text'])
const safe = (s,n) => typeof s === 'string' && s.trim() && s.length <= n && s.isWellFormed()
  && !/[\x00-\x09\x0b-\x1f\x7f]|:\/\/|\/(?:Users|private|home|tmp|etc)\/|[\w.+-]+@[\w.-]+\.[a-z]{2,}|\b1[3-9]\d{9}\b|\b(?:api[_-]?key|token|password|secret)\s*[:=]|bearer\s+[\w.-]+|<script\b/i.test(s)
function publicCard(row) {
  if (!row || typeof row !== 'object' || Object.keys(row).some(key => !permittedFields.has(key))) return false
  const {id, kind, title, summary, source, url, tags, text} = row
  if (!safe(id,100) || !/^[a-z][a-z0-9-]+$/.test(id) || kinds.get(id.split('-')[0]) !== kind) return false
  if (!safe(title,140) || !safe(summary,480) || !safe(source,160) || !Array.isArray(tags) || tags.length > 32 || !tags.every(x=>safe(x,150))) return false
  if (kind === '书章' ? !safe(text,40000) || !safe(row.book,100) || !Number.isSafeInteger(row.number)
    : text !== undefined || row.book !== undefined || row.number !== undefined) return false
  if (row.date !== undefined && !(typeof row.date === 'string' && /^\d{4}-\d\d-\d\d$/.test(row.date))) return false
  if (typeof url !== 'string' || url.length > 1000 || !url.startsWith('https://qiuyiwu.com/')) return false
  const route = url.slice('https://qiuyiwu.com'.length)
  if (row.catalog === true) {
    const page = {产品:'products',方法论:'methods',知识体系:'books'}[kind]
    return !!page && route === '/' + page + '.html#:~:text=' + encodeURIComponent(title)
  }
  if (row.catalog !== undefined) return false
  return /^\/(?:ai-revolution\/(?:c\/\d+\.html)?|ai-education\/(?:ch\d+\/)?|ai-transformation\/(?:read-[a-f0-9]+\.html)?|speakings\/[a-z0-9-]+\/|(?:frameworks|long)\/[a-z0-9-]+\.html|slides-html\/atom-[0-9]+\.html)$/.test(route)
}
function loadPublicShelf() {
  if (realpathSync.native(source) !== fileURLToPath(source)) throw new Error()
  const fd = openSync(source,constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK)
  try {
    const meta = fstatSync(fd)
    if (!meta.isFile() || meta.nlink !== 1 || meta.size > 8 * 1024 * 1024) throw new Error()
    const data = JSON.parse(decoder.decode(readFileSync(fd)))
    if (!Array.isArray(data) || !data.length || data.length > 5000 || !data.every(publicCard)) throw new Error()
    return createLibrary(data)
  } finally { closeSync(fd) }
}
async function serve() {
  const reply = createProtocol(loadPublicShelf())
  const buffer = Buffer.alloc(frameBytes)
  let offset = 0, oversized = false
  async function finish() {
    let answer
    if (oversized) answer = rpcError(null, -32600)
    else if (offset) {
      let request
      try { request = JSON.parse(decoder.decode(buffer.subarray(0,offset))) }
      catch { answer = rpcError(null, -32700) }
      if (!answer) answer = reply(request)
    }
    offset = 0; oversized = false
    if (answer && !process.stdout.write(JSON.stringify(answer) + '\n')) await once(process.stdout,'drain')
  }
  // Bound even an incomplete frame. Oversized input is discarded until the next LF.
  for await (const chunk of process.stdin) {
    for (let start = 0; start < chunk.length; ) {
      const newline = chunk.indexOf(10,start)
      const end = newline < 0 ? chunk.length : newline
      if (offset + end - start > frameBytes) oversized = true
      if (!oversized) offset += chunk.copy(buffer,offset,start,end)
      if (newline >= 0) await finish()
      start = end + 1
    }
  }
  if (offset || oversized) await finish()
}
process.stdout.on('error', () => process.exit(1))
if (process.env.YIVERSE_LIBRARY_MCP_DISABLED === '1' || process.argv[2] === '--disabled') {
  process.exitCode = 0
} else if (process.argv.length !== 2) {
  process.stderr.write('只读书架不接受路径或其他参数。\n')
  process.exitCode = 2
} else {
  try { await serve() }
  catch {
    process.stderr.write('只读书架不可用，请在项目内检查公开索引和运行环境。\n')
    process.exitCode = 1
  }
}
