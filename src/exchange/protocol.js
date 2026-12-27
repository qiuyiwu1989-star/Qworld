// Nothing in this module dials a server. The invitation reference is a bearer value,
// never proof of identity. The only copy of the job binding stays in this browser.
export const STORAGE_KEY = 'yiverse.review.v1'
export const FORMAT = 'island-review/1'
export const AUDIENCES = ['个人 · 海鸥', '个人 · 雨燕', '个人 · 白鹭', '团队 · 青松', '团队 · 珊瑚', '团队 · 灯塔']
export const HOURS = [1, 6, 24, 72]
export const LIMITS = {question: 260, excerpt: 1200, expectation: 260, advice: 1000}
export const VERDICTS = {useful: '方向可取', revise: '建议修改', unclear: '资料不足'}
const HOUR = 3_600_000
const MAX_BYTES = 8192
const REF = /^[0-9a-f]{48}$/
const integer = n => Number.isSafeInteger(n) && n > 0 && n <= 8_640_000_000_000_000
const exact = (o, keys) => !!o && typeof o === 'object' && !Array.isArray(o) &&
  Object.keys(o).length === keys.length && keys.every(k => Object.hasOwn(o, k))
const requireThat = (ok, message) => { if (!ok) throw new Error(message) }
const hex = bytes => Array.from(bytes, n => n.toString(16).padStart(2, '0')).join('')

// Also runs inside the standalone review file. Keep this function self-contained.
// These checks catch common mistakes. They cannot reliably detect every name or trade secret.
export function screen(text, max, optional = false) {
  if (typeof text !== 'string' || text.length > max) throw new Error('请填写不超过 ' + max + ' 字的纯文本。')
  const value = text.replace(/\r\n?/g, '\n')
  if (/[\p{Cc}\p{Cf}\p{Cs}\u2028\u2029]/u.test(value.replace(/\n/g, ''))) throw new Error('请去掉隐藏字符或控制符。')
  const clean = value.trim()
  if (!optional && !clean) throw new Error('请补全必填内容。')
  const normal = clean.normalize('NFKC')
  const flat = normal.replace(/\s/gu, '')
  if (!flat.includes('@') && /<[a-z!/]|[a-z]+:\/\/|(?:\d{1,3}\.){3}\d{1,3}|(?:data|javascript|file|mailto|tel|blob):|www\.|(?:^|\b)[\w-]+\.(?:com|net|org|cn|io|top|xyz|ai|dev|me|cc|app|co)\b|(?:^|[^\w])(?:~?\/(?:Users|home|etc|var|private|tmp|root)\/|~\/|[a-z]:\\|\\\\)/iu.test(flat))
    throw new Error('请移除链接、代码标签和本机路径。')
  if (/@|身份证|手机号|住址|家庭地址|真实姓名|(?:姓名|客户|竞品|公司|机构|联系人|对接人|用户名|学号|工号|账号|邮箱|企业全称)[:=]|客户名|竞品名|微信号|银行账号|内部机密|禁止外传|保密资料|保密协议编号|[\d]{9,}/iu.test(flat.replace(/[()（）-]/g, '')))
    throw new Error('可能含有联系方式、身份或内部信息，请先脱敏。')
  if (/密码|口令|密钥|私钥|令牌|api[_-]?key|access[_-]?token|secret[_-]?key|(?:token|secret|password|authorization|cookie|passwd)[:=]|bearer[a-z0-9._-]{5,}|(?:sk[-_]|gh[pousr]_|github_pat_|AKIA|xox[bp]-)[\w-]{5,}/iu.test(flat) || /[A-Za-z0-9_+/=-]{32,}/u.test(normal))
    throw new Error('可能含有凭据或长编号，请先脱敏。')
  return clean
}

function publicText(job, draft) {
  const question = screen(draft.question, LIMITS.question)
  const excerpt = screen(draft.excerpt ?? '', LIMITS.excerpt, true)
  const expectation = screen(draft.expectation, LIMITS.expectation)
  const compact = s => s.normalize('NFKC').replace(/\s+/gu, '').toLowerCase()
  const material = compact([question, excerpt, expectation].join('\n'))
  const privateNames = [job.id, job.owner, ...(job.team || []), ...(job.memoryIds || []), ...(job.history || [])]
  requireThat(!privateNames.some(s => typeof s === 'string' && s.length >= 4 && material.includes(compact(s))),
    '请去掉任务编号、经办人代号和私人记录编号。')
  return {question, excerpt, expectation}
}

