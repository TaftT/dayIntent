import { useEffect, useState } from 'react'
import { Button } from '../shared/Button.jsx'
import { Modal } from '../shared/Modal.jsx'
import { ConfirmModal } from '../shared/ConfirmModal.jsx'
import { TopBar } from '../layout/TopBar.jsx'
import { useEntityStore } from '../../store/useEntityStore.js'
import { useAuthStore } from '../../store/useAuthStore.js'
import { useCategoryById } from '../../hooks/useCategories.js'
import { computeHabitStats, getHabitPredecessors, getVisibleHabits, planHabitDayToggle } from '../../utils/habitStats.js'
import { addDaysStr, todayStr, formatShortDate, fromDateStr } from '../../utils/dateUtils.js'
import { loadStatsRange, saveStatsRange } from '../../utils/statsRangeStorage.js'
import { UNCATEGORIZED_COLOR, contrastTextColor } from '../../utils/colorUtils.js'
import { StatsRangeControl } from './StatsRangeControl.jsx'
import { CategoryTimeSection } from './CategoryTimeSection.jsx'
import { ScreenTimeSection } from './ScreenTimeSection.jsx'
import { MoodSection } from './MoodSection.jsx'
import { ScoreSection } from './ScoreSection.jsx'

// Day colours follow the habit's category: completed is the full colour, worked
// on a lighter tint of it, and missed a hatched pale shade of it so it still
// reads as a miss without leaving the habit's colour.
function statusColor(status, color) {
  if (status === 'completed') return color
  if (status === 'worked_on') return `color-mix(in srgb, ${color} 45%, var(--color-bg-alt))`
  if (status === 'ghost') {
    return `repeating-linear-gradient(135deg, color-mix(in srgb, ${color} 40%, var(--color-bg-alt)) 0 2px, var(--color-bg-alt) 2px 5px)`
  }
  return 'var(--color-bg-alt)'
}

// Recent days as a calendar heat grid: seven columns (Sun-Sat), the first day
// placed under its weekday so each column is the same day of the week.
function HabitHeatGrid({ history }) {
  if (history.length === 0) return null
  const offset = fromDateStr(history[0].date).getDay()
  return (
    <div className="habit-heat" aria-label="Recent days">
      {Array.from({ length: offset }, (_, i) => (
        <span key={`o${i}`} className="habit-heat-pad" />
      ))}
      {history.map((day) => (
        <i
          key={day.date}
          className={`habit-heat-day${day.status ? ` is-${day.status}` : ''}`}
          title={`${formatShortDate(day.date)}${day.status ? `: ${day.status.replace('_', ' ')}` : ''}`}
        />
      ))}
    </div>
  )
}

// All-time tracking: one calendar grid per month, weekday-aligned, with every
// day from the first tracked one through today.
function HabitAllTime({ history, color, onToggleDay }) {
  const months = []
  for (const day of history) {
    const key = day.date.slice(0, 7)
    let m = months[months.length - 1]
    if (!m || m.key !== key) {
      m = { key, days: [], offset: fromDateStr(day.date).getDay() }
      months.push(m)
    }
    m.days.push(day)
  }
  const monthLabel = (key) =>
    fromDateStr(`${key}-01`).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
  if (months.length === 0) return <p className="habit-alltime-empty">Nothing tracked yet.</p>
  return (
    <div className="habit-alltime">
      <p className="habit-alltime-hint">Click a day to mark it complete or not complete.</p>
      <div className="habit-alltime-legend">
        <span><i style={{ background: statusColor('completed', color) }} /> Completed</span>
        <span><i style={{ background: statusColor('worked_on', color) }} /> Worked on</span>
        <span><i style={{ background: statusColor('ghost', color) }} /> Missed</span>
      </div>
      {[...months].reverse().map((m) => (
        <div key={m.key} className="habit-alltime-month">
          <div className="habit-alltime-month-label">{monthLabel(m.key)}</div>
          <div className="habit-alltime-grid">
            {Array.from({ length: m.offset }, (_, i) => <span key={`o${i}`} />)}
            {m.days.map((day) => {
              const label = `${formatShortDate(day.date)}${day.status ? `: ${day.status.replace('_', ' ')}` : ''}`
              const style = {
                background: statusColor(day.status, color),
                color:
                  day.status === 'completed'
                    ? color.startsWith('#')
                      ? contrastTextColor(color)
                      : 'var(--color-primary-contrast)'
                    : undefined,
              }
              if (!day.instances?.length) {
                return (
                  <div key={day.date} className="habit-alltime-day" style={style} title={label}>
                    {Number(day.date.slice(8))}
                  </div>
                )
              }
              return (
                <button
                  key={day.date}
                  type="button"
                  className="habit-alltime-day habit-alltime-day-edit"
                  style={style}
                  title={`${label} — click to mark ${day.status === 'completed' ? 'not complete' : 'complete'}`}
                  aria-label={`${label}. Mark ${day.status === 'completed' ? 'not complete' : 'complete'}`}
                  onClick={() => onToggleDay(day)}
                >
                  {Number(day.date.slice(8))}
                </button>
              )
            })}
          </div>
        </div>
      ))}
    </div>
  )
}

