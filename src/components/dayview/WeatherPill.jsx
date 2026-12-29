import { useMemo } from 'react'
import { useAppStore } from '../../store/useAppStore.js'
import { useEntityStore } from '../../store/useEntityStore.js'
import { useWeatherStore } from '../../store/useWeatherStore.js'
import { useHourlyWeather } from '../../hooks/useHourlyWeather.js'
import { hourLocationsForDay } from '../../weather/hourLocations.js'
import { daySummary } from '../../weather/daySummary.js'
import { conditionIcon, conditionLabel } from '../../weather/conditions.js'

// The day's high, low and chance of rain, floating at the top of the grid, or
// `inline` beside the day's holiday label.
// Uses the same places as the hourly icons. Tapping shows the coming days; the
// setup (where the pill can be switched off) is linked from there.
export function WeatherPill({ date, instances, inline = false }) {
  const openModal = useAppStore((s) => s.openModal)
  const items = useEntityStore((s) => s.itemsWithHistory)
  const allInstances = useEntityStore((s) => s.allInstances)
  const shown = useWeatherStore((s) => s.settings.enabled && s.settings.showDaySummary)
  const eventLocations = useMemo(
    () => hourLocationsForDay(date, instances, allInstances, items),
    [date, instances, allInstances, items],
  )
  const weatherByHour = useHourlyWeather(date, eventLocations)
  const summary = shown ? daySummary(weatherByHour.values()) : null
  if (!summary) return null

  const { high, low, precipChance, condition, isDaytime } = summary
  const label = [
    conditionLabel(condition),
    `high ${high}°F`,
    `low ${low}°F`,
    precipChance != null && `${precipChance}% chance of precipitation`,
  ]
    .filter(Boolean)
    .join(', ')

  const pill = (
    <button type="button" className="weather-pill" onClick={() => openModal('weatherWeek')} title={label} aria-label={label}>
      <span aria-hidden="true">{conditionIcon(condition, isDaytime)}</span>
      <span>H {high}°</span>
      <span className="weather-pill-low">L {low}°</span>
      {precipChance != null && <span>💧{precipChance}%</span>}
    </button>
  )
  return inline ? pill : <div className="weather-pill-anchor">{pill}</div>
}
