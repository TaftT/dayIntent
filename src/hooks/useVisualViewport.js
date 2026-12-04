import { useEffect } from 'react'

// Mobile keyboards shrink the *visual* viewport but often not the layout one,
// so a bottom sheet sized in vh/dvh ends up hidden behind the keyboard or
// leaves a gap above it. While a modal is open this mirrors the visual
// viewport into CSS variables (--vv-height, --vv-top) and flags
// <html data-keyboard> while the keyboard looks open, so the sheet can fill
// exactly the space that's actually visible.
let users = 0

function sync() {
  const vv = window.visualViewport
  const root = document.documentElement
  if (!vv) return
  root.style.setProperty('--vv-height', `${Math.round(vv.height)}px`)
  root.style.setProperty('--vv-top', `${Math.round(vv.offsetTop)}px`)
  const keyboardOpen = window.innerHeight - vv.height > 120
  if (keyboardOpen) root.setAttribute('data-keyboard', '')
  else root.removeAttribute('data-keyboard')
}

export function useVisualViewport() {
  useEffect(() => {
    const vv = window.visualViewport
    if (!vv) return undefined
    users++
    sync()
    vv.addEventListener('resize', sync)
    vv.addEventListener('scroll', sync)
    return () => {
      vv.removeEventListener('resize', sync)
      vv.removeEventListener('scroll', sync)
      users--
      if (users === 0) {
        const root = document.documentElement
        root.style.removeProperty('--vv-height')
        root.style.removeProperty('--vv-top')
        root.removeAttribute('data-keyboard')
      }
    }
  }, [])
}