function HabitCard({ item }) {
  const category = useCategoryById(item.categoryId)
  // No category: use the app accent rather than the pale 'uncategorized' grey, which would barely show.
  const habitColor = category?.color ?? 'var(--color-primary)'
  const allInstances = useEntityStore((s) => s.allInstances)
  const items = useEntityStore((s) => s.items)
  const updateItem = useEntityStore((s) => s.updateItem)
  const setInstancePercentComplete = useEntityStore((s) => s.setInstancePercentComplete)
  const refreshAllInstances = useEntityStore((s) => s.refreshAllInstances)
  const deleteFutureSeries = useEntityStore((s) => s.deleteFutureSeries)
  // 'untrack' keeps the recurring item on the calendar and only drops it from
  // this page; 'delete' ends the series after today — past occurrences stay
  // on the calendar, only upcoming ones are removed.
  const [confirming, setConfirming] = useState(null)
  const [showAllTime, setShowAllTime] = useState(false)
  const stats = computeHabitStats(item, items, allInstances)

  // Clicking a day in the all-time view corrects it (see planHabitDayToggle).
  const toggleDay = async (day) => {
    for (const { instanceId, percent } of planHabitDayToggle(day, item.id)) {
      await setInstancePercentComplete(instanceId, percent)
    }
    await refreshAllInstances()
  }

  return (
    <div
      className="habit-card"
      style={{ '--habit-color': habitColor }}
      role="button"
      tabIndex={0}
      title="See all-time tracking"
      onClick={() => setShowAllTime(true)}
      onKeyDown={(e) => {
        if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault()
          setShowAllTime(true)
        }
      }}
    >
      <div className="habit-card-header">
        <span className="category-dot" style={{ background: category?.color ?? UNCATEGORIZED_COLOR }} />
        <span className="habit-card-title">{item.title}</span>
      </div>
      <div className="habit-hero">
        <div className="habit-streak">
          <b>{stats.currentStreak}</b>
          <span>day streak</span>
        </div>
        <div className="habit-sub">
          <div>
            <b>{stats.longestStreak}</b>
            <span>Longest streak</span>
          </div>
          <div>
            <b>
              {stats.completedCount}/{stats.totalOccurrences}
            </b>
            <span>Completed</span>
          </div>
        </div>
      </div>
      <HabitHeatGrid history={stats.history} />
      <div className="habit-meter">
        <span>Completion</span>
        <div>
          <i style={{ width: `${stats.completionRate}%` }} />
        </div>
        <b>{stats.completionRate}%</b>
      </div>
      <div className="habit-card-actions" onClick={(e) => e.stopPropagation()}>
        <Button variant="subtle" onClick={() => setConfirming('untrack')}>Stop tracking</Button>
        <Button variant="subtle" onClick={() => setConfirming('delete')}>Delete</Button>
      </div>
      {showAllTime && (
        <div onClick={(e) => e.stopPropagation()}>
          <Modal title={`${item.title} — all time`} onClose={() => setShowAllTime(false)}>
            <HabitAllTime history={stats.allHistory} color={habitColor} onToggleDay={toggleDay} />
          </Modal>
        </div>
      )}
      {confirming === 'untrack' && (
        <ConfirmModal
          title="Stop tracking this habit?"
          message={`“${item.title}” will disappear from Stats but stay on your calendar as a normal recurring item.`}
          confirmLabel="Stop tracking"
          onConfirm={() => {
            setConfirming(null)
            // Older split halves are shown as part of this card, so they stop
            // being tracked with it (otherwise they'd pop up as a new card).
            for (const prev of getHabitPredecessors(item, items)) updateItem(prev.id, { isHabit: false })
            updateItem(item.id, { isHabit: false })
          }}
          onCancel={() => setConfirming(null)}
        />
      )}
      {confirming === 'delete' && (
        <ConfirmModal
          title="Delete this habit?"
          message={`“${item.title}” will be removed from Stats and all its upcoming occurrences deleted. Past occurrences stay on your calendar.`}
          confirmLabel="Delete"
          danger
          onConfirm={() => {
            setConfirming(null)
            // The earlier half is already capped (no upcoming occurrences), so
            // it only needs untracking; its past stays on the calendar.
            for (const prev of getHabitPredecessors(item, items)) updateItem(prev.id, { isHabit: false })
            deleteFutureSeries(item.id, addDaysStr(todayStr(), 1))
          }}
          onCancel={() => setConfirming(null)}
        />
      )}
    </div>
  )
}

