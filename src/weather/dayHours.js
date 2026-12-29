import { locKey } from './weatherSettings.js'

/**
 * One day's weather as a Map of hour (0-23) -> entry, from data already on
 * hand. Passed hours come from the saved history (`observed: true`), and the
 * forecast wins for any hour it covers. Each hour uses its event's location
 * when it has one (`place` is then that location's label), else home.
 *
 * @param {string} date 'YYYY-MM-DD'
 * @param {{home: object|null, forecasts: object, history: object, eventLocations?: (object|null)[]}} data
 */
export function weatherHoursForDay(date, { home, forecasts, history, eventLocations = [] }) {
  const byHour = new Map()
  for (let h = 0; h < 24; h++) {
    const eventLoc = eventLocations[h]
    const loc = eventLoc ?? home
    if (!loc) continue
    const key = locKey(loc)
    const place = eventLoc ? eventLoc.label || 'Event location' : null
    const hourKey = `${date}T${String(h).padStart(2, '0')}`
    const [condition, day, tempF] = history[key]?.[hourKey] ?? []
    if (condition) byHour.set(h, { hourKey, condition, isDaytime: day === 1, tempF, precipChance: null, observed: true, place })
    const forecast = forecasts[key]?.hours.find((f) => f.hourKey === hourKey)
    if (forecast) byHour.set(h, { ...forecast, place })
  }
  return byHour
}
