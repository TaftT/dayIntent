import { describe, it, expect } from 'vitest'
import { daySummary } from '../daySummary.js'

const hour = (tempF, precipChance, condition = 'clear', isDaytime = true) => ({ tempF, precipChance, condition, isDaytime })

describe('the day weather summary pill', () => {
  it('shows the high, the low, the biggest chance of rain and the main daytime weather', () => {
    const summary = daySummary([
      hour(41, 0, 'fog', false),
      hour(41, 0, 'fog', false),
      hour(55, 10, 'rain'),
      hour(62, 40, 'clear'),
      hour(58, null, 'clear'),
    ])
    expect(summary).toEqual({ high: 62, low: 41, precipChance: 40, condition: 'clear', isDaytime: true })
  })

  it('leaves out the chance of rain for recorded days, and shows nothing without temperatures', () => {
    expect(daySummary([hour(50, null)]).precipChance).toBeNull()
    expect(daySummary([])).toBeNull()
  })
})
