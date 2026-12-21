import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { RichTextEditor } from '../shared/RichTextEditor.jsx'
import { SleepScheduleControl } from './SleepScheduleControl.jsx'
import { MoodTally } from './MoodTally.jsx'
import { ScreenTimeControl } from './ScreenTimeControl.jsx'
import { DayItemNotes } from './DayItemNotes.jsx'
import { useJournal } from '../../hooks/useJournal.js'
import { useAppStore } from '../../store/useAppStore.js'
import { formatDayHeading } from '../../utils/dateUtils.js'

export function JournalPanel({ date }) {
  const { journal, save, saveScreenTime } = useJournal(date)
  const toggleJournal = useAppStore((s) => s.toggleJournal)
  const [content, setContent] = useState(journal?.content ?? '')
  const saveTimeout = useRef(null)

  const lastTyped = useRef(null) // latest HTML typed here, so our own save echoing back is ignored
  const pending = useRef(false) // typed since the last save started

  // A reset to the stored text moves the caret to the end, so only do it when
  // the day changes or the text changed elsewhere — never for our own saves
  // or while there are unsaved edits.
  useEffect(() => {
    lastTyped.current = null
    pending.current = false
  }, [date])

  useEffect(() => {
    if (pending.current) return
    const stored = journal?.content ?? ''
    if (lastTyped.current !== null && stored === lastTyped.current) return
    lastTyped.current = null
    setContent(stored)
  }, [date, journal?.content])

  const handleChange = (html) => {
    setContent(html)
    lastTyped.current = html
    pending.current = true
    clearTimeout(saveTimeout.current)
    saveTimeout.current = setTimeout(async () => {
      pending.current = false
      await save(html)
    }, 500)
  }

  // When the on-screen keyboard opens, fit the panel to the part of the screen
  // that's still visible. Otherwise the scroll area extends under the keyboard
  // and the text box can't be scrolled up out from behind it.
  const [viewport, setViewport] = useState(null)
  useEffect(() => {
    const vv = window.visualViewport
    if (!vv) return
    const update = () => {
      // Only override when the keyboard is actually shrinking the view.
      const shrunk = window.innerHeight - vv.height > 80
      setViewport(shrunk ? { top: vv.offsetTop, height: vv.height } : null)
    }
    update()
    vv.addEventListener('resize', update)
    vv.addEventListener('scroll', update)
    return () => {
      vv.removeEventListener('resize', update)
      vv.removeEventListener('scroll', update)
    }
  }, [])

  // Sit below the top bar (with the date and its arrows) so the day can be
  // changed without closing the journal.
  const panelRef = useRef(null)
  const [barBottom, setBarBottom] = useState(0)
  const [navHeight, setNavHeight] = useState(0)
  useLayoutEffect(() => {
    const measure = () => {
      const bar = panelRef.current?.parentElement?.querySelector('.top-bar')
      setBarBottom(bar ? Math.max(0, Math.round(bar.getBoundingClientRect().bottom)) : 0)
      // On a phone the bottom nav stays reachable; on desktop it is a side bar and nothing sits below.
      const nav = document.querySelector('.bottom-nav')
      const r = nav?.getBoundingClientRect()
      setNavHeight(r && r.width > r.height ? Math.max(0, Math.round(window.innerHeight - r.top)) : 0)
    }
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [])

  const top = Math.max(viewport?.top ?? 0, barBottom)
  const style = viewport
    ? { top, bottom: 'auto', height: viewport.height - (top - viewport.top) }
    : { top, bottom: navHeight }

  return (
    <div className="journal-panel" ref={panelRef} style={style}>
      <div className="journal-panel-header">
        <div className="journal-panel-title">
          <button className="icon-button journal-back" onClick={toggleJournal} aria-label="Back to the day">
            ‹
          </button>
          <h3>Journal — {formatDayHeading(date)}</h3>
        </div>
        <button className="icon-button" onClick={toggleJournal} aria-label="Close journal">
          ✕
        </button>
      </div>
      <div className="journal-panel-scroll">
        <MoodTally date={date} journal={journal} />
        <ScreenTimeControl minutes={journal?.screenTimeMinutes ?? null} onChange={saveScreenTime} />
        <SleepScheduleControl date={date} />
        <DayItemNotes date={date} />
        <RichTextEditor value={content} onChange={handleChange} className="journal-editor" />
      </div>
    </div>
  )
}
