// Decides exactly what is sent to the AI for one request. Pure: no network, no
// storage, so it can be tested on its own. The rules (see
// docs/features/ai-planner/plan.md, "What is sent to Gemini"):
//  - task ids are swapped for short temporary ids that exist only for the request
//  - tasks marked private (aiExcluded), archived, or hidden by locked sync are never included
//  - the calendar is sent as time ranges only, never titles
//  - notes are included (plain text, clipped) because the person asked for the AI to use them;
//    the "Keep private from AI" switch is the opt-out and removes the whole task
//  - the forecast is included when weather is on, never the location
//  - checklists, journal text and account details are never included
import { classify } from '../hooks/useBacklogItems.js'
import { addDaysStr, timeStrToMinutes, minutesToTimeStr } from '../utils/dateUtils.js'
import { weatherForAi } from './weatherForAi.js'
import {
  MAX_PLAN_TASKS,
  MAX_CLEAN_TASKS,
  MAX_RELATED_TASKS,
  MAX_ASSIST_TASKS,
  MAX_SCHEDULED,
  MAX_PROFILE,
  ASSIST_DAYS,
  MAX_NOTES,
  MAX_TITLE,
  MAX_INSTRUCTION,
  DEFAULT_WORK_START,
  DEFAULT_WORK_END,
} from './limits.js'

export const REQUEST_TYPES = ['plan_day', 'clean_backlog', 'breakdown', 'assist']

const clip = (s, n) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n)

