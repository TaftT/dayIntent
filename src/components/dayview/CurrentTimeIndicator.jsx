import { useEffect, useState } from 'react'
import { PX_PER_MIN } from './gridConstants.js'

// `pxPerMin` is the grid's vertical scale; the week view's is smaller than the day view's.
export function CurrentTimeIndicator({ pxPerMin = PX_PER_MIN }) {
  const [minutes, setMinutes] = useState(() => nowMinutes())

  useEffect(() => {
    const id = setInterval(() => setMinutes(nowMinutes()), 60_000)
    return () => clearInterval(id)
  }, [])

  return <div className="current-time-indicator" style={{ top: minutes * pxPerMin }} />
}

function nowMinutes() {
  const now = new Date()
  return now.getHours() * 60 + now.getMinutes()
}
