import { usePaneNavigate } from '../../hooks/usePane.jsx'
import { useCanShowWeek } from '../../hooks/useIsWide.js'
import { addDaysStr, formatDayHeadingShort, formatRangeHeading, isTodayStr, todayStr } from '../../utils/dateUtils.js'
import { Icon } from '../shared/Icon.jsx'
import { useAppStore } from '../../store/useAppStore.js'
import { useEntityStore } from '../../store/useEntityStore.js'
import { useMoveHistory } from '../../hooks/useMoveHistory.js'

// `mode` is 'day' (default) or 'week': the same controls drive both views,
// stepping by a day or a week and linking between them.
export function DayNavControls({ date, mode = 'day' }) {
  const navigate = usePaneNavigate()
  const openModal = useAppStore((s) => s.openModal)
  const splitOpen = useAppStore((s) => s.splitOpen)
  const canShowWeek = useCanShowWeek()
  const canUndoMove = useEntityStore((s) => s.moveHistory.length > 0)
  const canRedoMove = useEntityStore((s) => s.redoHistory.length > 0)
  const { undo, redo } = useMoveHistory(date, mode)
  const isWeek = mode === 'week'
  const unit = isWeek ? 'week' : 'day'
  const goTo = (d) => navigate(`/${unit}/${d}`)
  const atToday = isTodayStr(date)
  // Week view: highlight whenever today is somewhere in the shown week.
  const showsToday = isWeek ? todayStr() >= date && todayStr() <= addDaysStr(date, 6) : atToday
  // Seven columns don't fit beside a split view, so the toggle is hidden then.
  const showToggle = canShowWeek && !splitOpen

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
        className={showsToday ? 'day-heading day-heading-today' : 'day-heading'}
        onClick={() => openModal('datePicker', { date, onPick: goTo })}
        aria-label="Jump to date"
      >
        {isWeek ? formatRangeHeading(date) : formatDayHeadingShort(date)}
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
      {showToggle && (
        <div className="view-toggle" role="group" aria-label="Calendar view">
          <button
            type="button"
            className={isWeek ? 'view-toggle-btn' : 'view-toggle-btn active'}
            aria-pressed={!isWeek}
            onClick={() => isWeek && navigate(`/day/${date}`)}
          >
            Day
          </button>
          <button
            type="button"
            className={isWeek ? 'view-toggle-btn active' : 'view-toggle-btn'}
            aria-pressed={isWeek}
            onClick={() => !isWeek && navigate(`/week/${date}`)}
          >
            Week
          </button>
        </div>
      )}
    </div>
  )
}
