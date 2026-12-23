// "What the AI should know": a short piece of text about the person's goals and
// preferences, sent with every AI request. Kept on this device (localStorage)
// and, when signed in with sync unlocked, synced encrypted to their other
// devices by src/sync/syncEngine.js. This module holds no Firebase code so
// both the store and the sync engine can use it without an import cycle.
const KEY = 'dayintent.aiProfile'
export const MAX_PROFILE = 1000

const listeners = new Set()

/** @returns {{text: string, updatedAt: string|null}} */
export function getAiProfile() {
  try {
    const v = JSON.parse(localStorage.getItem(KEY))
    if (v && typeof v.text === 'string') return { text: v.text.slice(0, MAX_PROFILE), updatedAt: typeof v.updatedAt === 'string' ? v.updatedAt : null }
  } catch {
    /* nothing saved yet */
  }
  return { text: '', updatedAt: null }
}

/** Saves the text. `updatedAt` is given when it came from the cloud so the timestamp is kept as is. */
export function setAiProfile(text, { updatedAt = new Date().toISOString() } = {}) {
  const profile = { text: String(text ?? '').slice(0, MAX_PROFILE), updatedAt }
  try {
    localStorage.setItem(KEY, JSON.stringify(profile))
  } catch {
    /* private mode: it just will not persist */
  }
  for (const fn of listeners) fn(profile)
  return profile
}

/** Forgets it on this device (sign-out): it belongs to the account, not the browser. */
export function clearAiProfile() {
  try {
    localStorage.removeItem(KEY)
  } catch {
    /* nothing to clear */
  }
  for (const fn of listeners) fn({ text: '', updatedAt: null })
}

export function subscribeAiProfile(fn) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}
