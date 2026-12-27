import {btn, copy, disclose, el, line, link, note, p, primary, row, short, tab, tag, time, title, wrap} from '../interface/dom.js'
import {providerName} from '../shared/catalog.js'
import {measure, PERIODS, WEEKLY} from './stats.js'

const rangeLabel = w => w.first===w.last ? w.first : w.first + ' 至 ' + w.last
const number = (rows,unit='项') => rows.length ? rows.length+' '+unit : '0 '+unit+' · 未记录'
const labels = {accepted:'本人采纳',teams:'协作采纳',days:'主动使用',retests:'完成复验'}
const modes = [['events','回顾'],['targets','里程碑'],['roles','岗位'],['practice','我的判断']]

// Build long lists only when the island owner requests the evidence.
function expand(label, make) {
  const box = disclose(label)
  box.ontoggle = () => {
    if (!box.open || box.childElementCount>1) return
    box.append(...make().filter(Boolean))
  }
  return box
}

function pages(rows, render) {
  const list = wrap('')
  let offset = 0
  function append() {
    list.append(...rows.slice(offset,offset+16).map(render))
    offset += 16
    if (rows.length>offset) {
      const more = link('继续查看',()=>{more.remove();append()})
      list.append(more)
    }
  }
  append()
  return list
}

function evidence(c,item) {
  const info = [time(item.at),item.label,item.n && '第 '+item.n+' 稿',providerName[item.provider]].filter(Boolean).join(' · ')
  return line(short(item.title,52) || '打开原记录',info,()=>{
    if (item.type==='memory') {
      const m = c.state().memories.find(x=>x.id===item.id)
      if (m) c.open('memoryForm',structuredClone(m))
      else c.open('memory')
    } else c.open('detail',{id:item.id,n:item.n})
  })
}

function detailGroup(c,label,rows,hint='',unit='项') {
  return expand(label+'　'+number(rows,unit),()=>[
    hint && note(hint), rows.length ? pages(rows,r=>evidence(c,r)) : note('此范围内没有可回查的记录。')
  ])
}

function daysList(c,days) {
  return days.length ? pages(days,d=>expand(d.day+' · '+d.items.length+' 次操作',()=>[
    pages(d.items,r=>evidence(c,r))
  ])) : note('没有记录到可回查的主动操作。')
}

function practiceResult(c,item) {
  const r = item.result
  return expand(short(r.question,52)||'复验记录',()=>[
    note(time(item.at)+' · 本人填写'),
    ...[['保留的异议',r.dissent],['先独立回答',r.before],['对照后的判断',r.after],['结论',r.outcome]]
      .flatMap(([name,value])=>[el('b',name),value ? copy(value) : note('未记录')]),
    evidence(c,item)
  ])
}

function events(c,group) {
  const {accepted,created,delivered,returned,blocked,days,pending,unreviewed} = group
  const first = unreviewed[0] || pending[0] || blocked[0]
  const retest = !unreviewed.length && pending.length>0
  const target = unreviewed[0] ? '补一份复盘' : retest ? '换个问题复验' : '回看一次阻塞'
  return [
    wrap('tinted',el('div','采纳 '+accepted.length+' 项，主动使用 '+days.length+' 天','big'),
      first ? line(target,short(first.title),()=>c.open(retest?'retest':'detail',{id:first.id,n:first.n})) :
        note(!days.length&&!delivered.length?'选定时段尚未记录主动操作或交付。':'展开下方各项，可以核对原任务与发生时间。')),
    title('这段时间发生了什么'),
    detailGroup(c,'新增委托',created,'首次发起才计入，返工不重复新增。'),
    detailGroup(c,'交付',delivered,'以交付事件和该稿实际产出核对。'),
    detailGroup(c,'采纳',accepted,'按采纳发生日计，当前仍被采纳的委托各算一次。'),
    detailGroup(c,'退回修改',returned,'按不同委托计数，撤回曾经的采纳另列。'),
    detailGroup(c,'撤回采纳',group.reopened),
    detailGroup(c,'驳回',group.rejected),
    detailGroup(c,'遇到阻塞',blocked,'按本期发生过的阻塞事件计，之后可能已经解决。'),
    detailGroup(c,'待复验',pending,'本期采纳、该稿提交时有初判、尚无本稿复验结果。'),
    detailGroup(c,'重要委托待复盘',unreviewed,'仅统计本期采纳且目前被标为重要的委托。'),
    detailGroup(c,'本人复盘',group.reflections,'只认本稿采纳之后保留的最新复盘。'),
    detailGroup(c,'新增有效记忆',group.memories,'仅统计本人主动保留且目前仍有效的记录。','条'),
    expand('主动使用　'+number(days,'天'),()=>[daysList(c,days)]),
    group.gaps.length && detailGroup(c,'待核对的记录',group.gaps,'缺少对应采纳事件、实际产出或完整状态，已从采纳统计排除。'),
    row(btn('记忆花园',()=>c.open('memory'),'secondary','tree'),link('查看时间轴',()=>c.open('timeline',{period:group.range.length})))
  ]
}

