import { describe, it, expect } from 'vitest'
import { classify } from '../useBacklogItems.js'

const today = '2026-12-14'
const item = (over = {}) => ({
  id: 'a', title: 'Walk', recurrence: null, isUnscheduled: true, percentComplete: 0,
  updatedAt: '2026-12-05T00:00:00.000Z', ...over,
})
const done = (over = {}) => ({
  id: 'i1', itemId: 'a', date: '2026-12-05', percentComplete: 100, status: 'completed', finalized: true,
  updatedAt: '2026-12-06T00:00:00.000Z', ...over,
})

describe('backlog classification', () => {
  it('treats a stale backlog flag as done when the day was completed afterwards', () => {
    const [c] = classify([item()], [done()], today)
    expect(c.tabs.has('done')).toBe(true)
    expect(c.tabs.has('todo')).toBe(false)
    expect(c.completedDate).toBe('2026-12-05')
  })

  it('keeps it in the backlog when the item was un-completed after the day finished', () => {
    const [c] = classify([item({ updatedAt: '2026-12-07T00:00:00.000Z' })], [done()], today)
    expect(c.tabs.has('todo')).toBe(true)
    expect(c.tabs.has('done')).toBe(false)
  })

  it('keeps a ghosted item in the backlog', () => {
    const [c] = classify([item()], [done({ percentComplete: 0, status: 'ghost' })], today)
    expect(c.tabs.has('todo')).toBe(true)
  })
})
