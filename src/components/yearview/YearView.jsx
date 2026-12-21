import { useEffect, useMemo, useRef } from 'react'
import { useParams } from 'react-router-dom'
import { usePaneNavigate } from '../../hooks/usePane.jsx'
import { TopBar } from '../layout/TopBar.jsx'
import { useEntityStore } from '../../store/useEntityStore.js'
import { useAppStore } from '../../store/useAppStore.js'
import { useAuthStore } from '../../store/useAuthStore.js'
import { todayStr } from '../../utils/dateUtils.js'
import { UNCATEGORIZED_COLOR } from '../../utils/colorUtils.js'
import { MONTH_NAMES, buildYearEntries, daysInMonth, yearDateStr } from '../../utils/yearView.js'

const HOLIDAY_COLOR = '#f5a524'
const WEEKDAY_LETTERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S']
const DAYS = Array.from({ length: 31 }, (_, i) => i + 1)
const MONTHS = Array.from({ length: 12 }, (_, i) => i)

// The whole year as a planner: a column per month, a row per day of the month,
// showing only holidays and all-day items. Timed items are left to the day and
// week views. Twelve narrow columns fit a desktop screen; on a phone the grid
// scrolls sideways as well as down.
export function YearView() {
  const { year: yearParam } = useParams()
  const thisYear = Number(todayStr().slice(0, 4))
  const parsed = Number.parseInt(yearParam, 10)
  const year = Number.isInteger(parsed) && parsed >= 1900 && parsed <= 2200 ? parsed : thisYear
  const navigate = usePaneNavigate()
  const scrollRef = useRef(null)
  const openModal = useAppStore((s) => s.openModal)
  const setCurrentDate = useAppStore((s) => s.setCurrentDate)
  const instances = useEntityStore((s) => s.allInstances)
  const items = useEntityStore((s) => s.itemsWithHistory)
  const categories = useEntityStore((s) => s.categories)
  const refreshAllInstances = useEntityStore((s) => s.refreshAllInstances)
  const hideSynced = useAuthStore((s) => Boolean(s.user) && s.needsUnlock)

  useEffect(() => {
    refreshAllInstances()
  }, [refreshAllInstances])

  // Day and week views opened from here (or from the toggle) land on a sensible date.
  useEffect(() => {
    setCurrentDate(year === thisYear ? todayStr() : `${year}-01-01`)
  }, [year, thisYear, setCurrentDate])

  const entries = useMemo(
    () => buildYearEntries({ year, instances, items, hideSynced }),
    [year, instances, items, hideSynced],
  )
  const colorOf = useMemo(() => {
    const byId = new Map(categories.map((c) => [c.id, c.color]))
    return (categoryId) => byId.get(categoryId) ?? UNCATEGORIZED_COLOR
  }, [categories])

  // Open on today's row (and column) in the current year, the top otherwise.
  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    const cell = el.querySelector('[data-today]')
    if (!cell) {
      el.scrollTop = 0
      return
    }
    const header = el.querySelector('.year-month-head')?.offsetHeight ?? 0
    el.scrollTop = Math.max(0, cell.offsetTop - header - el.clientHeight / 2)
    el.scrollLeft = Math.max(0, cell.offsetLeft - el.clientWidth / 2)
  }, [year])

  const today = todayStr()
  // A day opens a new all-day item (the year view only shows all-day things);
  // its "Go to day" button is the way into the day itself.
  const openNewItem = (date) => openModal('itemDetail', { itemId: null, date, initialAllDay: true, showGoToDay: true })

  return (
    <div className="year-view">
      <TopBar date={`${year}-01-01`} mode="year" />
      <div className="year-scroll" ref={scrollRef}>
        <div className="year-grid" role="grid" aria-label={`${year} calendar`}>
          {MONTHS.map((m) => (
            <div key={m} className="year-month-head" role="columnheader">
              {MONTH_NAMES[m]}
            </div>
          ))}
          {DAYS.flatMap((day) =>
            MONTHS.map((m) => {
              if (day > daysInMonth(year, m)) return <div key={`${m}-${day}`} className="year-cell year-cell-empty" />
              const date = yearDateStr(year, m, day)
              const weekday = new Date(year, m, day).getDay()
              const list = entries.get(date) ?? []
              const classes = ['year-cell']
              if (weekday === 0 || weekday === 6) classes.push('year-cell-weekend')
              if (date === today) classes.push('year-cell-today')
              return (
                <div
                  key={date}
                  className={classes.join(' ')}
                  role="gridcell"
                  data-today={date === today ? '' : undefined}
                  onClick={() => openNewItem(date)}
                >
                  <button
                    type="button"
                    className="year-day"
                    aria-label={`Add an all-day item on ${date}`}
                    onClick={(e) => {
                      e.stopPropagation()
                      openNewItem(date)
                    }}
                  >
                    <span className="year-day-num">{day}</span>
                    <span className="year-day-wd">{WEEKDAY_LETTERS[weekday]}</span>
                  </button>
                  <div className="year-entries">
                    {list.map((entry) => {
                      const color = entry.kind === 'holiday' ? HOLIDAY_COLOR : colorOf(entry.categoryId)
                      const label = entry.span ? `${entry.title} · day ${entry.span.index}/${entry.span.total}` : entry.title
                      const cls = [
                        'year-chip',
                        entry.kind === 'holiday' ? 'year-chip-holiday' : '',
                        entry.completed ? 'year-chip-done' : '',
                        entry.projected ? 'year-chip-projected' : '',
                      ]
                        .filter(Boolean)
                        .join(' ')
                      return (
                        <button
                          key={entry.key}
                          type="button"
                          className={cls}
                          style={{ '--chip-color': color }}
                          title={label}
                          onClick={(e) => {
                            e.stopPropagation()
                            if (entry.kind === 'item' && entry.instanceId) {
                              openModal('itemDetail', { itemId: entry.itemId, instanceId: entry.instanceId, date })
                            } else {
                              navigate(`/day/${date}`)
                            }
                          }}
                        >
                          {label}
                        </button>
                      )
                    })}
                  </div>
                </div>
              )
            }),
          )}
        </div>
      </div>
    </div>
  )
}
