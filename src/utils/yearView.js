import { addDaysStr, todayStr } from './dateUtils.js'
import { holidaysForYear } from './holidays.js'
import { applyInstanceOverrides } from '../hooks/useItem.js'
import { getOccurrencesBetween, GENERATION_HORIZON_DAYS } from '../data/recurrence.js'

// An all-day item's length is whole days packed into durationMinutes (days * 1440).
const allDaySpan = (durationMinutes) => Math.max(1, Math.round((durationMinutes ?? 1440) / 1440))

/**
 * Everything the year view shows, by date: the built-in holidays and every
 * all-day item. Timed items are deliberately left out.
 *
 * Repeating series only have real occurrences out to a rolling horizon, so
 * for an all-day series (a rule with no time of day) the dates beyond it are
 * worked out from the rule and marked `projected` — a real occurrence always
 * wins over a projected one for the same date.
 *
 * @param {object} args
 * @param {number} args.year
 * @param {import('../data/types.js').ScheduledInstance[]} args.instances every instance
 * @param {import('../data/types.js').Item[]} args.items every item, archived ones included
 * @param {boolean} [args.hideSynced] leave out synced items (cloud sync is locked)
 * @param {string} [args.today]
 * @returns {Map<string, {key: string, kind: 'holiday'|'item', title: string, itemId?: string, instanceId?: string, categoryId?: string|null, status?: string, projected?: boolean, span?: {index: number, total: number}|null}[]>}
 */
export function buildYearEntries({ year, instances, items, hideSynced = false, today = todayStr() }) {
  const first = `${year}-01-01`
  const last = `${year}-12-31`
  const byDate = new Map()
  const push = (date, entry) => {
    if (date < first || date > last) return
    if (!byDate.has(date)) byDate.set(date, [])
    byDate.get(date).push(entry)
  }

  for (const [date, name] of holidaysForYear(year)) {
    push(date, { key: `holiday-${date}`, kind: 'holiday', title: name })
  }

  const itemsById = new Map(items.map((i) => [i.id, i]))
  const visible = (item) => item && !(hideSynced && item.syncEnabled)
  const covered = new Set() // `${itemId}|${date}` already shown from a real occurrence

  for (const inst of instances) {
    if (!inst.isAllDay) continue
    const item = visible(itemsById.get(inst.itemId)) ? itemsById.get(inst.itemId) : null
    if (!item) continue
    const shown = applyInstanceOverrides(item, inst)
    const total = allDaySpan(inst.durationMinutes)
    for (let n = 0; n < total; n++) {
      const date = addDaysStr(inst.date, n)
      covered.add(`${inst.itemId}|${date}`)
      push(date, {
        key: `${inst.id}-${n}`,
        kind: 'item',
        title: shown.title,
        itemId: inst.itemId,
        instanceId: inst.id,
        categoryId: shown.categoryId ?? null,
        completed: inst.finalized ? inst.status === 'completed' : (inst.percentComplete ?? 0) >= 100,
        projected: false,
        span: total > 1 ? { index: n + 1, total } : null,
      })
    }
  }

  const horizonEnd = addDaysStr(today, GENERATION_HORIZON_DAYS)
  const projectFrom = addDaysStr(horizonEnd, 1) > first ? addDaysStr(horizonEnd, 1) : first
  if (projectFrom <= last) {
    for (const item of items) {
      if (!item.recurrence || item.recurrence.time || item.archived || !visible(item)) continue
      const total = allDaySpan(item.durationMinutes)
      for (const start of getOccurrencesBetween(item.recurrence, projectFrom, last)) {
        for (let n = 0; n < total; n++) {
          const date = addDaysStr(start, n)
          if (covered.has(`${item.id}|${date}`)) continue
          push(date, {
            key: `${item.id}-${start}-${n}`,
            kind: 'item',
            title: item.title,
            itemId: item.id,
            categoryId: item.categoryId ?? null,
            completed: false,
            projected: true,
            span: total > 1 ? { index: n + 1, total } : null,
          })
        }
      }
    }
  }

  // Holidays first, then items alphabetically, so a day reads the same every time.
  for (const list of byDate.values()) {
    list.sort((a, b) => (a.kind === b.kind ? a.title.localeCompare(b.title) : a.kind === 'holiday' ? -1 : 1))
  }
  return byDate
}

export const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** Days in a month (month is 0-11). */
export const daysInMonth = (year, month) => new Date(year, month + 1, 0).getDate()

/** 'YYYY-MM-DD' for a month (0-11) and day of the year view. */
export const yearDateStr = (year, month, day) =>
  `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
