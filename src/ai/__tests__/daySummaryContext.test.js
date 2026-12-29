import { describe, it, expect, beforeEach } from 'vitest'
import { buildDaySummaryPayload, appendSummary } from '../daySummaryContext.js'
import { recordPrompt, savePrompt, loadPrompts, removeSavedPrompt } from '../promptLibrary.js'
import { sanitizeRequest } from '../../../functions/src/sanitize.js'

const date = '2020-01-06'
const items = [
  { id: 'a', title: 'Run', notes: '<p>felt good</p>', archived: true },
  { id: 'b', title: 'Secret', aiExcluded: true },
]
const instances = [
  { id: '1', itemId: 'a', date, time: '07:00', durationMinutes: 30, percentComplete: 100, finalized: true, status: 'completed' },
  { id: '2', itemId: 'b', date, time: '08:00' },
]

describe('summarizing a day', () => {
  it('sends what happened, with status and notes, and leaves private tasks out', () => {
    const payload = buildDaySummaryPayload(date, { items, instances, categories: [] })
    expect(payload.entries).toEqual([{ title: 'Run', status: 'done', percent: 100, time: '07:00', minutes: 30, notes: 'felt good' }])
    expect(sanitizeRequest({ ...payload, journal: 'x' })).toEqual(payload)
  })

  it('adds the summary under the journal without changing what is there', () => {
    const existing = '<p>My own words</p>'
    const result = appendSummary(existing, 'Ran <fast>.\n\nRested.')
    expect(result.startsWith(existing)).toBe(true)
    expect(result).toContain('<h2>Day summary</h2><div>Ran &lt;fast&gt;.</div><div>Rested.</div>')
    expect(appendSummary(existing, '  ')).toBe(existing)
  })
})

describe('saved prompts and history', () => {
  beforeEach(() => localStorage.clear())

  it('keeps each account separate and lists the latest sent prompt first', () => {
    recordPrompt('me', 'one')
    recordPrompt('me', 'two')
    recordPrompt('me', 'one')
    savePrompt('me', 'keep')
    expect(loadPrompts('me')).toEqual({ saved: ['keep'], history: ['one', 'two'] })
    expect(loadPrompts('other')).toEqual({ saved: [], history: [] })
    expect(removeSavedPrompt('me', 'keep').saved).toEqual([])
  })
})
