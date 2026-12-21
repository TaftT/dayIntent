import { usePaneNavigate } from '../../hooks/usePane.jsx'
import { addDaysStr, formatDayHeadingShort, formatRangeHeading, isTodayStr, todayStr } from '../../utils/dateUtils.js'
import { Icon } from '../shared/Icon.jsx'
import { useAppStore } from '../../store/useAppStore.js'
import { useEntityStore } from '../../store/useEntityStore.js'
import { useMoveHistory } from '../../hooks/useMoveHistory.js'

// Day / Week / Year switch. Beside the date on wide screens; on a phone TopBar
// shows it as its own full-width row under the date and icons. Hidden beside a
// split view, where seven columns do not fit.
export function ViewToggle({ date, mode = 'day', className = '' }) {
  const navigate = usePaneNavigate()
  const splitOpen = useAppStore((s) => s.splitOpen)
  if (splitOpen) return null
  const isWeek = mode === 'week'
  const isYear = mode === 'year'
  const year = Number(date.slice(0, 4))
  // The day or week to land on when leaving the year view: today if it is this year, else the year's start.
  const dateFromYear = year === Number(todayStr().slice(0, 4)) ? todayStr() : date
  const goToYear = (y) => navigate(`/year/${y}`)
  return (
    <div className={`view-toggle ${className}`} role="group" aria-label="Calendar view">
      <button
        type="button"
        className={!isWeek && !isYear ? 'view-toggle-btn active' : 'view-toggle-btn'}
        aria-pressed={!isWeek && !isYear}
        onClick={() => (isWeek || isYear) && navigate(`/day/${isYear ? dateFromYear : date}`)}
      >
        Day
      </button>
      <button
        type="button"
        className={isWeek ? 'view-toggle-btn active' : 'view-toggle-btn'}
        aria-pressed={isWeek}
        onClick={() => !isWeek && navigate(`/week/${isYear ? dateFromYear : date}`)}
      >
        Week
      </button>
      <button
        type="button"
        className={isYear ? 'view-toggle-btn active' : 'view-toggle-btn'}
        aria-pressed={isYear}
        onClick={() => !isYear && goToYear(date.slice(0, 4))}
      >
        Year
      </button>
    </div>
  )
}

// `mode` is 'day' (default), 'week' or 'year': the same controls drive all the
// views, stepping by a day, a week or a year and linking between them. In year
// mode `date` is the first day of the year being shown.
export function DayNavControls({ date, mode = 'day' }) {
  const navigate = usePaneNavigate()
  const openModal = useAppStore((s) => s.openModal)
  const canUndoMove = useEntityStore((s) => s.moveHistory.length > 0)
  const canRedoMove = useEntityStore((s) => s.redoHistory.length > 0)
  const { undo, redo } = useMoveHistory(date, mode)
  const isWeek = mode === 'week'
  const unit = isWeek ? 'week' : 'day'
  const goTo = (d) => navigate(`/${unit}/${d}`)
  const atToday = isTodayStr(date)
  // Week view: highlight whenever today is somewhere in the shown week.
  const showsToday = isWeek ? todayStr() >= date && todayStr() <= addDaysStr(date, 6) : atToday
  const isYear = mode === 'year'
  const year = Number(date.slice(0, 4))
  const thisYear = Number(todayStr().slice(0, 4))
  const goToYear = (y) => navigate(`/year/${y}`)

  if (isYear) {
    return (
      <div className="day-nav-controls">
        <button className="icon-button" onClick={() => goToYear(year - 1)} aria-label="Previous year">
          ‹
        </button>
        <button
          className={year === thisYear ? 'day-heading day-heading-today' : 'day-heading'}
          onClick={() => goToYear(thisYear)}
          aria-label="Jump to this year"
        >
          {year}
        </button>
        <button className="icon-button" onClick={() => goToYear(year + 1)} aria-label="Next year">
          ›
        </button>
        {year !== thisYear && (
          <button className="btn btn-subtle today-button" onClick={() => goToYear(thisYear)} aria-label="Go to this year">
            <Icon name="today" size={16} className="today-icon" />
            <span className="today-label">Today</span>
          </button>
        )}
        <ViewToggle date={date} mode={mode} className="view-toggle-inline" />
      </div>
    )
  }

  return (
    <div className="day-nav-controls">
      {isWeek && (
        <button className="icon-button" onClick={() => goTo(addDaysStr(date, -7))} aria-label="Back 7 days" title="Back 7 days">
          «
        </button>
      )}
      <button className="icon-button" onClick={() => goTo(addDaysStr(date, -1))} aria-label={isWeek ? 'Start one day earlier' : 'Previous day'}>
        ‹
      </button>
      <button
        className={`${showsToday ? 'day-heading day-heading-today' : 'day-heading'}${isWeek ? ' day-heading-week' : ''}`}
        onClick={() => openModal('datePicker', { date, onPick: goTo })}
        aria-label="Jump to date"
      >
        {isWeek ? (
          <>
            <span className="heading-wide">{formatRangeHeading(date)}</span>
            <span className="heading-narrow">{formatRangeHeading(date, 7, true)}</span>
          </>
        ) : (
          formatDayHeadingShort(date)
        )}
      </button>
      <button className="icon-button" onClick={() => goTo(addDaysStr(date, 1))} aria-label={isWeek ? 'Start one day later' : 'Next day'}>
        ›
      </button>
      {isWeek && (
        <button className="icon-button" onClick={() => goTo(addDaysStr(date, 7))} aria-label="Forward 7 days" title="Forward 7 days">
          »
        </button>
      )}
      {!showsToday && (
        <button className="btn btn-subtle today-button" onClick={() => goTo(todayStr())} aria-label="Go to today">
          <Icon name="today" size={16} className="today-icon" />
          <span className="today-label">Today</span>
        </button>
      )}
      {canUndoMove && (
        <button
          type="button"
          className="icon-button undo-move-button"
          onClick={undo}
          aria-label="Undo last move"
          title="Undo last move (Ctrl+Z)"
        >
          ↶
        </button>
      )}
      {canRedoMove && (
        <button
          type="button"
          className="icon-button undo-move-button"
          onClick={redo}
          aria-label="Redo last move"
          title="Redo move (Ctrl+Shift+Z)"
        >
          ↷
        </button>
      )}
      <ViewToggle date={date} mode={mode} className="view-toggle-inline" />
    </div>
  )
}
