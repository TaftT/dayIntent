import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Modal } from '../shared/Modal.jsx'
import { SearchResultItem } from './SearchResultItem.jsx'
import { useSearch } from '../../hooks/useSearch.js'
import { useAppStore } from '../../store/useAppStore.js'
import { useEntityStore } from '../../store/useEntityStore.js'
import { formatDayHeading } from '../../utils/dateUtils.js'

const plain = (html) =>
  (html ?? '')
    .replace(/<\/(p|div|li|h\d)>|<br\s*\/?>/gi, ' ')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim()

// A short excerpt centred on the first match.
function snippet(text, q) {
  const at = text.toLowerCase().indexOf(q)
  const start = Math.max(0, at - 30)
  return (start > 0 ? '…' : '') + text.slice(start, start + 90) + (start + 90 < text.length ? '…' : '')
}

export function SearchModal() {
  const closeModal = useAppStore((s) => s.closeModal)
  const [query, setQuery] = useState('')
  const results = useSearch(query)
  const navigate = useNavigate()
  const allJournals = useEntityStore((s) => s.allJournals)
  const setJournalFocusDate = useAppStore((s) => s.setJournalFocusDate)

  const journalResults = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return []
    return allJournals
      .map((j) => ({ date: j.date, text: plain(j.content) }))
      .filter((j) => j.text.toLowerCase().includes(q))
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 20)
      .map((j) => ({ ...j, excerpt: snippet(j.text, q) }))
  }, [allJournals, query])

  const openJournal = (date) => {
    setJournalFocusDate(date)
    closeModal()
    navigate('/journal')
  }

  return (
    <Modal title="Search" onClose={closeModal}>
      <input
        type="text"
        className="title-input"
        placeholder="Search items, notes and journal…"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        autoFocus
      />
      <div className="search-results">
        {results.map((item) => (
          <SearchResultItem key={item.id} item={item} />
        ))}
        {journalResults.map((j) => (
          <button key={j.date} className="search-result-item" onClick={() => openJournal(j.date)}>
            <span className="search-result-title">{j.excerpt}</span>
            <span className="badge">Journal · {formatDayHeading(j.date)}</span>
          </button>
        ))}
        {query.trim() && results.length === 0 && journalResults.length === 0 && <div className="empty-state">No matches</div>}
      </div>
    </Modal>
  )
}