const TAB_KEY = 'dayintent.statsTab'

export function StatsPage() {
  const items = useEntityStore((s) => s.items)
  // The time breakdowns only work with signed-in, synced data; habits work either way.
  const signedIn = useAuthStore((s) => Boolean(s.user))
  const refreshAllInstances = useEntityStore((s) => s.refreshAllInstances)
  const refreshAllJournals = useEntityStore((s) => s.refreshAllJournals)
  // The chosen filter is remembered on this device (see statsRangeStorage).
  const [range, setRangeState] = useState(loadStatsRange)
  const setRange = (next) => {
    saveStatsRange(next)
    setRangeState(next)
  }

  const tabs = [
    ...(signedIn ? [{ id: 'time', label: 'Time' }] : []),
    { id: 'score', label: 'Score' },
    { id: 'mood', label: 'Mood' },
    { id: 'habits', label: 'Habits' },
  ]
  const [savedTab, setSavedTab] = useState(() => {
    try {
      return localStorage.getItem(TAB_KEY)
    } catch {
      return null
    }
  })
  const tab = tabs.some((t) => t.id === savedTab) ? savedTab : tabs[0].id
  const pickTab = (id) => {
    setSavedTab(id)
    try {
      localStorage.setItem(TAB_KEY, id)
    } catch {
      // storage unavailable: the choice just won't persist
    }
  }

  useEffect(() => {
    refreshAllInstances()
    refreshAllJournals()
  }, [refreshAllInstances, refreshAllJournals])

  const habits = getVisibleHabits(items)

  return (
    <div className="stats-page">
      <TopBar />
      <div className="stats-page-content">
        <h1>Stats</h1>

        <div className="stats-tabs" role="tablist" aria-label="Stats sections">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              className={`stats-tab${tab === t.id ? ' active' : ''}`}
              onClick={() => pickTab(t.id)}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* The date range applies to everything except habits (which show their own recent history). */}
        {tab !== 'habits' && <StatsRangeControl from={range.from} to={range.to} onChange={setRange} />}

        {tab === 'time' && signedIn && (
          <>
            <CategoryTimeSection from={range.from} to={range.to} />
            <ScreenTimeSection from={range.from} to={range.to} />
          </>
        )}
        {tab === 'score' && <ScoreSection from={range.from} to={range.to} />}
        {tab === 'mood' && <MoodSection from={range.from} to={range.to} />}

        {tab === 'habits' && (
          <section className="stats-section stats-section-habits">
            <div className="stats-section-header">
              <h2>Habits</h2>
            </div>
            {habits.length === 0 ? (
              <div className="empty-state">
                No habits yet. Turn on "Track as habit" on a recurring item to see its stats here.
              </div>
            ) : (
              <div className="habit-card-list">
                {habits.map((item) => (
                  <HabitCard key={item.id} item={item} />
                ))}
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  )
}
