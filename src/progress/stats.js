import {dayKey, roster, safeURL, textProviders} from '../shared/catalog.js'

// All counts are derived from the supplied snapshot. No settings, counters, system
// activity or recorded "online" time can turn into a completed task.
export const PERIODS = [1, 7, 30, 90]
export const WEEKLY = {accepted:10, teams:3, days:5, retests:1}

const array = value => Array.isArray(value) ? value : []
const has = value => typeof value === 'string' && !!value.trim()
const date = n => Number.isSafeInteger(n) && n > 0 && n <= 8_640_000_000_000_000
const skip = r => !!(r.trial || r.demo || r.test || r.simulated)
const byTime = (a,b) => b.at - a.at
const grouped = (rows, key) => {
  const groups = new Map()
  for (const row of rows) {
    const id = key(row)
    if (!groups.has(id)) groups.set(id,[])
    groups.get(id).push(row)
  }
  return groups
}
const unique = (rows, key = row => row.id) => Array.from(grouped(rows,key).values(), rows => rows[0])

// Calendar days, including today up to the instant supplied. Date arithmetic also
// handles leap years and 23/25-hour days. No division by a fixed number of seconds.
export function windowFor(days, now) {
  if (!date(now) || !Number.isInteger(days) || days < 1 || days > 90) throw new RangeError('无效的回顾时间范围')
  const first = new Date(now)
  first.setHours(0,0,0,0)
  first.setDate(first.getDate() - days + 1)
  return {length:days, start:+first, end:now, first:dayKey(first), last:dayKey(now)}
}

function facts(state, now) {
  const out = {created:[], delivered:[], returned:[], reopened:[], rejected:[], blocked:[], accepted:[],
    participation:[], actions:[], retests:[], reflections:[], memories:[], chats:[], gaps:[]}
  const live = n => date(n) && n <= now
  const jobs = array(state.jobs).filter(j => !skip(j) && ['task','round','chat'].includes(j.type) && has(j.id))
  const working = new Set(jobs.filter(j => j.type !== 'chat').map(j=>j.id))
  const trialGuests = new Set(array(state.guests).filter(g=>g.status==='trial').map(g=>g.id))
  // store.record unshifts. Preserve insertion order when several events share one millisecond.
  const events = array(state.events).filter(e => !skip(e) && live(e.at) && has(e.ref)).reverse().sort((a,b) => a.at-b.at)
  const perJob = grouped(events, e=>e.ref)
  const usage = grouped(array(state.usage).filter(u => !skip(u) && live(u.at) && Object.hasOwn(u,'usage')), u=>u.job)

  for (const j of jobs) {
    const versions = array(j.versions)
    const last = versions.at(-1)
    if (!last) continue
    const chat = j.type === 'chat'
    const isOwner = e => e.actor === 'owner'
    const log = perJob.get(j.id) || []
    const submissions = log.filter(e => e.kind === 'submitted' && isOwner(e))
    const tracked = submissions.length === versions.length
    const records = new Map(versions.map(v=>[v,[]]))
    let serial = -1
    for (const e of log) {
      if (e.kind === 'submitted' && isOwner(e)) serial++
      const v = tracked && serial >= 0 ? versions[serial] : versions.findLast(v => v.at <= e.at)
      if (v && live(v.at) && e.at >= v.at) records.get(v).push(e)
    }

    const retests = new Set()
    for (const [v, entries] of records) {
      if (!live(v.at) || skip(v)) continue
      const base = {id:j.id, type:j.type, n:v.n, title:v.brief?.title || j.title, provider:j.provider}
      const steps = array(v.steps).filter(s => live(s.at) && s.at >= v.at && !skip(s) && has(s.output) &&
        has(s.actor) && array(j.team).includes(s.actor) && !trialGuests.has(s.actor))
      const actorsAt = at => [...new Set(steps.filter(s=>s.at <= at).map(s=>s.actor))]
      const callAt = at => textProviders.includes(j.provider) &&
        (usage.get(j.id) || []).some(u => u.provider === j.provider && u.at >= v.at && u.at <= at)
      const row = (e,label) => ({...base, at:e.at, label, actors:actorsAt(e.at), call:callAt(e.at)})
      const submitted = entries.find(e=>e.kind==='submitted' && isOwner(e))
      if (!chat && v.n === 1 && submitted) out.created.push(row(submitted,'首次发起'))
      if (!chat) for (const step of steps) {
        out.participation.push({...base,at:step.at,actor:step.actor,label:step.tool || '实际步骤'})
      }
      let accepted = null
      for (const e of entries) {
        const owner = isOwner(e)
        const item = row(e,e.label)
        if (owner && ['submitted','accepted','changes','rejected','reflection','importance'].includes(e.kind)) out.actions.push(item)
        if (e.kind==='ready' && has(v.output)) {
          if (!chat) out.delivered.push({...item,label:'已交付'})
          else if (item.call && item.actors.length && v.status==='ready') out.chats.push({...item,label:'收到文字通道答复'})
        }
        if (chat) continue
        if (e.kind==='blocked') out.blocked.push({...item,label:'遇到阻塞'})
        if (!owner) continue
        if (e.kind==='accepted' && has(v.output)) accepted = {...item,label:'本人采纳'}
        if (e.kind==='rejected') out.rejected.push({...item,label:'本人驳回'})
        if (e.kind==='changes') {
          if (accepted || Object.hasOwn(v,'pastDecision')) out.reopened.push({...item,label:'撤回采纳'})
          else out.returned.push({...item,label:'退回修改'})
          accepted = null
        }
      }
      if (chat) continue
      const practice = []
      for (const r of array(j.retests)) {
        if ((r.n ?? last.n) !== v.n || skip(r) || !live(r.at) || r.at < v.at || !has(r.outcome)) continue
        const key = r.id || [r.n,r.at,r.question,r.outcome].join('|')
        if (retests.has(key)) continue
        retests.add(key)
        const entry = {...base, at:r.at, label:'本人复验', result:r}
        practice.push(entry)
        out.retests.push(entry)
        out.actions.push(entry)
      }
      if (v !== last || j.status !== 'accepted') continue
      if (!accepted || v.status !== 'accepted' || array(v.flags).length) {
        if (live(v.at)) out.gaps.push({...base,at:v.at,label:'采纳证据不完整，未计入'})
        continue
      }
      // Check the event as well as the note. Older archives can retain a previous draft's reflection.
      const reflected = entries.findLast(e => e.kind==='reflection' && isOwner(e) && e.at >= accepted.at &&
        live(j.reflected) && j.reflected >= accepted.at && e.at >= j.reflected && has(j.reflection))
      if (reflected) out.reflections.push(row(reflected,'本人复盘'))
      const prior = submitted && has(v.brief?.prior) ? v.brief.prior : ''
      out.accepted.push({...accepted,important:j.important===true, prior, reflection:reflected ? j.reflection : '',
        reviewed:reflected?.at || null, practice:practice.sort(byTime)})
    }
  }
  for (const m of array(state.memories)) {
    if (skip(m) || m.withdrawn || !has(m.text) || !live(m.created) || (m.until && m.until < dayKey(now)) ||
        (m.job && !working.has(m.job)) || trialGuests.has(m.owner) || array(m.team).some(id=>trialGuests.has(id))) continue
    const changes = (perJob.get(m.id) || []).filter(e=>e.kind==='memory' && e.actor==='owner' && e.at>=m.created)
    if (!changes.length) continue
    const item = {id:m.id,type:'memory',title:m.text,label:'本人保留的记忆',at:m.created}
    out.memories.push(item)
    for (const e of changes) out.actions.push({...item,label:e.label,at:e.at})
  }
  for (const rows of Object.values(out)) rows.sort(byTime)
  return out
}

