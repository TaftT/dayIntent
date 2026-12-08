import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { sanitizeHtml } from '../../utils/sanitizeHtml.js'
import { usePaneNavigate } from '../../hooks/usePane.jsx'
import { endOfMonth, startOfMonth, addMonths, format } from 'date-fns'
import { TopBar } from '../layout/TopBar.jsx'
import { KebabMenu } from '../shared/KebabMenu.jsx'
import { EntryEditor } from './EntryEditor.jsx'
import { ToggleButton } from '../shared/ToggleButton.jsx'
import { useAppStore } from '../../store/useAppStore.js'
import { useEntityStore } from '../../store/useEntityStore.js'
import { isRichTextEmpty } from '../../utils/richText.js'
import { formatScore, hasTally, readTally, sideLogged, sideScore } from '../../utils/moodTally.js'
import { hasPrintableContent, printJournal } from '../../utils/journalPrint.js'
import { formatDayHeading, fromDateStr, toDateStr, todayStr } from '../../utils/dateUtils.js'

const isBlank = (html) => (html ?? '').replace(/<[^>]*>|&nbsp;/g, '').trim() === ''

const monthRangeOf = (date) => ({ from: toDateStr(startOfMonth(date)), to: toDateStr(endOfMonth(date)) })

// Read-through of past journal entries: oldest at the top, newest at the
// bottom, and the page opens scrolled to the newest. Defaults to the current
// month; the range can be stepped by month or set to any custom dates.
export function JournalViewPage() {
  const allJournals = useEntityStore((s) => s.allJournals)
  const allInstances = useEntityStore((s) => s.allInstances)
  const items = useEntityStore((s) => s.itemsWithHistory)
  const [range, setRange] = useState(() => monthRangeOf(new Date()))
  const [showHidden, setShowHidden] = useState(false)
  const saveJournalForDate = useEntityStore((s) => s.saveJournalForDate)
  const scrollRef = useRef(null)
  const navigate = usePaneNavigate()
  const openModal = useAppStore((s) => s.openModal)
  const setExcluded = useEntityStore((s) => s.setInstanceJournalExcluded)
  // Editing a day's journal text happens in the day view's journal panel.
  const editDay = (date) => {
    useAppStore.setState({ journalOpen: true })
    navigate(`/day/${date}`)
  }

  // Item notes the user hasn't toggled out of the journal, keyed by date.
  const notesByDate = useMemo(() => {
    const map = new Map()
    for (const inst of allInstances) {
      if (inst.journalExcluded || isRichTextEmpty(inst.notes)) continue
      if (inst.date < range.from || inst.date > range.to) continue
      const item = items.find((i) => i.id === inst.itemId)
      if (!item) continue
      map.set(inst.date, [
        ...(map.get(inst.date) ?? []),
        { id: inst.id, itemId: item.id, date: inst.date, title: item.title, notes: inst.notes },
      ])
    }
    return map
  }, [allInstances, items, range])

  const entries = useMemo(() => {
    const byDate = new Map(allJournals.map((j) => [j.date, j]))
    const dates = new Set([...byDate.keys(), ...notesByDate.keys()])
    const today = todayStr()
    // Today is always listed (when in range) so there's somewhere to write it.
    return [...dates, ...(today >= range.from && today <= range.to ? [today] : [])]
      .filter((d, i, all) => all.indexOf(d) === i)
      .filter((d) => d >= range.from && d <= range.to)
      .map((d) => ({ ...(byDate.get(d) ?? { date: d }), itemNotes: notesByDate.get(d) ?? [] }))
      .filter((j) => j.date === today || !isBlank(j.content) || hasTally(j) || j.mood || j.spouseMood || j.itemNotes.length > 0)
      .filter((j) => j.date === today || showHidden || !j.hiddenFromView)
      .sort((a, b) => a.date.localeCompare(b.date))
  }, [allJournals, notesByDate, range, showHidden])

  const printable = useMemo(() => entries.filter(hasPrintableContent), [entries])

  // Arriving from search: show that day's month, then scroll to and flash it.
  const focusDate = useAppStore((s) => s.journalFocusDate)
  const setFocusDate = useAppStore((s) => s.setJournalFocusDate)
  useLayoutEffect(() => {
    if (focusDate && (focusDate < range.from || focusDate > range.to)) {
      setRange(monthRangeOf(fromDateStr(focusDate)))
    }
  }, [focusDate, range])

  // Search sent us to a specific day: scroll to it and flash it.
  useLayoutEffect(() => {
    const el = scrollRef.current
    const target = focusDate && el?.querySelector(`[data-date="${focusDate}"]`)
    if (!target) return
    target.scrollIntoView({ block: 'start' })
    target.classList.add('highlight-flash')
    const t = setTimeout(() => {
      target.classList.remove('highlight-flash')
      setFocusDate(null)
    }, 3000)
    return () => clearTimeout(t)
  }, [focusDate, entries, setFocusDate])

  // Land on the newest entry whenever the page opens or the range changes
  // (not while a search jump is in progress, and not when it finishes).
  useLayoutEffect(() => {
    const el = scrollRef.current
    if (!el || useAppStore.getState().journalFocusDate) return
    // Show the newest entry's end (the spare space below it is for the keyboard).
    const last = el.querySelector('.journal-view-entry:last-of-type')
    if (last) last.scrollIntoView({ block: 'end' })
    else el.scrollTop = el.scrollHeight
  }, [range, entries.length])

  // Keep the line being typed above the on-screen keyboard. The keyboard
  // shrinks the *visual* viewport (not the page), so after it opens — or after
  // returning from a screen lock — nudge the scroll area until the caret is in
  // the visible part, with some of the text below it showing too.
  useEffect(() => {
    const vv = window.visualViewport
    let frame = 0
    const reveal = () => {
      const el = scrollRef.current
      const active = document.activeElement
      if (!el || !active || !el.contains(active) || !active.isContentEditable) return
      const sel = window.getSelection()
      let rect = null
      if (sel && sel.rangeCount) {
        const range = sel.getRangeAt(0)
        rect = range.getClientRects()[0] ?? null
        if (!rect || (rect.height === 0 && rect.width === 0)) {
          const node = range.startContainer.nodeType === 1 ? range.startContainer : range.startContainer.parentElement
          rect = node?.getBoundingClientRect?.() ?? null
        }
      }
      if (!rect) rect = active.getBoundingClientRect()
      const viewTop = vv ? vv.offsetTop : 0
      const viewHeight = vv ? vv.height : window.innerHeight
      // Only act when the keyboard is really covering part of the screen.
      if (window.innerHeight - viewHeight < 80) return
      const margin = Math.min(120, viewHeight * 0.2)
      const limit = viewTop + viewHeight - margin
      if (rect.bottom > limit) el.scrollTop += rect.bottom - limit
      else if (rect.top < viewTop + 60) el.scrollTop -= viewTop + 60 - rect.top
    }
    const schedule = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(reveal)
    }
    // The keyboard animates in after focus / unlock, so check again once it has.
    const later = () => {
      schedule()
      setTimeout(schedule, 300)
      setTimeout(schedule, 700)
    }
    vv?.addEventListener('resize', later)
    vv?.addEventListener('scroll', schedule)
    document.addEventListener('selectionchange', schedule)
    document.addEventListener('focusin', later)
    document.addEventListener('visibilitychange', later)
    window.addEventListener('focus', later)
    return () => {
      cancelAnimationFrame(frame)
      vv?.removeEventListener('resize', later)
      vv?.removeEventListener('scroll', schedule)
      document.removeEventListener('selectionchange', schedule)
      document.removeEventListener('focusin', later)
      document.removeEventListener('visibilitychange', later)
      window.removeEventListener('focus', later)
    }
  }, [])

  const stepMonth = (n) => setRange(monthRangeOf(addMonths(fromDateStr(range.from), n)))
  const thisMonth = monthRangeOf(new Date())
  const isThisMonth = range.from === thisMonth.from && range.to === thisMonth.to
  const label = format(fromDateStr(range.from), 'MMMM yyyy')
  const isFullMonth = range.from === toDateStr(startOfMonth(fromDateStr(range.from))) && range.to === toDateStr(endOfMonth(fromDateStr(range.from)))

  return (
    <div className="stats-page">
      <TopBar />
      <div className="journal-view-controls">
        <div className="stats-range-nav">
          <button type="button" className="stats-range-arrow" onClick={() => stepMonth(-1)} aria-label="Previous month">
            ‹
          </button>
          <span className="stats-range-label">{isFullMonth ? label : 'Custom range'}</span>
          <button
            type="button"
            className="stats-range-arrow"
            onClick={() => stepMonth(1)}
            disabled={range.from.slice(0, 7) >= todayStr().slice(0, 7)}
            aria-label="Next month"
          >
            ›
          </button>
          {!isThisMonth && (
            <button type="button" className="stats-range-preset" onClick={() => setRange(monthRangeOf(new Date()))}>
              This month
            </button>
          )}
        </div>
        <ToggleButton pressed={showHidden} onChange={setShowHidden}>
          Show hidden entries
        </ToggleButton>
        {/* Prints what's listed below minus blank entries (e.g. today's empty
            editor slot); hidden ones only when "Show hidden" is on. */}
        <button
          type="button"
          className="stats-range-preset"
          disabled={!printable.length}
          onClick={() => printJournal(printable, range)}
          title="Print or save as a PDF (letter size, two columns)"
        >
          Print
        </button>
        <div className="stats-range-dates">
          <label>
            From
            <input type="date" value={range.from} max={range.to} onChange={(e) => e.target.value && setRange({ ...range, from: e.target.value })} />
          </label>
          <label>
            To
            <input type="date" value={range.to} min={range.from} onChange={(e) => e.target.value && setRange({ ...range, to: e.target.value })} />
          </label>
        </div>
      </div>
      <div className="stats-page-content journal-view-scroll" ref={scrollRef}>
        {entries.length === 0 ? (
          <p className="journal-view-empty">No journal entries in this range.</p>
        ) : (
          entries.map((j) => (
            <article key={j.date} data-date={j.date} className={`journal-view-entry ${j.hiddenFromView ? 'hidden-entry' : ''}`}>
              <header className="journal-view-entry-header">
                <a
                  href={`/day/${j.date}`}
                  onClick={(e) => {
                    e.preventDefault()
                    navigate(`/day/${j.date}`)
                  }}
                >
                  {formatDayHeading(j.date)}
                </a>
                <span className="journal-view-moods">
                  {[
                    ['Me', readTally(j).me],
                    ['Others', readTally(j).others],
                  ]
                    .filter(([, side]) => sideLogged(side))
                    .map(([label, side], i) => {
                      const score = sideScore(side)
                      return (
                        <span key={label}>
                          {i > 0 ? ' · ' : ''}
                          {label}{' '}
                          <span className={score > 0 ? 'mood-positive' : score < 0 ? 'mood-negative' : ''}>
                            {formatScore(score)}
                          </span>
                        </span>
                      )
                    })}
                  {j.mood || j.spouseMood ? ` ${j.mood ?? ''}${j.spouseMood ?? ''}` : ''}
                </span>
                <KebabMenu
                  label={`Actions for ${formatDayHeading(j.date)}`}
                  actions={[
                    { label: 'Edit', onClick: () => editDay(j.date) },
                    // Today always stays, since it's where you write.
                    ...(j.date === todayStr()
                      ? []
                      : [
                          {
                            label: j.hiddenFromView ? 'Unhide from journal' : 'Hide from journal',
                            onClick: () => saveJournalForDate(j.date, { hiddenFromView: !j.hiddenFromView }),
                          },
                        ]),
                  ]}
                />
              </header>
              {j.date === todayStr() ? (
                <EntryEditor date={j.date} placeholder="Write today's journal…" />
              ) : (
                !isBlank(j.content) && (
                  <div className="journal-view-entry-body" dangerouslySetInnerHTML={{ __html: sanitizeHtml(j.content) }} />
                )
              )}
              {j.itemNotes.map((n) => (
                <div key={n.id} className="day-item-note">
                  <div className="day-item-note-header">
                    <div className="day-item-note-title">{n.title}</div>
                    <KebabMenu
                      label={`Actions for ${n.title}`}
                      actions={[
                        { label: 'Edit', onClick: () => openModal('itemDetail', { itemId: n.itemId, instanceId: n.id, date: n.date }) },
                        { label: 'Hide from journal', onClick: () => setExcluded(n.id, true) },
                      ]}
                    />
                  </div>
                  <div className="day-item-note-body" dangerouslySetInnerHTML={{ __html: sanitizeHtml(n.notes) }} />
                </div>
              ))}
            </article>
          ))
        )}
      </div>
    </div>
  )
}
