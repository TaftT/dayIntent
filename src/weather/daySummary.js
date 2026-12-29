/**
 * One day's headline numbers from its hourly entries: high, low, the highest
 * chance of rain or snow, and the condition seen most during daylight.
 * Recorded (past) hours carry no chance of rain, so it can be null.
 * @param {Iterable<import('./types.js').HourlyForecast>} hours
 * @returns {{high: number, low: number, precipChance: number|null, condition: string, isDaytime: boolean}|null}
 */
export function daySummary(hours) {
  const all = [...hours]
  const temps = all.map((h) => h.tempF).filter((t) => t != null)
  if (temps.length === 0) return null
  const chances = all.map((h) => h.precipChance).filter((c) => c != null)

  const daytime = all.filter((h) => h.isDaytime)
  const counts = new Map()
  for (const h of daytime.length ? daytime : all) counts.set(h.condition, (counts.get(h.condition) ?? 0) + 1)
  const [condition] = [...counts].sort((a, b) => b[1] - a[1])[0]

  return {
    high: Math.max(...temps),
    low: Math.min(...temps),
    precipChance: chances.length ? Math.max(...chances) : null,
    condition,
    isDaytime: daytime.length > 0,
  }
}