function checkReply(data, ref) {
  requireThat(exact(data, ['format', 'ref', 'verdict', 'advice']) && data.format === FORMAT,
    '仅接收评审页下载的四个约定字段，不接收署名、权限或附件。')
  requireThat(typeof data.ref === 'string' && REF.test(data.ref) && data.ref === ref, '编号与这份邀请不符。')
  requireThat(typeof data.verdict === 'string' && Object.hasOwn(VERDICTS, data.verdict), '评审结果超出约定范围。')
  return Object.freeze({format: FORMAT, ref, verdict: data.verdict, advice: screen(data.advice, LIMITS.advice)})
}

export async function readReply(file, ref) {
  requireThat(file && /\.json$/i.test(file.name) && Number.isSafeInteger(file.size) && file.size > 0 && file.size <= MAX_BYTES,
    '请选用评审页下载的 JSON 文件，最大 8 KiB。')
  let text, parsed
  try {
    const bytes = await file.arrayBuffer()
    if (bytes.byteLength !== file.size) throw new Error()
    text = new TextDecoder('utf-8', {fatal: true}).decode(bytes)
    parsed = JSON.parse(text)
  } catch {
    throw new Error('无法读取，请使用原始 UTF-8 JSON 文件。')
  }
  const reply = checkReply(parsed, ref)
  // JSON.parse folds duplicate keys. After removing string literals, a flat four-field
  // response must contain exactly four colons, including when a key used an escape.
  requireThat(text.replace(/"(?:\\.|[^"\\])*"/gu, '').split(':').length === 5, '文件中有重复字段，请重新导出。')
  return reply
}

export async function stamp(job) {
  requireThat(job && typeof job.id === 'string' && /^[a-zA-Z0-9_-]{1,90}$/.test(job.id) && Array.isArray(job.versions) &&
    job.versions.length > 0 && job.versions.at(-1)?.n === job.versions.length, '这份任务已不存在或版本不完整。')
  requireThat(globalThis.crypto?.subtle, '当前环境无法核对版本，请用本机入口打开。')
  const bytes = new TextEncoder().encode(JSON.stringify(job))
  return hex(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)))
}

export function status(record, digest, now = Date.now()) {
  if (record.revoked) return '已撤回'
  if (record.received) return '已收存'
  if (record.digest !== digest) return '版本已变'
  if (record.created > now) return '时钟异常'
  if (record.expires <= now) return '已过期'
  return '待回传'
}

function validRecord(r) {
  if (!exact(r, ['ref','job','version','digest','audience','created','expires','revoked','received','reply']) ||
      typeof r.ref !== 'string' || !REF.test(r.ref) || typeof r.job !== 'string' || !/^[a-zA-Z0-9_-]{1,90}$/.test(r.job) ||
      !integer(r.version) || typeof r.digest !== 'string' || !/^[a-f0-9]{64}$/.test(r.digest) ||
      !AUDIENCES.includes(r.audience) || !integer(r.created) || !integer(r.expires) ||
      !HOURS.includes((r.expires - r.created) / HOUR)) return false
  if (r.revoked !== 0 && (!integer(r.revoked) || r.received)) return false
  if (r.received && (!integer(r.received) || r.received < r.created || r.received >= r.expires)) return false
  if (r.received) return r.revoked === 0 && !!checkReply(r.reply, r.ref)
  return r.received === 0 && r.reply === null
}

