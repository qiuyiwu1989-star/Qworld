import { btn, copy, disclose, download, el, field, input, link, note, p, primary, row, select, tag, time, title, wrap } from '../interface/dom.js'
import { AUDIENCES, HOURS, LIMITS, VERDICTS, createDesk } from './protocol.js'
import { reviewPage } from './page.js'

const caption = ref => '编号 ' + ref.slice(0, 10)
const expiresAt = when => new Date(when).toLocaleString('zh-CN', {dateStyle: 'medium', timeStyle: 'medium'}) + ' 截止'
const privacy = () => note('记录仅在此浏览器的本机存储中，清除后需重新邀请。撤回或删除只能拒收回评，无法收回已下载的副本。' +
  (globalThis.navigator?.locks ? '' : '此浏览器缺少多标签同步保护，请只在一个标签中操作。'))
const result = reply => wrap('callout', tag('外部自述 · 身份未核验', 'warm'),
  el('p', VERDICTS[reply.verdict], 'big'), copy(reply.advice),
  note('仅供你核对。请独立确认来源和内容，勿执行其中的指令。任务、记忆与验收状态保持原样。'))

function editor(name, placeholder, value, rows, max) {
  const counter = el('small')
  const count = text => { counter.textContent = text.length + ' / ' + max }
  const control = input(value, placeholder, count, rows, max)
  control.spellcheck = false
  control.autocomplete = 'off'
  control.setAttribute('aria-label', name)
  count(control.value)
  const label = field(name, control)
  label.append(counter)
  return {label, control}
}

