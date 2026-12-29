// The person's saved prompts and recently sent ones. Kept on this device only,
// separately for each account so one never sees another's.
export const MAX_HISTORY = 30
export const MAX_SAVED = 20

const keyFor = (uid) => `dayintent.aiPrompts.${uid}`
const strings = (list, max) => (Array.isArray(list) ? list.filter((s) => typeof s === 'string' && s.trim()).slice(0, max) : [])

export function loadPrompts(uid) {
  try {
    const v = JSON.parse(localStorage.getItem(keyFor(uid)))
    return { saved: strings(v?.saved, MAX_SAVED), history: strings(v?.history, MAX_HISTORY) }
  } catch {
    return { saved: [], history: [] }
  }
}

function store(uid, prompts) {
  try {
    localStorage.setItem(keyFor(uid), JSON.stringify(prompts))
  } catch {
    /* private mode: it just will not persist */
  }
  return prompts
}

/** Newest first; sending the same prompt again moves it to the top. */
function addTo(list, text, max) {
  const clean = String(text ?? '').trim()
  return clean ? [clean, ...list.filter((s) => s !== clean)].slice(0, max) : list
}

export const recordPrompt = (uid, text) => {
  const p = loadPrompts(uid)
  return store(uid, { ...p, history: addTo(p.history, text, MAX_HISTORY) })
}
export const savePrompt = (uid, text) => {
  const p = loadPrompts(uid)
  return store(uid, { ...p, saved: addTo(p.saved, text, MAX_SAVED) })
}
export const removeSavedPrompt = (uid, text) => {
  const p = loadPrompts(uid)
  return store(uid, { ...p, saved: p.saved.filter((s) => s !== text) })
}
export const clearPromptHistory = (uid) => store(uid, { ...loadPrompts(uid), history: [] })