export function createDesk(getJob, {
  clock = () => Date.now(), storage = () => globalThis.localStorage, locks = globalThis.navigator?.locks
} = {}) {
  const drafts = new WeakSet()
  const returns = new WeakSet()
  const read = () => {
    let text
    try { text = storage().getItem(STORAGE_KEY) }
    catch { throw new Error('无法使用本机存储，已停止评审。请允许本站使用本地存储。') }
    if (text === null) return []
    try {
      const rows = JSON.parse(text)
      if (Array.isArray(rows) && rows.every(validRecord) && new Set(rows.map(r => r.ref)).size === rows.length) return rows
    } catch {}
    throw new Error('本机评审记录损坏。为保护原记录，已停止读写。')
  }
  function save(rows) {
    try {
      if (rows.length) storage().setItem(STORAGE_KEY, JSON.stringify(rows))
      else storage().removeItem(STORAGE_KEY)
    } catch { throw new Error('无法保存本机评审记录，请检查浏览器权限或存储空间。') }
  }
  // Use Web Locks to serialize tabs. On older browsers the read/change/write portion
  // remains synchronous, but users must keep just one tab open.
  const exclusive = async fn => locks ? locks.request(STORAGE_KEY, async () => fn()) : fn()
  const current = async fn => {
    const job = getJob()
    const snapshot = JSON.stringify(job)
    const digest = await stamp(job)
    requireThat(snapshot === JSON.stringify(getJob()), '核对期间任务已变化，请刷新再试。')
    return fn(job, digest, clock())
  }
  function lookup(rows, ref) {
    const found = rows.find(r => r.ref === ref && r.job === getJob()?.id)
    requireThat(found, '本机找不到这份邀请。请回到原设备和原任务，或重新邀请。')
    return found
  }
  function pending(record, digest, now) {
    const state = status(record, digest, now)
    requireThat(state === '待回传', state + '，本次操作已停止。')
  }
  return {
    list() {
      return current((job, digest, now) => read().filter(r => r.job === job.id).map(r => ({
        ...r, state: status(r, digest, now), changed: r.digest !== digest
      })))
    },
    prepare(draft) {
      return current((job, digest, now) => {
        requireThat(!['queued', 'running'].includes(job.status), '请等本稿处理结束再邀请。')
        requireThat(AUDIENCES.includes(draft.audience), '请选择本次评审对象。')
        requireThat(HOURS.includes(draft.hours), '请选择 1 至 72 小时内的可用期限。')
        const ref = hex(crypto.getRandomValues(new Uint8Array(24)))
        const expires = now + draft.hours * HOUR
        const packet = Object.freeze({ref, expires, ...publicText(job, draft)})
        const record = Object.freeze({ref, job: job.id, version: job.versions.length, digest,
          audience: draft.audience, created: now, expires, revoked: 0, received: 0, reply: null})
        const preview = Object.freeze({packet, record})
        drafts.add(preview)
        return preview
      })
    },
    issue(preview) {
      return exclusive(() => current((job, digest, now) => {
        requireThat(drafts.has(preview), '请重新预览后下载。')
        const r = preview.record
        pending(r, digest, now)
        const rows = read()
        requireThat(r.job === job.id && validRecord(r) && !rows.some(v => v.ref === r.ref), '请重新创建邀请。')
        save([r, ...rows])
        drafts.delete(preview)
      }))
    },
    async inspect(ref, file) {
      const reply = await readReply(file, ref)
      return current((job, digest, now) => {
        const record = lookup(read(), ref)
        pending(record, digest, now)
        const candidate = Object.freeze({reply, audience: record.audience, version: record.version})
        returns.add(candidate)
        return candidate
      })
    },
    keep(candidate) {
      return exclusive(() => current((job, digest, now) => {
        requireThat(returns.has(candidate), '请重新核对回评文件。')
        const rows = read(), r = lookup(rows, candidate.reply.ref)
        pending(r, digest, now)
        r.reply = checkReply(candidate.reply, r.ref)
        r.received = now
        save(rows)
        returns.delete(candidate)
      }))
    },
    remove(ref, action, expected) {
      return exclusive(() => {
        const rows = read()
        const r = lookup(rows, ref)
        requireThat(!expected || (expected.received === r.received && expected.revoked === r.revoked), '本机状态已改变，请刷新。')
        if (action === 'delete') {
          save(rows.filter(item => item !== r))
        } else {
          requireThat(action === 'revoke' && !r.received && !r.revoked, '本机状态已改变，请刷新。')
          r.revoked = clock()
          save(rows)
        }
      })
    }
  }
}
