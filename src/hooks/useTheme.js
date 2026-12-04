import { useCallback, useEffect, useState } from 'react'
import { effectiveTheme, setTheme, applyTheme, getSavedTheme } from '../utils/theme.js'

/** Current theme ('light'|'dark') plus a toggle that flips it and remembers the choice. */
export function useTheme() {
  const [theme, setThemeState] = useState(effectiveTheme)

  // While nothing is saved, follow the system if it changes.
  useEffect(() => {
    const mql = window.matchMedia('(prefers-color-scheme: dark)')
    const onChange = () => {
      if (getSavedTheme()) return
      applyTheme(null)
      setThemeState(effectiveTheme())
    }
    // Another control (e.g. the Profile page) changed the theme.
    const onTheme = () => setThemeState(effectiveTheme())
    mql.addEventListener('change', onChange)
    window.addEventListener('dayintent:theme', onTheme)
    return () => {
      mql.removeEventListener('change', onChange)
      window.removeEventListener('dayintent:theme', onTheme)
    }
  }, [])

  const toggle = useCallback(() => {
    const next = effectiveTheme() === 'dark' ? 'light' : 'dark'
    setTheme(next)
    setThemeState(next)
  }, [])

  return { theme, toggle }
}
