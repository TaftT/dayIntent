import { describe, it, expect } from 'vitest'
import { getOccurrencesBetween, getBreaks, pruneBreaks } from '../recurrence.js'

const base = { freq: 'weekly', interval: 1, byWeekday: [1, 3], startDate: '2026-09-01', endDate: null, time: null }

describe('recurrence breaks', () => {
  it('skips occurrences inside a break and resumes on the normal cadence', () => {
    const rule = { ...base, breaks: [{ from: '2026-12-12', resumeOn: '2027-01-11' }] }
    expect(getOccurrencesBetween(rule, '2026-12-07', '2027-01-13')).toEqual([
      '2026-12-07', '2026-12-09', '2027-01-11', '2027-01-13',
    ])
  })
  it('supports several breaks', () => {
    const rule = {
      ...base,
      breaks: [
        { from: '2026-12-12', resumeOn: '2027-01-11' },
        { from: '2027-03-15', resumeOn: '2027-03-22' },
      ],
    }
    expect(getOccurrencesBetween(rule, '2027-03-08', '2027-03-24')).toEqual([
      '2027-03-08', '2027-03-10', '2027-03-22', '2027-03-24',
    ])
  })
  it('still reads the older single skipFrom/resumeOn pair', () => {
    const rule = { ...base, skipFrom: '2026-12-12', resumeOn: '2027-01-11' }
    expect(getOccurrencesBetween(rule, '2026-12-14', '2026-12-16')).toEqual([])
  })
  it('behaves normally with no break', () => {
    expect(getOccurrencesBetween(base, '2026-12-14', '2026-12-16')).toEqual(['2026-12-14', '2026-12-16'])
  })
  it('prunes ended and incomplete breaks, and migrates the old pair', () => {
    const rule = {
      ...base,
      skipFrom: '2026-12-12',
      resumeOn: '2027-01-11',
      breaks: [
        { from: '2026-10-01', resumeOn: '2026-10-08' },
        { from: '2027-03-15', resumeOn: null },
      ],
    }
    const out = pruneBreaks(rule, '2026-12-03')
    expect(out.breaks).toEqual([{ from: '2026-12-12', resumeOn: '2027-01-11' }])
    expect(out.skipFrom).toBeUndefined()
    expect(getBreaks(pruneBreaks(base, '2026-12-03'))).toEqual([])
    expect(pruneBreaks(base, '2026-12-03').breaks).toBeUndefined()
  })
})