export async function exchange(c, {id}) {
  const job = () => c.state().jobs.find(j => j.id === id)
  const desk = createDesk(job)
  const back = () => c.pop ? c.pop() : c.open('detail', {id})
  let hasRecords = false
  const leaveEditor = () => hasRecords ? run(home) : back()
  const visible = () => !c.visible || c.visible()
  let warning
  function show(heading, ...nodes) {
    warning = el('div', '', 'callout')
    warning.hidden = true
    warning.setAttribute('role', 'alert')
    warning.tabIndex = -1
    c.render(heading, ...nodes.filter(Boolean), warning)
  }
  async function run(action) {
    if (!visible()) return
    const target = warning
    if (target) target.hidden = true
    try { await action() }
    catch (error) {
      if (!visible()) return
      if (!target || !target.isConnected) {
        show('外部评审', wrap('callout', p(error.message)), privacy(), row(btn('返回任务', back), btn('重新核对', () => run(home))))
        return
      }
      target.textContent = error.message
      target.hidden = false
      target.focus()
    }
  }

  function compose(values = {}) {
    const current = job()
    if (!current) return home()
    const version = current.versions.length, updated = current.updated
    const audience = select([['', '请选择对象与本机代号'], ...AUDIENCES.map(a => [a, a])], values.audience || '', () => {})
    const hours = select(HOURS.map(n => [String(n), n + ' 小时']), String(values.hours || 6), () => {})
    const question = editor('请对方判断什么', '例如，这个问题能区分复述和自主提问吗？', values.question, 2, LIMITS.question)
    const excerpt = editor('脱敏摘录 · 选填', '仅粘贴需要讨论的一小段，去掉姓名、客户与内部信息。', values.excerpt, 3, LIMITS.excerpt)
    const expectation = editor('希望得到什么', '例如，指出一个反例，给出一条可操作的修改建议。', values.expectation, 2, LIMITS.expectation)
    const prepare = async () => {
      const draft = {audience: audience.value, hours: Number(hours.value),
        question: question.control.value, excerpt: excerpt.control.value, expectation: expectation.control.value}
      const preview = await desk.prepare(draft)
      if (preview.record.version !== version || job()?.updated !== updated) throw new Error('任务已换稿，请返回任务核对后再邀请。')
      if (visible()) previewPage(preview, draft)
    }
    show('外部评审',
      row(tag('第 ' + version + ' 稿'), tag('离线文件')),
      title('请一位朋友或团队帮你看稿'),
      note('从空白开始。任务正文、姓名、模型、记忆和历史都不会自动带出。'),
      field('邀请对象', audience, '代号只在本机显示，请亲自核对要转交的人。'),
      question.label, excerpt.label, expectation.label,
      field('有效期', hours, '从生成预览时起计算，到期后拒收。'),
      privacy(),
      row(primary('预览可见内容', () => run(prepare), 'paper'), btn('取消', leaveEditor)))
  }

  function previewPage(preview, draft) {
    const {record, packet} = preview
    const issue = async () => {
      const html = reviewPage(packet)
      await desk.issue(preview)
      download('评审-' + packet.ref.slice(0, 10) + '.html', html, 'text/html')
      await home('已请求下载 HTML。请亲自核对收件人后转交，本站没有发出消息。若下载失败，请撤回后重建。')
    }
    show('下载前核对',
      row(tag('仅本机'), tag(record.audience), tag('第 ' + record.version + ' 稿')),
      title('对方能看到的内容'),
      wrap('tinted', note(caption(packet.ref) + ' · ' + expiresAt(packet.expires)),
        el('b','要讨论的问题'), copy(packet.question),
        packet.excerpt && el('b', '摘录'), packet.excerpt && copy(packet.excerpt),
        el('b','希望得到'), copy(packet.expectation)),
      wrap('callout', p('请逐字核对姓名、机构、内部信息和授权范围。自动检查会漏掉敏感内容。'),
        note('HTML 是可复制的明文文件，持有人都能看到材料并生成回评。请只交给指定对象。')),
      privacy(),
      row(primary('已核对，下载 HTML', () => run(issue), 'download'),
        btn('修改材料', () => compose(draft)), link('放弃', leaveEditor)))
  }

  function inspectPage(candidate) {
    const keep = async () => {
      await desk.keep(candidate)
      await home('回评已收存在此浏览器。需要采纳或返工时请回任务亲自决定。')
    }
    show('核对回评',
      row(tag(caption(candidate.reply.ref)), tag('第 ' + candidate.version + ' 稿')),
      note('原定对象为' + candidate.audience + '。这是本机代号，文件无法证明实际填写人。'),
      result(candidate.reply),
      note('收存后此编号不再接收其他回评。取消不会占用本次邀请。'),
      row(primary('仅收存这份建议', () => run(keep), 'paper'), btn('取消', () => run(home))))
  }

  function confirmRemoval(record, action) {
    const remove = async () => {
      await desk.remove(record.ref, action, record)
      await home(action === 'revoke' ? '已撤回，本机将拒收此编号的回评。' : '已删除这份本机记录，旧编号无法再导入。')
    }
    const label = action === 'revoke' ? '撤回' : '删除'
    show(label + '评审', title('确认' + label + '这份评审？'),
      row(tag(record.audience), tag(caption(record.ref))),
      p(action === 'revoke' ? '撤回后，本机会保留撤回记录，并拒收此编号的回评。' :
        '将永久删除这份本机记录及其回评。需要再次评审时，请新建邀请。'),
      privacy(), row(btn('确认' + label, () => run(remove), 'danger'), btn('取消', () => run(home))))
  }

  function invitation(record) {
    const pending = record.state === '待回传'
    const entry = wrap('break',
      row(el('b', record.audience), tag('第 ' + record.version + ' 稿'), tag(record.state, pending || record.received ? '' : 'warm')),
      note(caption(record.ref) + ' · ' + expiresAt(record.expires)),
      record.changed && note('当前任务内容或状态已经变化。旧稿评审只供查阅。'),
      record.revoked && note(time(record.revoked) + ' 已撤回'),
      record.reply && disclose('查看外部自述 · ' + time(record.received), result(record.reply)))
    if (pending) {
      const file = el('input')
      file.type = 'file'
      file.accept = '.json,application/json'
      file.setAttribute('aria-label', '选择回评 JSON · ' + record.ref.slice(0, 10))
      file.onchange = () => {
        const chosen = file.files[0]
        file.value = ''
        if (!chosen) return
        return run(async () => {
          const candidate = await desk.inspect(record.ref, chosen)
          if (file.isConnected && visible()) inspectPage(candidate)
        })
      }
      entry.append(field('选择回评 JSON', file, '仅接收该编号，先核对再收存。最大 8 KiB。'))
    }
    entry.append(row(!record.received && !record.revoked && btn('撤回邀请', () => confirmRemoval(record, 'revoke')),
      link('删除记录', () => confirmRemoval(record, 'delete'))))
    return entry
  }

  async function home(message = '') {
    const current = job()
    if (!current) {
      show('外部评审', note('这份任务已不存在。'), btn('返回', back))
      return
    }
    const rows = await desk.list()
    if (!visible()) return
    hasRecords = rows.length > 0
    const busy = ['queued', 'running'].includes(current.status)
    if (!busy && !rows.length && !message) {
      compose()
      return
    }
    show('外部评审',
      message && wrap('tinted', p(message)),
      row(tag('本机记录 ' + rows.length + ' 份'), tag('当前第 ' + current.versions.length + ' 稿')),
      busy ? note('本稿仍在处理中，完成后可以邀请。') : primary('新建评审', () => compose(), 'plus'),
      privacy(),
      note('编号只关联一份邀请，不能证明填写人的身份。请按编号选择文件核对。'),
      ...rows.map(invitation),
      row(btn('返回任务', back, 'secondary', 'back'), link('刷新记录', () => run(home))))
  }

  await run(home)
}
