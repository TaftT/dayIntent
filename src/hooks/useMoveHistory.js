import { useCallback } from 'react'
import { usePaneNavigate } from './usePane.jsx'
import { useEntityStore } from '../store/useEntityStore.js'
import { useAppStore } from '../store/useAppStore.js'
import { addDaysStr } from '../utils/dateUtils.js'

/**
 * Undo/redo for drag-moves that also takes you to what changed: after the step
 * it navigates to the affected item's day (or week, in week mode) and flashes
 * the item. `date` is the day (or first day of the week) currently shown.
 */
export function useMoveHistory(date, mode = 'day') {
  const navigate = usePaneNavigate()
  const run = useCallback(
    async (step) => {
      if (!(await step())) return false
      const focus = useEntityStore.getState().lastMoveFocus
      if (!focus) return true
      if (mode === 'week') {
        if (focus.date < date || focus.date > addDaysStr(date, 6)) navigate(`/week/${focus.date}`)
      } else if (focus.date !== date) {
        navigate(`/day/${focus.date}`)
      }
      useAppStore.getState().flashItem(focus.itemId)
      return true
    },
    [navigate, date, mode],
  )
  const undo = useCallback(() => run(() => useEntityStore.getState().undoLastMove()), [run])
  const redo = useCallback(() => run(() => useEntityStore.getState().redoLastMove()), [run])
  return { undo, redo }
}
