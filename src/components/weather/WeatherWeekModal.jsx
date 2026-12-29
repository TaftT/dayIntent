import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { format } from 'date-fns'
import { Modal } from '../shared/Modal.jsx'
import { Button } from '../shared/Button.jsx'
import { useAppStore } from '../../store/useAppStore.js'
import { useWeatherStore } from '../../store/useWeatherStore.js'
import { weatherHoursForDay } from '../../weather/dayHours.js'
import { upcomingSummaries } from '../../weather/daySummary.js'
import { conditionIcon, conditionLabel } from '../../weather/conditions.js'
import { addDaysStr, fromDateStr, todayStr } from '../../utils/dateUtils.js'

const DAYS_AHEAD = 8

// Today and every upcoming day the forecast covers, for the home location.
// Tapping a day opens it.
export function WeatherWeekModal() {
  const closeModal = useAppStore((s) => s.closeModal)
  const openModal = useAppStore((s) => s.openModal)
  const navigate = useNavigate()
  const home = useWeatherStore((s) => s.settings.location)
  const forecasts = useWeatherStore((s) => s.forecasts)
  const history = useWeatherStore((s) => s.history)
  const ensureFresh = useWeatherStore((s) => s.ensureFresh)

  useEffect(() => {
    if (home) ensureFresh(home)
  }, [home, ensureFresh])

  const today = todayStr()
  const dates = Array.from({ length: DAYS_AHEAD }, (_, i) => addDaysStr(today, i))
  const days = upcomingSummaries(dates, (date) => weatherHoursForDay(date, { home, forecasts, history }))

  const openDay = (date) => {
    closeModal()
    navigate(`/day/${date}`)
  }

  return (
    <Modal title="Weather this week" onClose={closeModal} width={420}>
      {home?.label && <p className="stats-section-hint">{home.label}</p>}
      {days.length === 0 ? (
        <p className="stats-section-hint">No forecast to show yet.</p>
      ) : (
        <ul className="weather-week">
          {days.map((d) => (
            <li key={d.date}>
              <button type="button" className="weather-week-day" onClick={() => openDay(d.date)}>
              <span className="weather-week-name">{d.date === today ? 'Today' : format(fromDateStr(d.date), 'EEE, MMM d')}</span>
              <span role="img" aria-label={conditionLabel(d.condition)} title={conditionLabel(d.condition)}>
                {conditionIcon(d.condition, d.isDaytime)}
              </span>
              <span className="weather-week-rain">{d.precipChance != null && `💧${d.precipChance}%`}</span>
              <span className="weather-week-temp">H {d.high}°</span>
              <span className="weather-week-temp weather-pill-low">L {d.low}°</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <Button variant="subtle" onClick={() => openModal('weather')}>
        Weather settings
      </Button>
    </Modal>
  )
}
