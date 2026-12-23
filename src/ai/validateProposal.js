// Checks whatever the AI sent back before anything is shown or applied. The AI
// is a suggestion engine, so everything is treated as untrusted: unknown ids are
// dropped, times are snapped to 10 minutes, blocks that overlap busy time or
// each other are dropped, and counts are capped. The output is a flat list of
// `changes`, each of which the person can keep or drop.
import { timeStrToMinutes, minutesToTimeStr } from '../utils/dateUtils.js'
import {
  MAX_SCHEDULE_CHANGES,
  MAX_ASSIST_SCHEDULE,
  MAX_CREATE,
  MAX_NOTES,
  MAX_SUGGESTIONS,
  MAX_SUBTASKS,
  MAX_TITLE,
  MAX_REASON,
  MIN_BLOCK_MINUTES,
  MAX_BLOCK_MINUTES,
  DEFAULT_BLOCK_MINUTES,
} from './limits.js'

const TIME_RE = /^([01]?\d|2[0-3]):([0-5]\d)$/

const text = (s, n) => (typeof s === 'string' ? s.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n) : '')
const reasonOf = (s) => text(s, MAX_REASON)

export function snapMinutes(n) {
  if (typeof n !== 'number' || !Number.isFinite(n)) return null
  const snapped = Math.round(n / 10) * 10
  return Math.min(MAX_BLOCK_MINUTES, Math.max(MIN_BLOCK_MINUTES, snapped))
}

/** Prefix that marks a task the AI proposes to create, in places that otherwise hold a real item id. */
export const NEW_PREFIX = 'new:'

const overlaps = (a, b) => a.start < b.end && b.start < a.end

/** archive / duplicate / setDuration suggestions: shared by the backlog clean-up and the free-form assistant. */
function pushSuggestions(raw, real, out, key, drop) {
  let count = 0
  for (const s of Array.isArray(raw.suggestions) ? raw.suggestions : []) {
    if (count >= MAX_SUGGESTIONS) {
      drop()
      continue
    }
    const ids2 = [...new Set((Array.isArray(s?.ids) ? s.ids : []).map(real).filter(Boolean))]
    if (s?.type === 'setDuration') {
      const minutes = snapMinutes(s.minutes)
      if (ids2.length !== 1 || minutes == null) {
        drop()
        continue
      }
      out.changes.push({ key: key('setDuration'), kind: 'setDuration', itemId: ids2[0], minutes, reason: reasonOf(s.reason), kept: true })
    } else if (s?.type === 'archive' || s?.type === 'duplicate') {
      // For duplicates the first id is the one to keep; the rest are archived.
      const targets = s.type === 'duplicate' ? ids2.slice(1) : ids2
      if (targets.length === 0 || (s.type === 'duplicate' && ids2.length < 2)) {
        drop()
        continue
      }
      out.changes.push({
        key: key('archive'),
        kind: 'archive',
        itemIds: targets,
        keepId: s.type === 'duplicate' ? ids2[0] : null,
        reason: reasonOf(s.reason),
        // Removing things is opt-in.
        kept: false,
      })
    } else {
      drop()
      continue
    }
    count += 1
  }
}

/**
 * @param {object} raw proposal from the server
 * @param {{type: string, idMap: Record<string,string>, groupMap?: Record<string,string>,
 *   date?: string, workStart?: string, workEnd?: string, busy?: {start:number,end:number}[],
 *   nowMinutes?: number|null, durations?: Record<string, number|null>, parentId?: string}} ctx
 */