function meter(c,week,key) {
  const rows = week[key], target = WEEKLY[key]
  const bar = el('progress')
  bar.max = target
  bar.value = Math.min(rows.length,target)
  bar.setAttribute('aria-label',labels[key]+' · '+rows.length+' / '+target)
  bar.style.width = '100%'
  bar.style.accentColor = 'var(--pine)'
  const box = expand(labels[key]+'　'+rows.length+' / '+target+'　'+
    (!rows.length?'未记录':rows.length>=target?'已达到':'还差 '+(target-rows.length)),()=>[
    note(({accepted:'按当前仍采纳的不同正式委托计。',teams:'采纳稿中至少两个不同岗位实际交回了非空内容。',
      days:'按本机日期去重，计入主动提交、裁决、重要标记、复盘、有效记忆操作和复验。',retests:'每条完成记录均需有时间和本人填写的复验结论。'})[key]),
    key==='days' ? daysList(c,rows) : rows.length ? pages(rows,r=>key==='retests'?practiceResult(c,r):evidence(c,r)) : note('未记录。')
  ])
  box.firstElementChild.append(bar)
  return box
}

function goals(c,report,loading) {
  const {week,weeks,current,categories,residents} = report
  const missing = current.unreviewed.length
  const important = current.important.length
  const assets = categories===null ? (loading?'核对中':'未读取') : categories.length+' / 5 类'+(categories.length?'':' · 未记录')
  const channel = group => detailGroup(c,providerName[group.provider],group.items)
  const totals = row(tag('采纳 '+current.accepted.length+' 项'),tag('协作 '+current.teams.length+' 项'),
    tag('主动使用 '+current.days.length+' 天'),tag('复验 '+current.retests.length+' 次'))
  totals.style.display = 'grid'
  totals.style.gridTemplateColumns = '1fr 1fr'
  return [
    current.range.length!==7 && wrap('tinted',
      el('b',current.range.length===1?'今天累计':'近 '+current.range.length+' 天累计'),
      totals,
      expand('逐项查看',()=>[
        detailGroup(c,'本人采纳',current.accepted),detailGroup(c,'协作采纳',current.teams),
        expand('主动使用　'+number(current.days,'天'),()=>[daysList(c,current.days)]),
        expand('完成复验　'+number(current.retests,'次'),()=>[
          current.retests.length ? pages(current.retests,r=>practiceResult(c,r)) : note('未记录。')
        ])
      ])),
    title('最近 7 天的目标'),current.range.length!==7 && note(rangeLabel(week.range)),
    ...Object.keys(WEEKLY).map(key=>meter(c,week,key)),
    weeks.length>1 && expand('逐周查看',()=>[
      note('从今天往前每 7 天一组。剩余不足一周的天数只计入累计值。按当前存档回看，撤回采纳会改变旧周的数字。'),
      ...weeks.map(w=>expand(rangeLabel(w.range),()=>Object.keys(WEEKLY).map(k=>meter(c,w,k))))
    ]),
    wrap('break',title('协作与复盘'),current.range.length!==7 && note(rangeLabel(current.range))),
    detailGroup(c,'协作采纳',current.teams,'同一通道下的不同岗位可以协作。'),
    expand('协作使用的文字通道　'+number(current.teamChannels,'个'),()=>[
      note('按实际成功调用过的文字通道去重，本机工具不计。'),...current.teamChannels.map(channel)
    ]),
    expand('重要委托复盘　'+(important ? current.reflected.length+' / '+important+' 项' : '未标记'),()=>[
      note(!important?'本期采纳项中没有标为重要的委托。':missing?'还需补 '+missing+' 份复盘。':'本期重要采纳项均有复盘。'),
      detailGroup(c,'已复盘',current.reflected),detailGroup(c,'待复盘',current.unreviewed)
    ]),
    expand('收到真实答复的文字通道　'+number(current.channels,'个'),()=>[
      note('每个通道都需有成功调用、对话产出与交付事件。多个岗位共用同一个通道只记一次。'),
      ...current.channels.map(channel)
    ]),
    wrap('callout',el('b','独立执行端目标 3 个 · 身份未记录'),
      note('现有日志只能核对文字通道。独立设备或账号身份尚未记录，暂无法判定此项目标。')),
    wrap('break',title('当前可用的资源'),note('以下是当前名册与本机书架的快照。')),
    expand('稳定档案　'+residents.length+' / 6 份',()=>[
      ...residents.map(r=>line(r.name,r.role,()=>c.open('resident',{id:r.id})))
    ]),
    expand('可定位来源的资料　'+assets,()=>[
      note(categories===null ? '尚未取得书架清单。请稍后刷新记录。' : '只计有标题、出处和可定位站内链接的本机条目。这里不检查外部网页的在线状态。'),
      ...(categories || []).map(g=>expand(g.kind+' · '+g.count+' 条',()=>[
        line(short(g.example.title,38),g.example.catalog?'核对目录示例':'核对一条出处',()=>c.open('read',{id:g.example.id})),
        link('浏览这类资料',()=>c.open('library',{kind:g.kind}))
      ])),
      link('在书架查原文',()=>c.open('library'))
    ])
  ]
}