const ENTITIES = { '&nbsp;': ' ', '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'" }

/** Notes are stored as HTML; the AI gets plain text. */
export function notesToText(html, n = MAX_NOTES) {
  return String(html ?? '')
    .replace(/<\/(p|div|li|h[1-6]|tr)>|<br\s*\/?>/gi, ' ')
    .replace(/<[^>]*>/g, '')
    .replace(/&(?:nbsp|amp|lt|gt|quot|#39);/g, (m) => ENTITIES[m])
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, n)
}

/** True when the AI is allowed to see this task at all. */
export function isAiVisible(item, { hideSynced = false } = {}) {
  if (!item || item.archived || item.aiExcluded) return false
  if (hideSynced && item.syncEnabled) return false
  return Boolean(item.title && item.title.trim())
}

function daysBetween(fromIso, today) {
  if (!fromIso) return 0
  const ms = new Date(`${today}T00:00:00`).getTime() - new Date(fromIso).getTime()
  return Math.max(0, Math.floor(ms / 86400000))
}

/** Backlog ("to do") items the AI may see, in the user's priority order. */
function visibleBacklog(data) {
  const rows = classify(data.items, data.instances, data.today)
  return rows
    .filter((r) => r.tabs.has('todo') && isAiVisible(r.item, data))
    .sort((a, b) => (a.item.order ?? 0) - (b.item.order ?? 0))
}

/**
 * Busy time on a day as {start, end} minutes (pinned = locked). Titles are
 * never included, and private tasks count the same as any other, so the AI
 * does not double-book them. All-day items and reminders take no time.
 */
export function busyBlocksForDate(date, instances, skipIds = null) {
  const prev = addDaysStr(date, -1)
  const out = []
  for (const i of instances) {
    if (skipIds?.has(i.id)) continue
    if (i.isAllDay || !i.time || !i.durationMinutes) continue
    const start = timeStrToMinutes(i.time)
    if (i.date === date) {
      out.push({ start: Math.min(start, 1440), end: Math.min(start + i.durationMinutes, 1440), pinned: Boolean(i.locked) })
    } else if (i.date === prev && start + i.durationMinutes > 1440) {
      out.push({ start: 0, end: start + i.durationMinutes - 1440, pinned: Boolean(i.locked) })
    }
  }
  return out.filter((b) => b.end > b.start).sort((a, b) => a.start - b.start)
}

function taskEntry(row, tempId, categoryName, groupName, rank, today) {
  const { item } = row
  const entry = {
    id: tempId,
    title: clip(item.title, MAX_TITLE),
    minutes: item.durationMinutes ?? null,
    percent: row.percent ?? 0,
    rank,
    daysInBacklog: daysBetween(item.createdAt, today),
  }
  if (categoryName) entry.category = categoryName
  if (groupName) entry.group = groupName
  if (item.dueDate) entry.due = item.dueDate
  const notes = notesToText(item.notes)
  if (notes) entry.notes = notes
  return entry
}

/**
 * @param {{type: string, date?: string, instruction?: string, workStart?: string,
 *   workEnd?: string, taskId?: string, nowMinutes?: number}} request
 * @param {{items: object[], instances: object[], categories: object[], groups: object[],
 *   today: string, hideSynced?: boolean, weatherFor?: ((date: string) => Map<number, object>)|null}} data
 * @returns {{payload: object, idMap: Record<string,string>, groupMap: Record<string,string>} | {error: string}}
 */
export function buildAiContext(request, data) {
  const type = request?.type
  if (!REQUEST_TYPES.includes(type)) return { error: 'Unknown request.' }
  const categoryName = new Map(data.categories.map((c) => [c.id, c.name]))
  const groupName = new Map(data.groups.map((g) => [g.id, g.name]))
  const instruction = clip(request.instruction, MAX_INSTRUCTION)
  const idMap = {}
  const groupMap = {}

  if (type === 'breakdown') {
    const item = data.items.find((i) => i.id === request.taskId)
    if (!item) return { error: 'Task not found.' }
    if (!isAiVisible(item, data)) return { error: 'This task is private or hidden, so it is not sent to the AI.' }
    idMap.t1 = item.id
    const row = classify([item], data.instances, data.today)[0]
    const task = taskEntry(row, 't1', categoryName.get(item.categoryId), groupName.get(item.groupId), 0, data.today)
    const groups = []
    data.groups.forEach((g, i) => {
      const id = `g${i + 1}`
      groupMap[id] = g.id
      groups.push({ id, name: clip(g.name, 60) })
    })
    const related = []
    let n = 2
    for (const r of visibleBacklog(data)) {
      if (r.item.id === item.id || related.length >= MAX_RELATED_TASKS) continue
      const id = `t${n++}`
      idMap[id] = r.item.id
      related.push({ id, title: clip(r.item.title, MAX_TITLE), ...(groupName.get(r.item.groupId) ? { group: groupName.get(r.item.groupId) } : {}) })
    }
    return { payload: { type, task, groups, related, instruction }, idMap, groupMap }
  }

  const backlog = visibleBacklog(data)
  const cap = type === 'assist' ? MAX_ASSIST_TASKS : type === 'plan_day' ? MAX_PLAN_TASKS : MAX_CLEAN_TASKS
  const tasks = backlog.slice(0, cap).map((row, i) => {
    const id = `t${i + 1}`
    idMap[id] = row.item.id
    return taskEntry(row, id, categoryName.get(row.item.categoryId), groupName.get(row.item.groupId), i + 1, data.today)
  })

  if (type === 'clean_backlog') {
    return { payload: { type, tasks, instruction }, idMap, groupMap }
  }

  if (type === 'assist') {
    const from = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})$/.exec(request.windowStart ?? '')
    const to = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})$/.exec(request.windowEnd ?? '')
    if (!from || !to || request.windowStart >= request.windowEnd) return { error: 'Choose a start that is before the end.' }
    const dates = []
    for (let d = from[1]; d <= to[1] && dates.length < ASSIST_DAYS; d = addDaysStr(d, 1)) dates.push(d)

    // Calendar items the AI may move: pending, unlocked, not private, still ahead of now.
    const itemById = new Map(data.items.map((i) => [i.id, i]))
    const nowMin = request.nowMinutes
    const movable = data.instances
      .filter((i) => {
        const item = itemById.get(i.itemId)
        if (!item || !isAiVisible(item, data)) return false
        if (i.locked || i.finalized || i.isAllDay || !i.time || !i.durationMinutes) return false
        if ((i.status && i.status !== 'pending') || (i.percentComplete ?? 0) >= 100) return false
        if (!dates.includes(i.date) || i.date < data.today) return false
        return !(i.date === data.today && nowMin != null && timeStrToMinutes(i.time) < nowMin)
      })
      .sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time))
      .slice(0, MAX_SCHEDULED)
    const instanceMap = {}
    const scheduled = movable.map((inst, n) => {
      const item = itemById.get(inst.itemId)
      const id = `s${n + 1}`
      instanceMap[id] = { instanceId: inst.id, itemId: inst.itemId }
      const entry = {
        id,
        title: clip(item.title, MAX_TITLE),
        date: inst.date,
        time: inst.time,
        minutes: inst.durationMinutes,
        recurring: Boolean(item.recurrence),
      }
      if (categoryName.get(item.categoryId)) entry.category = categoryName.get(item.categoryId)
      const notes = notesToText(inst.notes || item.notes)
      if (notes) entry.notes = notes
      if (item.dueDate) entry.due = item.dueDate
      return entry
    })
    const skip = new Set(movable.map((i) => i.id))
    const days = dates.map((date) => ({
      date,
      weekday: new Date(`${date}T00:00:00`).toLocaleDateString('en-US', { weekday: 'long' }),
      busy: busyBlocksForDate(date, data.instances, skip).map((b) => ({
        start: minutesToTimeStr(b.start),
        end: b.end >= 1440 ? '24:00' : minutesToTimeStr(b.end),
        pinned: b.pinned,
      })),
    }))
    const payload = {
      type,
      today: data.today,
      // The day the person is looking at: where the AI works when the request names no day.
      focusDate: /^\d{4}-\d{2}-\d{2}$/.test(request.focusDate ?? '') ? request.focusDate : data.today,
      windowStart: request.windowStart,
      windowEnd: request.windowEnd,
      tasks,
      scheduled,
      days,
      categories: data.categories.map((c) => clip(c.name, 60)).filter(Boolean).slice(0, 40),
      instruction,
    }
    const profile = clip(data.profile, MAX_PROFILE)
    if (profile) payload.profile = profile
    const weather = weatherForAi(dates, data.weatherFor)
    if (weather.length > 0) payload.weather = weather
    if (nowMin != null) payload.nowMinutes = nowMin
    return { payload, idMap, groupMap, instanceMap }
  }

  // plan_day
  const date = request.date
  const workStart = request.workStart ?? DEFAULT_WORK_START
  const workEnd = request.workEnd ?? DEFAULT_WORK_END
  const payload = {
    type,
    date,
    today: data.today,
    workStart,
    workEnd,
    tasks,
    busy: busyBlocksForDate(date, data.instances).map((b) => ({
      start: minutesToTimeStr(b.start),
      end: b.end >= 1440 ? '24:00' : minutesToTimeStr(b.end),
      pinned: b.pinned,
    })),
    instruction,
  }
  if (date === data.today && request.nowMinutes != null) payload.nowMinutes = request.nowMinutes
  return { payload, idMap, groupMap }
}
