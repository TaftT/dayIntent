// Keeps only the expected parts of whatever the model returned, with caps, so an
// oversized or odd reply is trimmed before it reaches the app. The app validates
// it again against the real task ids.
import { MAX_REASON, MAX_SUMMARY } from './limits.js'

const str = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '')
const arr = (v, n) => (Array.isArray(v) ? v.slice(0, n) : [])
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null)

export function shapeProposal(raw, type) {
  const r = raw && typeof raw === 'object' ? raw : {}
  const b = r.breakdown && typeof r.breakdown === 'object' ? r.breakdown : null
  return {
    // A day summary is the whole reply; elsewhere it is a one-line note.
    summary: str(r.summary, type === 'day_summary' ? MAX_SUMMARY : 300),
    schedule: arr(r.schedule, 40).map((s) => ({ id: str(s?.id, 10), date: str(s?.date, 10), time: str(s?.time, 8), durationMinutes: num(s?.durationMinutes), reason: str(s?.reason, MAX_REASON) })),
    move: arr(r.move, 60).map((m) => ({ id: str(m?.id, 10), date: str(m?.date, 10), time: str(m?.time, 8), reason: str(m?.reason, MAX_REASON) })),
    create: arr(r.create, 20).map((c) => ({ ref: str(c?.ref, 10), title: str(c?.title, 160), minutes: num(c?.minutes), notes: str(c?.notes, 600), category: str(c?.category, 80), reason: str(c?.reason, MAX_REASON) })),
    order: arr(r.order, 120).map((o) => ({ id: str(o?.id, 10), reason: str(o?.reason, MAX_REASON) })),
    suggestions: arr(r.suggestions, 30).map((s) => ({ type: str(s?.type, 20), ids: arr(s?.ids, 10).map((i) => str(i, 10)), minutes: num(s?.minutes), reason: str(s?.reason, MAX_REASON) })),
    breakdown: b
      ? {
          subtasks: arr(b.subtasks, 16).map((t) => ({ title: str(t?.title, 160), minutes: num(t?.minutes), reason: str(t?.reason, MAX_REASON) })),
          group: b.group && typeof b.group === 'object' ? { id: str(b.group.id, 10), name: str(b.group.name, 80), reason: str(b.group.reason, MAX_REASON) } : null,
          related: arr(b.related, 12).map((x) => ({ id: str(x?.id, 10), reason: str(x?.reason, MAX_REASON) })),
        }
      : null,
  }
}
