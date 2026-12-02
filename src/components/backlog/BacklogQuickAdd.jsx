import { useState } from 'react'
import { useEntityStore } from '../../store/useEntityStore.js'
import { useAppStore } from '../../store/useAppStore.js'

const DEFAULT_DURATION_MINUTES = 30

// Type a task and press Enter — it lands at the top of the list (highest
// priority), where it can be dragged down if it isn't.
export function BacklogQuickAdd() {
  const createItem = useEntityStore((s) => s.createItem)
  const setBacklogFilters = useAppStore((s) => s.setBacklogFilters)
  const [title, setTitle] = useState('')
  const [error, setError] = useState('')

  // Typing doubles as a search of the list (same filter as the Search box), so
  // you can see whether the task is already there before adding a duplicate.
  const update = (value) => {
    setTitle(value)
    setBacklogFilters({ searchText: value })
  }

  const clear = () => {
    setTitle('')
    setError('')
    setBacklogFilters({ searchText: '' })
  }

  const submit = async (e) => {
    e.preventDefault()
    const trimmed = title.trim()
    if (!trimmed) return
    setTitle('')
    setError('')
    setBacklogFilters({ searchText: '' })
    try {
      await createItem({
        title: trimmed,
        durationMinutes: DEFAULT_DURATION_MINUTES,
        categoryId: null,
        isAllDay: false,
        isUnscheduled: true,
      })
    } catch (err) {
      update(trimmed)
      setError(err instanceof Error ? err.message : 'Could not add that task')
    }
  }

  return (
    <form className="backlog-quick-add" onSubmit={submit}>
      <div className="backlog-quick-add-field">
        <input
          type="text"
          value={title}
          onChange={(e) => update(e.target.value)}
          // Bring the field to the top of the page so the filters above it
          // scroll away and the list is what's left beside the keyboard.
          onFocus={(e) => {
            const field = e.currentTarget
            setTimeout(() => field.scrollIntoView({ block: 'start', behavior: 'smooth' }), 150)
          }}
          placeholder="Add a task… (type to search)"
          aria-label="Add a task"
        />
        {title && (
          <button type="button" className="backlog-quick-add-clear" onClick={clear} aria-label="Clear" title="Clear">
            ✕
          </button>
        )}
      </div>
      {error && <span className="form-error">{error}</span>}
    </form>
  )
}
