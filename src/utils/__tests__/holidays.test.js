import { describe, it, expect } from 'vitest'
import { getHoliday } from '../holidays.js'

describe('getHoliday', () => {
  it('finds fixed-date holidays', () => {
    expect(getHoliday('2026-07-04')).toBe('Independence Day')
    expect(getHoliday('2026-12-25')).toBe('Christmas Day')
  })

  it('computes floating holidays', () => {
    expect(getHoliday('2026-11-26')).toBe('Thanksgiving')
    expect(getHoliday('2026-05-25')).toBe('Memorial Day')
    expect(getHoliday('2026-09-07')).toBe('Labor Day')
    expect(getHoliday('2026-01-19')).toBe('Martin Luther King Jr. Day')
    expect(getHoliday('2026-05-10')).toBe("Mother's Day")
  })

  it('computes Easter', () => {
    expect(getHoliday('2026-04-05')).toBe('Easter Sunday')
    expect(getHoliday('2027-03-28')).toBe('Easter Sunday')
  })

  it('returns null for ordinary days', () => {
    expect(getHoliday('2026-03-03')).toBeNull()
  })
})
