import { useEffect, useState } from 'react'
import { Button } from '../shared/Button.jsx'
import { Modal } from '../shared/Modal.jsx'
import { ConfirmModal } from '../shared/ConfirmModal.jsx'
import { TopBar } from '../layout/TopBar.jsx'
import { useEntityStore } from '../../store/useEntityStore.js'
import { useAuthStore } from '../../store/useAuthStore.js'
import { useCategoryById } from '../../hooks/useCategories.js'
import { computeHabitStats, getHabitPredecessors, getVisibleHabits } from '../../utils/habitStats.js'
import { addDaysStr, todayStr, formatShortDate, fromDateStr } from '../../utils/dateUtils.js'
import { loadStatsRange, saveStatsRange } from '../../utils/statsRangeStorage.js'
import { UNCATEGORIZED_COLOR } from '../../utils/colorUtils.js'
import { StatsRangeControl } from './StatsRangeControl.jsx'
import { CategoryTimeSection } from './CategoryTimeSection.jsx'
import { ScreenTimeSection } from './ScreenTimeSection.jsx'
import { MoodSection } from './MoodSection.jsx'
import { ScoreSection } from './ScoreSection.jsx'
import { BackupPanel } from '../backup/BackupPanel.jsx'
import { RecoveryKeyPanel } from '../auth/RecoveryKeyPanel.jsx'

const STATUS_COLOR = {
  completed: 'var(--color-primary)',
  worked_on: '#e0973b',
  ghost: 'var(--color-ghost)',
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
function HabitAllTime({ history }) {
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
      <div className="habit-alltime-legend">
        <span><i style={{ background: STATUS_COLOR.completed }} /> Completed</span>
        <span><i style={{ background: STATUS_COLOR.worked_on }} /> Worked on</span>
        <span><i style={{ background: STATUS_COLOR.ghost }} /> Missed</span>
      </div>
      {[...months].reverse().map((m) => (
        <div key={m.key} className="habit-alltime-month">
          <div className="habit-alltime-month-label">{monthLabel(m.key)}</div>
          <div className="habit-alltime-grid">
            {Array.from({ length: m.offset }, (_, i) => <span key={`o${i}`} />)}
            {m.days.map((day) => (
              <div
                key={day.date}
                className="habit-alltime-day"
                style={{ background: day.status ? STATUS_COLOR[day.status] : 'var(--color-bg-alt)' }}
                title={`${formatShortDate(day.date)}${day.status ? `: ${day.status.replace('_', ' ')}` : ''}`}
              >
                {Number(day.date.slice(8))}
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

function HabitCard({ item }) {
  const category = useCategoryById(item.categoryId)
  const allInstances = useEntityStore((s) => s.allInstances)
  const items = useEntityStore((s) => s.items)
  const updateItem = useEntityStore((s) => s.updateItem)
  const deleteFutureSeries = useEntityStore((s) => s.deleteFutureSeries)
  // 'untrack' keeps the recurring item on the calendar and only drops it from
  // this page; 'delete' ends the series after today — past occurrences stay
  // on the calendar, only upcoming ones are removed.
  const [confirming, setConfirming] = useState(null)
  const [showAllTime, setShowAllTime] = useState(false)
  const stats = computeHabitStats(item, items, allInstances)

  return (
    <div
      className="habit-card"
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
            <HabitAllTime history={stats.allHistory} />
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

        <StatsRangeControl from={range.from} to={range.to} onChange={setRange} />
        {signedIn && (
          <>
            <CategoryTimeSection from={range.from} to={range.to} />
            <ScreenTimeSection from={range.from} to={range.to} />
          </>
        )}
        <ScoreSection from={range.from} to={range.to} />
        <MoodSection from={range.from} to={range.to} />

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

        <BackupPanel />
        <RecoveryKeyPanel />
      </div>
    </div>
  )
}