function roles(c,report) {
  const definitions = [['participated','参与'],['delivered','交付'],['accepted','采纳'],['returned','退回']]
  function group(label,g) {
    return wrap('break',el('b',label),...definitions.map(([key,name])=>detailGroup(c,name,g[key])))
  }
  return [
    title('岗位留下了哪些证据'),
    note('参与按非空操作步骤，交付、采纳和退回分别按对应稿件中的实际经办岗位计。每项只数不同委托。聊天次数和名册里的分工不代表能力。'),
    ...report.roles.map(r=>{
      const summary = definitions.map(([key,name])=>r.current[key].length ? name+' '+r.current[key].length : '').filter(Boolean).join(' · ')
      return expand(r.name+'　'+(summary || '本期未记录'),()=>[
        note(r.role),group('本期 · '+rangeLabel(report.current.range),r.current),
        group('上期 · '+rangeLabel(report.previous.range),r.previous)
      ])
    })
  ]
}

function practice(c,group) {
  return [
    title('换个问题，再判断一次'),
    note('把自己的初判、异议和对照后的结果留在原任务里。这里仅展示本人保存的内容。'),
    expand('本期完成复验　'+number(group.retests,'次'),()=>[
      group.retests.length ? pages(group.retests,r=>practiceResult(c,r)) : note('未记录复验结果。')
    ]),
    title('从本期采纳的委托开始'),
    !group.accepted.length && wrap('tinted',p('本期还没有可复验的采纳项。'),link('去委托簿',()=>c.open('tasks'))),
    pages(group.accepted,r=>expand(short(r.title,38)+' · '+(r.practice.length?'完成 '+r.practice.length+' 次':r.prior?'待复验':'初判未记录'),()=>[
      evidence(c,r),el('b','本稿提交时的初判'),r.prior ? copy(r.prior) : note('未记录'),
      el('b','本稿采纳后的复盘'),r.reflection ? copy(r.reflection) : note('未记录'),
      ...r.practice.map(item=>practiceResult(c,item)),
      row(primary('用新问题复验',()=>c.open('retest',{id:r.id}),'pen'))
    ]))
  ]
}

export async function progress(c,a = {}) {
  if (!modes.some(([id])=>id===a.mode)) a.mode = 'targets'
  let shelves = null
  let loaded = false
  let loading = false
  const change = patch => {Object.assign(a,patch);return draw()}
  function draw() {
    if (c.visible && !c.visible()) return
    const mode = a.mode
    const days = PERIODS.includes(a.days) ? a.days : 7
    const report = measure(c.state(),{days,shelves})
    const readShelf = mode==='targets' && !loaded && !loading && typeof c.request==='function'
    const content = mode==='targets' ? goals(c,report,loading || readShelf) : mode==='roles' ? roles(c,report) :
      mode==='practice' ? practice(c,report.current) : events(c,report.current)
    c.render('成长手帐',
      row(...modes.map(([key,label])=>tab(label,key===mode,()=>change({mode:key})))),
      row(...PERIODS.map(n=>tab(n===1?'今天':'近 '+n+' 天',days===n,()=>change({days:n})))),
      note(rangeLabel(report.current.range)+' · 截至本机当前时间'),
      ...content.filter(Boolean),
      note('只统计存档中可回查的操作。试岗、已标记演示和测试不计。仅打开网页不产生主动使用记录。'),
      row(link('刷新记录',()=>{loaded=false;draw()}),link('回到手帐',()=>c.pop())))
    if (readShelf) return loadShelves()
  }
  async function loadShelves() {
    loading = true
    try { shelves = await c.request('shelves') }
    catch { shelves = null }
    finally {
      loaded = true
      loading = false
      if (a.mode==='targets') draw()
    }
  }
  return draw()
}