export function validateProposal(raw, ctx) {
  const out = { type: ctx.type, summary: text(raw?.summary, 300), changes: [], dropped: 0 }
  if (!raw || typeof raw !== 'object') return { ...out, dropped: 1 }
  const real = (tempId) => (typeof tempId === 'string' ? ctx.idMap[tempId] : undefined)
  let n = 0
  const key = (kind) => `${kind}-${n++}`
  const drop = () => {
    out.dropped += 1
  }

  if (ctx.type === 'assist') {
    // The window the person picked, as a date + minutes on each end.
    const wStart = { date: String(ctx.windowStart).slice(0, 10), min: timeStrToMinutes(String(ctx.windowStart).slice(11, 16)) }
    const wEnd = { date: String(ctx.windowEnd).slice(0, 10), min: timeStrToMinutes(String(ctx.windowEnd).slice(11, 16)) }
    const limitsFor = (date) => {
      let lo = date === wStart.date ? wStart.min : 0
      const hi = date === wEnd.date ? wEnd.min : 1440
      if (date === ctx.today && ctx.nowMinutes != null) lo = Math.max(lo, Math.ceil(ctx.nowMinutes / 10) * 10)
      return { lo, hi }
    }
    const categoryByName = new Map((ctx.categories ?? []).map((c) => [c.name.trim().toLowerCase(), c.id]))

    // 1. New tasks.
    const created = new Map()
    for (const c of Array.isArray(raw.create) ? raw.create : []) {
      const ref = typeof c?.ref === 'string' && /^n\d{1,3}$/.test(c.ref) ? c.ref : null
      const title = text(c?.title, MAX_TITLE)
      if (!ref || !title || created.has(ref) || created.size >= MAX_CREATE) {
        drop()
        continue
      }
      const change = {
        key: key('create'),
        kind: 'create',
        ref,
        title,
        minutes: c.minutes == null ? null : snapMinutes(c.minutes),
        notes: text(c.notes, MAX_NOTES),
        categoryId: categoryByName.get(text(c.category, 60).toLowerCase()) ?? null,
        reason: reasonOf(c.reason),
        kept: true,
      }
      created.set(ref, change)
      out.changes.push(change)
    }
    // An id from the reply: a real task (t#) or one of the tasks created above (n#).
    const resolve = (id) => {
      if (typeof id !== 'string') return null
      if (created.has(id)) return NEW_PREFIX + id
      return ctx.idMap[id] ?? null
    }

    // 2. Order.
    const seenOrder = new Set()
    const orderIds = []
    const reasons = {}
    for (const o of Array.isArray(raw.order) ? raw.order : []) {
      const id = resolve(o?.id)
      if (!id || seenOrder.has(id)) {
        drop()
        continue
      }
      seenOrder.add(id)
      orderIds.push(id)
      reasons[id] = reasonOf(o.reason)
    }
    const current = Object.keys(ctx.idMap)
      .filter((k) => k.startsWith('t'))
      .sort((a, b) => Number(a.slice(1)) - Number(b.slice(1)))
      .map((k) => ctx.idMap[k])
      .filter((id) => seenOrder.has(id))
    const unchanged = orderIds.length === current.length && orderIds.every((id, i) => id === current[i])
    if (orderIds.length >= 2 && !unchanged) out.changes.push({ key: key('reorder'), kind: 'reorder', itemIds: orderIds, reasons, kept: true })

    // 3. Move calendar items. A move may swap two items, so the old slots of everything being moved are freed
    // first; a move that cannot be kept leaves its item where it was, which can in turn block another move, so repeat until stable.
    const taken = new Map(Object.entries(ctx.busyByDate ?? {}).map(([d, list]) => [d, list.map((b) => ({ ...b }))]))
    const toMin = (t) => timeStrToMinutes(t)
    const placed = new Map() // instanceId -> {date, start, end}
    for (const [sid, info] of Object.entries(ctx.scheduled ?? {})) placed.set(info.instanceId, { sid, itemId: info.itemId, date: info.date, start: toMin(info.time), end: toMin(info.time) + info.minutes, minutes: info.minutes, time: info.time })
    const candidates = []
    const candidateIds = new Set()
    for (const mv of Array.isArray(raw.move) ? raw.move : []) {
      const info = ctx.scheduled?.[typeof mv?.id === 'string' ? mv.id : '']
      const m = typeof mv?.time === 'string' ? TIME_RE.exec(mv.time.trim()) : null
      const date = typeof mv?.date === 'string' && mv.date ? mv.date : (ctx.focusDate ?? null)
      if (!info || !m || !date || !taken.has(date) || candidateIds.has(info.instanceId) || candidates.length >= MAX_ASSIST_SCHEDULE) {
        drop()
        continue
      }
      const start = Math.round((Number(m[1]) * 60 + Number(m[2])) / 10) * 10
      if (date === info.date && start === toMin(info.time)) {
        drop()
        continue
      }
      candidateIds.add(info.instanceId)
      candidates.push({ info, date, start, end: start + info.minutes, reason: reasonOf(mv.reason) })
    }
    const rejected = new Set()
    let accepted = []
    for (let pass = 0; pass <= candidates.length; pass += 1) {
      const occupied = new Map([...taken].map(([d, list]) => [d, list.map((b) => ({ ...b }))]))
      for (const [instanceId, c] of placed) {
        if (!candidateIds.has(instanceId) || rejected.has(instanceId)) {
          if (occupied.has(c.date)) occupied.get(c.date).push({ start: c.start, end: c.end })
        }
      }
      accepted = []
      let newlyRejected = false
      for (const c of candidates) {
        if (rejected.has(c.info.instanceId)) continue
        const { lo, hi } = limitsFor(c.date)
        const block = { start: c.start, end: c.end }
        if (c.date < ctx.today || block.start < lo || block.end > hi || occupied.get(c.date).some((t) => overlaps(t, block))) {
          rejected.add(c.info.instanceId)
          newlyRejected = true
          continue
        }
        occupied.get(c.date).push(block)
        accepted.push(c)
      }
      if (!newlyRejected) {
        for (const [d, list] of occupied) taken.set(d, list)
        break
      }
    }
    for (let i = 0; i < rejected.size; i += 1) drop()
    for (const c of accepted) {
      out.changes.push({
        key: key('move'),
        kind: 'move',
        instanceId: c.info.instanceId,
        itemId: c.info.itemId,
        date: c.date,
        time: minutesToTimeStr(c.start),
        durationMinutes: c.info.minutes,
        fromDate: c.info.date,
        fromTime: c.info.time,
        reason: c.reason,
        kept: true,
      })
    }

    // 4. Schedule backlog tasks, on any day in the window, never into the past or over anything already there.
    const scheduled = new Set()
    const blocks = []
    for (const sc of Array.isArray(raw.schedule) ? raw.schedule : []) {
      const itemId = resolve(sc?.id)
      const m = typeof sc?.time === 'string' ? TIME_RE.exec(sc.time.trim()) : null
      const date = typeof sc?.date === 'string' && sc.date ? sc.date : (ctx.focusDate ?? null) // a missing date means the day being viewed
      if (!itemId || scheduled.has(itemId) || !m || !date || !taken.has(date) || date < ctx.today || blocks.length >= MAX_ASSIST_SCHEDULE) {
        drop()
        continue
      }
      const start = Math.round((Number(m[1]) * 60 + Number(m[2])) / 10) * 10
      const known = itemId.startsWith(NEW_PREFIX) ? created.get(itemId.slice(NEW_PREFIX.length)).minutes : ctx.durations?.[itemId]
      const dur = snapMinutes(sc.durationMinutes ?? known ?? DEFAULT_BLOCK_MINUTES) ?? DEFAULT_BLOCK_MINUTES
      const block = { start, end: start + dur }
      const { lo, hi } = limitsFor(date)
      if (block.start < lo || block.end > hi || taken.get(date).some((t) => overlaps(t, block))) {
        drop()
        continue
      }
      scheduled.add(itemId)
      taken.get(date).push(block)
      blocks.push({
        key: key('schedule'),
        kind: 'schedule',
        itemId,
        date,
        time: minutesToTimeStr(block.start),
        durationMinutes: dur,
        reason: reasonOf(sc.reason),
        kept: true,
      })
    }
    blocks.sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time))
    out.changes.push(...blocks)

    // 5. Tidy-ups (only real tasks can be archived or resized).
    pushSuggestions(raw, (id) => ctx.idMap[id], out, key, drop)
    return out
  }

  if (ctx.type === 'plan_day') {
    const startLimit = TIME_RE.test(ctx.workStart ?? '') ? timeStrToMinutes(ctx.workStart) : 8 * 60
    const endLimit = ctx.workEnd === '24:00' ? 1440 : TIME_RE.test(ctx.workEnd ?? '') ? timeStrToMinutes(ctx.workEnd) : 20 * 60
    const earliest = ctx.nowMinutes != null ? Math.max(startLimit, Math.ceil(ctx.nowMinutes / 10) * 10) : startLimit
    const taken = [...(ctx.busy ?? [])]
    const seen = new Set()
    for (const s of Array.isArray(raw.schedule) ? raw.schedule : []) {
      if (out.changes.length >= MAX_SCHEDULE_CHANGES) {
        drop()
        continue
      }
      const itemId = real(s?.id)
      const m = typeof s?.time === 'string' ? TIME_RE.exec(s.time.trim()) : null
      if (!itemId || seen.has(itemId) || !m) {
        drop()
        continue
      }
      const start = Math.round((Number(m[1]) * 60 + Number(m[2])) / 10) * 10
      const dur = snapMinutes(s.durationMinutes ?? ctx.durations?.[itemId] ?? DEFAULT_BLOCK_MINUTES) ?? DEFAULT_BLOCK_MINUTES
      const block = { start, end: start + dur }
      if (block.start < earliest || block.end > endLimit || taken.some((t) => overlaps(t, block))) {
        drop()
        continue
      }
      seen.add(itemId)
      taken.push(block)
      out.changes.push({
        key: key('schedule'),
        kind: 'schedule',
        itemId,
        date: ctx.date,
        time: minutesToTimeStr(block.start),
        durationMinutes: dur,
        reason: reasonOf(s.reason),
        kept: true,
      })
    }
    out.changes.sort((a, b) => a.time.localeCompare(b.time))
    return out
  }

  if (ctx.type === 'clean_backlog') {
    const seen = new Set()
    const ids = []
    const reasons = {}
    for (const o of Array.isArray(raw.order) ? raw.order : []) {
      const id = real(o?.id)
      if (!id || seen.has(id)) {
        drop()
        continue
      }
      seen.add(id)
      ids.push(id)
      reasons[id] = reasonOf(o.reason)
    }
    // Skip it when it would leave the list exactly as it is.
    const current = Object.keys(ctx.idMap)
      .filter((k) => k.startsWith('t'))
      .sort((a, b) => Number(a.slice(1)) - Number(b.slice(1)))
      .map((k) => ctx.idMap[k])
      .filter((id) => seen.has(id))
    const same = ids.length === current.length && ids.every((id, i) => id === current[i])
    if (ids.length >= 2 && !same) out.changes.push({ key: key('reorder'), kind: 'reorder', itemIds: ids, reasons, kept: true })

    pushSuggestions(raw, real, out, key, drop)
    return out
  }

  if (ctx.type === 'breakdown') {
    const b = raw.breakdown
    if (!b || typeof b !== 'object') return { ...out, dropped: 1 }
    for (const t of Array.isArray(b.subtasks) ? b.subtasks : []) {
      const title = text(t?.title, MAX_TITLE)
      if (!title || out.changes.filter((c) => c.kind === 'subtask').length >= MAX_SUBTASKS) {
        drop()
        continue
      }
      out.changes.push({
        key: key('subtask'),
        kind: 'subtask',
        title,
        minutes: t.minutes == null ? null : snapMinutes(t.minutes),
        reason: reasonOf(t.reason),
        kept: true,
      })
    }
    if (out.changes.length === 0) return { ...out, dropped: out.dropped + 1 }
    const g = b.group
    if (g && typeof g === 'object') {
      const existingId = typeof g.id === 'string' ? ctx.groupMap?.[g.id] : undefined
      const name = text(g.name, 60)
      if (existingId) {
        out.changes.push({ key: key('group'), kind: 'group', existingId, name: '', reason: reasonOf(g.reason), kept: true })
      } else if (name) {
        out.changes.push({ key: key('group'), kind: 'group', existingId: null, name, reason: reasonOf(g.reason), kept: true })
      }
    }
    const hasGroup = out.changes.some((c) => c.kind === 'group')
    const seen = new Set()
    for (const r of Array.isArray(b.related) ? b.related : []) {
      const itemId = real(r?.id)
      if (!hasGroup || !itemId || itemId === ctx.parentId || seen.has(itemId) || seen.size >= 10) {
        drop()
        continue
      }
      seen.add(itemId)
      out.changes.push({ key: key('related'), kind: 'related', itemId, reason: reasonOf(r.reason), kept: true })
    }
    return out
  }

  return { ...out, dropped: 1 }
}
