// Rebuilds the request from a whitelist of fields. Anything else the client sent
// (extra fields, notes, ids, longer text) is simply not copied, so it can never
// reach the model, whatever the client did.
import {
  MAX_PLAN_TASKS, MAX_CLEAN_TASKS, MAX_ASSIST_TASKS, ASSIST_DAYS, MAX_NOTES, MAX_CATEGORIES, MAX_SCHEDULED, MAX_PROFILE, MAX_RELATED, MAX_GROUPS, MAX_BUSY, MAX_TITLE, MAX_NAME, MAX_INSTRUCTION, REQUEST_TYPES,
} from './limits.js'

export class BadRequest extends Error {}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const TIME_RE = /^(?:[01]\d|2[0-3]):[0-5]\d$|^24:00$/
const text = (v, n) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n) : '')
const int = (v, lo, hi) => (Number.isInteger(v) && v >= lo && v <= hi ? v : null)
const CONDITIONS = ['clear', 'mostly-clear', 'partly-cloudy', 'cloudy', 'fog', 'drizzle', 'rain', 'thunder', 'snow', 'sleet', 'wind']

// Forecast figures only: fixed condition words, no free text and no location.
function weatherOf(list) {
  return (Array.isArray(list) ? list : []).slice(0, ASSIST_DAYS).flatMap((d) => {
    const high = int(d?.high, -100, 150)
    const low = int(d?.low, -100, 150)
    if (!DATE_RE.test(d?.date ?? '') || high == null || low == null) return []
    const hours = (Array.isArray(d.hours) ? d.hours : []).slice(0, 24).flatMap((h) => {
      const tempF = int(h?.tempF, -100, 150)
      if (!TIME_RE.test(h?.time ?? '') || tempF == null || !CONDITIONS.includes(h.condition)) return []
      return [{ time: h.time, tempF, precipChance: int(h.precipChance, 0, 100), condition: h.condition }]
    })
    return [{ date: d.date, high, low, hours }]
  })
}

const DAY_STATUSES = ['done', 'worked on', 'missed', 'not yet']
const tempId = (v, prefix) => (typeof v === 'string' && new RegExp(`^${prefix}\\d{1,3}$`).test(v) ? v : null)

function task(t, requireRank = true) {
  const id = tempId(t?.id, 't')
  const title = text(t?.title, MAX_TITLE)
  if (!id || !title) throw new BadRequest('bad task')
  const out = {
    id,
    title,
    minutes: int(t.minutes, 1, 1440),
    percent: int(t.percent, 0, 100) ?? 0,
    rank: int(t.rank, 0, 1000) ?? 0,
    daysInBacklog: int(t.daysInBacklog, 0, 100000) ?? 0,
  }
  if (!requireRank) delete out.rank
  const notes = text(t.notes, MAX_NOTES)
  if (notes) out.notes = notes
  const due = typeof t.due === 'string' && DATE_RE.test(t.due) ? t.due : ''
  if (due) out.due = due
  const category = text(t.category, MAX_NAME)
  const group = text(t.group, MAX_NAME)
  if (category) out.category = category
  if (group) out.group = group
  return out
}

