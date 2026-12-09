import { useSyncExternalStore } from 'react'

// One shared once-a-second check (not a timer per block) that bumps the
// snapshot when the wall-clock minute changes, so anything that depends on
// "has this ended yet?" re-renders the moment the minute rolls over.
const listeners = new Set()
let timer = null

function subscribe(fn) {
  listeners.add(fn)
  if (!timer) timer = setInterval(() => listeners.forEach((l) => l()), 1000)
  return () => {
    listeners.delete(fn)
    if (listeners.size === 0) {
      clearInterval(timer)
      timer = null
    }
  }
}

const snapshot = () => Math.floor(Date.now() / 60000)

/** Re-renders the caller each time the clock's minute changes. */
export function useMinuteTick() {
  return useSyncExternalStore(subscribe, snapshot)
}
