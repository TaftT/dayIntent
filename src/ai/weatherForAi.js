// The weather the AI may use for scheduling: forecast figures only. No place
// name or coordinates, and nothing at all unless weather is switched on.
import { daySummary } from '../weather/daySummary.js'

// The hours anyone would schedule something outdoors.
const FIRST_HOUR = 6
const LAST_HOUR = 21

/**
 * @param {string[]} dates
 * @param {((date: string) => Map<number, object>)|null|undefined} hoursFor null when weather is off
 */
export function weatherForAi(dates, hoursFor) {
  if (!hoursFor) return []
  return dates.flatMap((date) => {
    const byHour = hoursFor(date)
    const hours = [...byHour]
      .filter(([h, w]) => h >= FIRST_HOUR && h <= LAST_HOUR && w.tempF != null)
      .sort(([a], [b]) => a - b)
      .map(([h, w]) => ({
        time: `${String(h).padStart(2, '0')}:00`,
        tempF: Math.round(w.tempF),
        precipChance: w.precipChance ?? null,
        condition: w.condition,
      }))
    if (hours.length === 0) return []
    const { high, low } = daySummary(byHour.values())
    return [{ date, high: Math.round(high), low: Math.round(low), hours }]
  })
}
