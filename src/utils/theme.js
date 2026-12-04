// Light/dark theme. The choice lives on this device only (localStorage);
// with nothing chosen the app follows the system setting. The choice is applied
// as data-theme on <html> — see variables.css — and an inline script in
// index.html applies it before first paint so there's no flash.

const KEY = 'dayintent.theme'

/** @returns {'light'|'dark'|null} the saved choice, or null to follow the system */
export function getSavedTheme() {
  try {
    const v = localStorage.getItem(KEY)
    return v === 'light' || v === 'dark' ? v : null
  } catch {
    return null
  }
}

export function systemPrefersDark() {
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false
}

/** The theme actually showing right now. */
export function effectiveTheme() {
  return getSavedTheme() ?? (systemPrefersDark() ? 'dark' : 'light')
}

/** Applies a choice ('light' | 'dark' | null for system) to the page. */
export function applyTheme(theme) {
  const root = document.documentElement
  if (theme) root.setAttribute('data-theme', theme)
  else root.removeAttribute('data-theme')
  const shown = theme ?? (systemPrefersDark() ? 'dark' : 'light')
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', shown === 'dark' ? '#0f1116' : '#f6f7fb')
}

export function setTheme(theme) {
  try {
    if (theme) localStorage.setItem(KEY, theme)
    else localStorage.removeItem(KEY)
  } catch {
    // storage unavailable: the choice just won't persist
  }
  applyTheme(theme)
  window.dispatchEvent(new Event('dayintent:theme'))
}
