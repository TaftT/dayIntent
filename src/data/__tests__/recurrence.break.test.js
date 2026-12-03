import { describe, it, expect } from 'vitest'
import { getOccurrencesBetween } from '../recurrence.js'

describe('recurrence break', () => {
  const rule = {
    freq: 'weekly', interval: 1, byWeekday: [1, 3], startDate: '2026-09-01',
    endDate: null, time: null, skipFrom: '2026-12-12', resumeOn: '2027-01-11',
  }
  it('skips occurrences inside the break and resumes on the normal cadence', () => {
    const dates = getOccurrencesBetween(rule, '2026-12-07', '2027-01-13')
    expect(dates).toEqual(['2026-12-07', '2026-12-09', '2027-01-11', '2027-01-13'])
  })
  it('behaves normally with no break', () => {
    const dates = getOccurrencesBetween({ ...rule, skipFrom: null, resumeOn: null }, '2026-12-14', '2026-12-16')
    expect(dates).toEqual(['2026-12-14', '2026-12-16'])
  })
})
