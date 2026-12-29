// What "Summarize my day" sends, and how the reply joins the journal. Pure.
// The journal itself is never sent.
import { getDisplayStatus } from '../data/rollover.js'
import { applyInstanceOverrides } from '../hooks/useItem.js'
import { notesToText } from './buildAiContext.js'
import { MAX_SCHEDULED, MAX_TITLE } from './limits.js'

const STATUS_WORDS = {
  completed: 'done',
  worked_on: 'worked on',
  in_progress: 'worked on',
  ghost: 'missed',
  pending: 'not yet',
}

/**
 * @param {string} date
 * @param {{items: object[], instances: object[], categories: object[], hideSynced?: boolean}} data
 *   `items` includes archived ones: a deleted task still happened.
 * @returns {{type: 'day_summary', date: string, entries: object[]}|null} null when there is nothing to tell
 */
export function buildDaySummaryPayload(date, { items, instances, categories, hideSynced = false }) {
  const itemById = new Map(items.map((i) => [i.id, i]))
  const categoryName = new Map(categories.map((c) => [c.id, c.name]))
  const entries = instances
    .filter((i) => i.date === date)
    .sort((a, b) => (a.time ?? '').localeCompare(b.time ?? ''))
    .flatMap((instance) => {
      const stored = itemById.get(instance.itemId)
      if (!stored || stored.aiExcluded || (hideSynced && stored.syncEnabled)) return []
      const item = applyInstanceOverrides(stored, instance)
      const title = String(item.title ?? '').trim().slice(0, MAX_TITLE)
      if (!title) return []
      const minutes = instance.durationMinutes ?? item.durationMinutes ?? null
      const entry = {
        title,
        status: STATUS_WORDS[getDisplayStatus(instance, minutes ?? 0)],
        percent: instance.percentComplete ?? 0,
      }
      if (instance.time && !instance.isAllDay) entry.time = instance.time
      if (minutes && !instance.isAllDay) entry.minutes = minutes
      if (categoryName.get(item.categoryId)) entry.category = categoryName.get(item.categoryId)
      // A note kept out of the journal stays out of a journal summary too.
      const notes = instance.journalExcluded || stored.journalExcluded ? '' : notesToText(instance.notes || stored.notes)
      if (notes) entry.notes = notes
      return [entry]
    })
    .slice(0, MAX_SCHEDULED)
  return entries.length ? { type: 'day_summary', date, entries } : null
}

const escapeHtml = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/** The journal's HTML with the summary added underneath. Nothing already there changes. */
export function appendSummary(content, summary) {
  const paragraphs = String(summary ?? '')
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => `<div>${escapeHtml(line)}</div>`)
    .join('')
  if (!paragraphs) return content ?? ''
  const gap = content ? '<div><br></div>' : ''
  return `${content ?? ''}${gap}<h2>Day summary</h2>${paragraphs}`
}
