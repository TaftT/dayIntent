// Decides exactly what is sent to the AI for one request. Pure: no network, no
// storage, so it can be tested on its own. The rules (see
// docs/features/ai-planner/plan.md, "What is sent to Gemini"):
//  - task ids are swapped for short temporary ids that exist only for the request
//  - tasks marked private (aiExcluded), archived, or hidden by locked sync are never included
//  - the calendar is sent as time ranges only, never titles
//  - notes are included (plain text, clipped) because the person asked for the AI to use them;
//    the "Keep private from AI" switch is the opt-out and removes the whole task
//  - checklists, journal text and account details are never included
import { classify } from '../hooks/useBacklogItems.js'
import { addDaysStr, timeStrToMinutes, minutesToTimeStr } from '../utils/dateUtils.js'
import {
  MAX_PLAN_TASKS,
  MAX_CLEAN_TASKS,
  MAX_RELATED_TASKS,
  MAX_ASSIST_TASKS,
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
export function busyBlocksForDate(date, instances) {
  const prev = addDaysStr(date, -1)
  const out = []
  for (const i of instances) {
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
  const notes = notesToText(item.notes)
  if (notes) entry.notes = notes
  return entry
}

/**
 * @param {{type: string, date?: string, instruction?: string, workStart?: string,
 *   workEnd?: string, taskId?: string, nowMinutes?: number}} request
 * @param {{items: object[], instances: object[], categories: object[], groups: object[],
 *   today: string, hideSynced?: boolean}} data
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
    // A week of busy time (titles never included) so the AI can place things on any of those days.
    const days = []
    for (let d = 0; d < ASSIST_DAYS; d++) {
      const date = addDaysStr(data.today, d)
      days.push({
        date,
        weekday: new Date(`${date}T00:00:00`).toLocaleDateString('en-US', { weekday: 'long' }),
        busy: busyBlocksForDate(date, data.instances).map((b) => ({
          start: minutesToTimeStr(b.start),
          end: b.end >= 1440 ? '24:00' : minutesToTimeStr(b.end),
          pinned: b.pinned,
        })),
      })
    }
    const payload = {
      type,
      today: data.today,
      workStart: request.workStart ?? DEFAULT_WORK_START,
      workEnd: request.workEnd ?? DEFAULT_WORK_END,
      tasks,
      days,
      categories: data.categories.map((c) => clip(c.name, 60)).filter(Boolean).slice(0, 40),
      instruction,
    }
    if (request.nowMinutes != null) payload.nowMinutes = request.nowMinutes
    return { payload, idMap, groupMap }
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
