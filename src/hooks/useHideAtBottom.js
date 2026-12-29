import { useState } from 'react'

const SLACK_PX = 8

// The floating + and AI buttons would sit on top of the last rows' checkboxes,
// so they step aside once the page's list is scrolled to its end. A list too
// short to scroll keeps them. Put the handler on any ancestor as
// onScrollCapture; only the element with `scrollerClass` counts.
export function useHideAtBottom(scrollerClass) {
  const [atBottom, setAtBottom] = useState(false)
  const onScrollCapture = (e) => {
    const el = e.target
    if (!el.classList?.contains(scrollerClass)) return
    const scrollable = el.scrollHeight - el.clientHeight
    setAtBottom(scrollable > SLACK_PX && el.scrollTop >= scrollable - SLACK_PX)
  }
  return [atBottom, onScrollCapture]
}