function slice(facts, range) {
  const within = row => row.at >= range.start && row.at <= range.end
  const filtered = Object.fromEntries(Object.entries(facts).map(([k,rows]) => [k,rows.filter(within)]))
  const single = key => unique(filtered[key])
  const accepted = single('accepted')
  const important = accepted.filter(r=>r.important)
  const days = Array.from(grouped(filtered.actions,r=>dayKey(r.at)), ([day,items])=>({day,items}))
  const teams = accepted.filter(r=>r.actors.length>=2)
  const channels = Array.from(grouped(filtered.chats,r=>r.provider), ([provider,items])=>({provider,items}))
  const teamChannels = Array.from(grouped(teams.filter(r=>r.call), r=>r.provider), ([provider,items])=>({provider,items}))
  return {range, created:single('created'), delivered:single('delivered'), returned:single('returned'),
    blocked:single('blocked'), reopened:single('reopened'), rejected:single('rejected'), accepted, teams, important,
    reflected:important.filter(r=>r.reviewed), unreviewed:important.filter(r=>!r.reviewed),
    memories:single('memories'), reflections:single('reflections'), retests:filtered.retests,
    pending:accepted.filter(r=>r.prior && !r.practice.length), days, channels, teamChannels,
    gaps:single('gaps'), roleEvents:filtered}
}

function roleEvidence(facts, id) {
  const role = r => r.actors.includes(id)
  return {
    participated:unique(facts.participation.filter(e=>e.actor===id)),
    delivered:unique(facts.delivered.filter(role)),
    accepted:unique(facts.accepted.filter(role)),
    returned:unique(facts.returned.filter(role))
  }
}

export function catalogKinds(shelves) {
  if (!Array.isArray(shelves)) return null
  const available = unique(shelves.filter(item => item && has(item.id) && has(item.kind) && has(item.title) &&
    has(item.source) && safeURL(item.url)))
  return Array.from(grouped(available,item=>item.kind), ([kind,items]) => ({
    kind, count:items.length, example:{id:items[0].id,title:items[0].title,catalog:!!items[0].catalog}
  }))
}

export function measure(state, {days = 7, now = Date.now(), shelves = null} = {}) {
  if (!PERIODS.includes(days)) throw new RangeError('请选择今天、7 天、30 天或 90 天')
  const all = facts(state,now)
  const current = slice(all,windowFor(days,now))
  const previous = slice(all,windowFor(days,current.range.start-1))
  const weeks = []
  let end = now
  // Only full seven-day windows receive weekly goals. A 30/90-day total must
  // never be compared with a single week's target.
  for (let i=0;i<Math.max(1,Math.floor(days/7));i++) {
    const week = days===7 ? current : slice(all,windowFor(7,end))
    weeks.push(week)
    end = week.range.start-1
  }
  const known = [...roster, ...array(state.guests).filter(g=>g.status!=='trial')]
  const roles = known.map(({id,name,role})=>({id,name,role,
    current:roleEvidence(current.roleEvents,id), previous:roleEvidence(previous.roleEvents,id)}))
  return {current, previous, weeks, week:weeks[0], roles, residents:roster, categories:catalogKinds(shelves)}
}
