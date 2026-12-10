import { useEffect } from 'react'
import { useMoveHistory } from './useMoveHistory.js'
import { useAppStore } from '../store/useAppStore.js'

/**
 * Ctrl/Cmd+Z undoes the last drag-move and Ctrl/Cmd+Shift+Z (or Ctrl+Y) redoes
 * it, but never while typing or with a form open, where they have their own
 * meaning. Pass `enabled: false` for the secondary pane of a split view so two
 * day/week views don't undo twice.
 */
export function useUndoMoveShortcut(enabled = true, date, mode = 'day') {
  const { undo, redo } = useMoveHistory(date, mode)
  useEffect(() => {
    if (!enabled) return undefined
    const onKey = (e) => {
      if (!(e.ctrlKey || e.metaKey)) return
      const key = e.key.toLowerCase()
      const isRedo = (key === 'z' && e.shiftKey) || (key === 'y' && !e.shiftKey)
      const isUndo = key === 'z' && !e.shiftKey
      if (!isRedo && !isUndo) return
      const t = e.target
      if (t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return
      if (useAppStore.getState().activeModal) return
      e.preventDefault()
      if (isRedo) redo()
      else undo()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [enabled, undo, redo])
}
