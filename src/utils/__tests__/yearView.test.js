import { describe, it, expect } from 'vitest'
import { buildYearEntries, daysInMonth, yearDateStr } from '../yearView.js'

const item = (over) => ({ id: 'i1', title: 'Task', categoryId: null, recurrence: null, durationMinutes: 1440, archived: false, syncEnabled: false, ...over })
const inst = (over) => ({ id: 'n1', itemId: 'i1', date: '2027-03-10', isAllDay: true, durationMinutes: 1440, percentComplete: 0, finalized: false, status: 'pending', ...over })
const base = { year: 2027, today: '2027-01-01' }

describe('year view entries', () => {
  it('[year-view] lists holidays and all-day items but not timed items', () => {
    const map = buildYearEntries({
      ...base,
      items: [item({}), item({ id: 'i2', title: 'Meeting' })],
      instances: [inst({}), inst({ id: 'n2', itemId: 'i2', isAllDay: false, time: '09:00', durationMinutes: 60 })],
    })
    expect(map.get('2027-03-10').map((e) => e.title)).toEqual(['Task'])
    expect(map.get('2027-07-04').map((e) => e.kind)).toEqual(['holiday'])
  })

  it('[year-view] puts holidays before items on the same day', () => {
    const map = buildYearEntries({ ...base, items: [item({ title: 'Party' })], instances: [inst({ date: '2027-07-04' })] })
    expect(map.get('2027-07-04').map((e) => e.title)).toEqual(['Independence Day', 'Party'])
  })

  it('[year-view] shows a multi-day item on every day it covers, clipped to the year', () => {
    const map = buildYearEntries({ ...base, items: [item({})], instances: [inst({ date: '2026-12-30', durationMinutes: 4 * 1440 })] })
    expect(map.get('2027-01-01').find((e) => e.kind === 'item').span).toEqual({ index: 3, total: 4 })
    expect(map.get('2027-01-02').find((e) => e.kind === 'item').span).toEqual({ index: 4, total: 4 })
    expect(map.has('2026-12-30')).toBe(false)
  })

  it('[year-view] hides synced items while sync is locked', () => {
    const args = { ...base, items: [item({ syncEnabled: true })], instances: [inst({})] }
    expect(buildYearEntries({ ...args, hideSynced: true }).get('2027-03-10')).toBeUndefined()
    expect(buildYearEntries(args).get('2027-03-10')).toHaveLength(1)
  })

  it('[year-view] projects an all-day series past the generated window, but not a timed one', () => {
    const rule = { freq: 'monthly', interval: 1, byWeekday: null, startDate: '2027-01-15', endDate: null, time: null }
    const map = buildYearEntries({
      ...base,
      items: [item({ recurrence: rule }), item({ id: 'i2', title: 'Timed', recurrence: { ...rule, time: '09:00' } })],
      instances: [inst({ id: 'real', date: '2027-01-15' })],
    })
    const titles = (d) => (map.get(d) ?? []).map((e) => e.title)
    expect(map.get('2027-01-15')[0].projected).toBe(false) // inside the window: real occurrence
    expect(titles('2027-08-15')).toEqual(['Task'])
    expect(map.get('2027-08-15')[0].projected).toBe(true)
    expect(titles('2027-09-15')).not.toContain('Timed')
  })

  it('[year-view] a real occurrence beats a projected one for the same date', () => {
    const rule = { freq: 'monthly', interval: 1, byWeekday: null, startDate: '2027-01-15', endDate: null, time: null }
    const map = buildYearEntries({ ...base, items: [item({ recurrence: rule })], instances: [inst({ id: 'real', date: '2027-08-15' })] })
    expect(map.get('2027-08-15')).toHaveLength(1)
    expect(map.get('2027-08-15')[0].projected).toBe(false)
  })

  it('knows month lengths and date strings', () => {
    expect(daysInMonth(2028, 1)).toBe(29)
    expect(daysInMonth(2027, 1)).toBe(28)
    expect(yearDateStr(2027, 2, 5)).toBe('2027-03-05')
  })
})