export function sanitizeRequest(data) {
  if (!data || typeof data !== 'object') throw new BadRequest('no request')
  const type = data.type
  if (!REQUEST_TYPES.includes(type)) throw new BadRequest('unknown type')
  const instruction = text(data.instruction, MAX_INSTRUCTION)

  if (type === 'day_summary') {
    if (!DATE_RE.test(data.date ?? '')) throw new BadRequest('bad date')
    const entries = (Array.isArray(data.entries) ? data.entries : []).slice(0, MAX_SCHEDULED).flatMap((e) => {
      const title = text(e?.title, MAX_TITLE)
      if (!title || !DAY_STATUSES.includes(e.status)) return []
      const entry = { title, status: e.status, percent: int(e.percent, 0, 100) ?? 0 }
      if (TIME_RE.test(e.time ?? '')) entry.time = e.time
      const minutes = int(e.minutes, 1, 100000)
      if (minutes) entry.minutes = minutes
      const category = text(e.category, MAX_NAME)
      if (category) entry.category = category
      const notes = text(e.notes, MAX_NOTES)
      if (notes) entry.notes = notes
      return [entry]
    })
    if (entries.length === 0) throw new BadRequest('nothing to summarize')
    return { type, date: data.date, entries }
  }

  if (type === 'breakdown') {
    const groups = (Array.isArray(data.groups) ? data.groups : []).slice(0, MAX_GROUPS).flatMap((g) => {
      const id = tempId(g?.id, 'g')
      const name = text(g?.name, MAX_NAME)
      return id && name ? [{ id, name }] : []
    })
    const related = (Array.isArray(data.related) ? data.related : []).slice(0, MAX_RELATED).flatMap((r) => {
      const id = tempId(r?.id, 't')
      const title = text(r?.title, MAX_TITLE)
      if (!id || !title) return []
      const group = text(r.group, MAX_NAME)
      return [group ? { id, title, group } : { id, title }]
    })
    return { type, task: task(data.task, false), groups, related, instruction }
  }

  const cap = type === 'assist' ? MAX_ASSIST_TASKS : type === 'plan_day' ? MAX_PLAN_TASKS : MAX_CLEAN_TASKS
  if (!Array.isArray(data.tasks)) throw new BadRequest('no tasks')
  const tasks = data.tasks.slice(0, cap).map((t) => task(t))
  if (type === 'clean_backlog') return { type, tasks, instruction }

  if (type === 'assist') {
    const DT_RE = /^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d$/
    if (!DATE_RE.test(data.today ?? '')) throw new BadRequest('bad date')
    if (!DT_RE.test(data.windowStart ?? '') || !DT_RE.test(data.windowEnd ?? '') || data.windowStart >= data.windowEnd) throw new BadRequest('bad window')
    const busyOf = (list) =>
      (Array.isArray(list) ? list : []).slice(0, MAX_BUSY).flatMap((b) =>
        TIME_RE.test(b?.start ?? '') && TIME_RE.test(b?.end ?? '') ? [{ start: b.start, end: b.end, pinned: Boolean(b.pinned) }] : [],
      )
    const days = (Array.isArray(data.days) ? data.days : []).slice(0, ASSIST_DAYS).flatMap((d) =>
      DATE_RE.test(d?.date ?? '') ? [{ date: d.date, weekday: text(d.weekday, 12), busy: busyOf(d.busy) }] : [],
    )
    if (days.length === 0) throw new BadRequest('no days')
    const scheduled = (Array.isArray(data.scheduled) ? data.scheduled : []).slice(0, MAX_SCHEDULED).flatMap((s) => {
      const id = tempId(s?.id, 's')
      const title = text(s?.title, MAX_TITLE)
      const minutes = int(s?.minutes, 1, 1440)
      if (!id || !title || !minutes || !DATE_RE.test(s?.date ?? '') || !TIME_RE.test(s?.time ?? '')) return []
      const entry = { id, title, date: s.date, time: s.time, minutes, recurring: Boolean(s.recurring) }
      const category = text(s.category, MAX_NAME)
      const notes = text(s.notes, MAX_NOTES)
      if (category) entry.category = category
      if (notes) entry.notes = notes
      if (typeof s.due === 'string' && DATE_RE.test(s.due)) entry.due = s.due
      return [entry]
    })
    const categories = (Array.isArray(data.categories) ? data.categories : []).slice(0, MAX_CATEGORIES).map((c) => text(c, MAX_NAME)).filter(Boolean)
    const focusDate = DATE_RE.test(data.focusDate ?? '') ? data.focusDate : data.today
    const out = { type, today: data.today, focusDate, windowStart: data.windowStart, windowEnd: data.windowEnd, tasks, scheduled, days, categories, instruction }
    const profile = text(data.profile, MAX_PROFILE)
    if (profile) out.profile = profile
    const weather = weatherOf(data.weather)
    if (weather.length > 0) out.weather = weather
    const nowM = int(data.nowMinutes, 0, 1440)
    if (nowM != null) out.nowMinutes = nowM
    return out
  }

  if (!DATE_RE.test(data.date ?? '') || !DATE_RE.test(data.today ?? '')) throw new BadRequest('bad date')
  if (!TIME_RE.test(data.workStart ?? '') || !TIME_RE.test(data.workEnd ?? '')) throw new BadRequest('bad hours')
  const busy = (Array.isArray(data.busy) ? data.busy : []).slice(0, MAX_BUSY).flatMap((b) =>
    TIME_RE.test(b?.start ?? '') && TIME_RE.test(b?.end ?? '') ? [{ start: b.start, end: b.end, pinned: Boolean(b.pinned) }] : [],
  )
  const out = { type, date: data.date, today: data.today, workStart: data.workStart, workEnd: data.workEnd, tasks, busy, instruction }
  const now = int(data.nowMinutes, 0, 1440)
  if (now != null) out.nowMinutes = now
  return out
}
