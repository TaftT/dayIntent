// State for the AI planner: the proposal currently on screen (loading, ready or
// failed), the keep/drop/edit state of each change, and the result of the last
// Apply so it can be undone. Nothing here is saved to the database; a proposal
// only becomes data when applyProposal writes it.
import { create } from 'zustand'
import { buildAiContext } from '../ai/buildAiContext.js'
import { validateProposal } from '../ai/validateProposal.js'
import { applyProposal } from '../ai/applyProposal.js'
import { requestProposal, AiError } from '../ai/aiClient.js'
import { DEFAULT_WORK_START, DEFAULT_WORK_END } from '../ai/limits.js'
import { useEntityStore } from './useEntityStore.js'
import { useAuthStore } from './useAuthStore.js'
import { useWeatherStore } from './useWeatherStore.js'
import { weatherHoursForDay } from '../weather/dayHours.js'
import { getAiProfile, setAiProfile, subscribeAiProfile } from '../ai/aiProfile.js'
import { pushAiProfile } from '../sync/syncEngine.js'
import { todayStr, timeStrToMinutes } from '../utils/dateUtils.js'

const CONSENT_KEY = 'dayintent.aiConsent'
// Bumped when what is sent changes (v2: task notes; v3: calendar items and the saved "what the AI should know" text; v4: the weather forecast; v5: a day's items and their statuses, for summaries), so everyone sees the new notice once.
const CONSENT_VERSION = '5'
const HOURS_KEY = 'dayintent.aiWorkHours'

const read = (key) => {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}
const write = (key, value) => {
  try {
    if (value == null) localStorage.removeItem(key)
    else localStorage.setItem(key, value)
  } catch {
    /* private mode: the choice just will not persist */
  }
}

function readHours() {
  try {
    const v = JSON.parse(read(HOURS_KEY))
    if (/^\d\d:\d\d$/.test(v?.start) && /^\d\d:\d\d$/.test(v?.end) && v.start < v.end) return v
  } catch {
    /* fall through */
  }
  return { start: DEFAULT_WORK_START, end: DEFAULT_WORK_END }
}

const toMinuteRange = (b) => ({ start: timeStrToMinutes(b.start), end: b.end === '24:00' ? 1440 : timeStrToMinutes(b.end) })

let runToken = 0

const idle = { status: 'idle', error: null, proposal: null, request: null, applied: null }

export const useAiStore = create((set, get) => ({
  ...idle,
  consented: read(CONSENT_KEY) === CONSENT_VERSION,
  workHours: readHours(),
  profile: getAiProfile(),

  acceptConsent: () => {
    write(CONSENT_KEY, CONSENT_VERSION)
    set({ consented: true })
  },
  /**
   * Saves "what the AI should know" on this device and pushes it to the cloud (a no-op unless sync is unlocked).
   * Called when the box loses focus and on Send, not on every keystroke.
   */
  saveProfile: async (text) => {
    const clean = String(text ?? '').trim()
    if (clean === get().profile.text.trim()) return
    const saved = setAiProfile(clean)
    await pushAiProfile(saved).catch(() => {})
  },
  setWorkHours: (start, end) => {
    if (!start || !end || start >= end) return false
    write(HOURS_KEY, JSON.stringify({ start, end }))
    set({ workHours: { start, end } })
    return true
  },

  /**
   * Asks the AI for a proposal.
   * @param {{type: 'assist'|'plan_day'|'clean_backlog'|'breakdown', date?: string, taskId?: string, instruction?: string}} request
   */
  run: async (request) => {
    const token = ++runToken
    const { start: workStart, end: workEnd } = get().workHours
    set({ ...idle, status: 'loading', request })
    try {
      const { items, allInstances, categories, groups } = useEntityStore.getState()
      const auth = useAuthStore.getState()
      if (!auth.user) throw new AiError('Sign in to use AI planning.', 'unauthenticated')
      const now = new Date()
      const today = todayStr()
      const full = { ...request, workStart, workEnd, nowMinutes: now.getHours() * 60 + now.getMinutes() }
      // With weather on, make sure the forecast is current. Never fails the request.
      const home = useWeatherStore.getState().settings.location
      await useWeatherStore.getState().ensureFresh(home)
      const { settings, forecasts, history } = useWeatherStore.getState()
      const built = buildAiContext(full, {
        weatherFor: settings.enabled ? (date) => weatherHoursForDay(date, { home, forecasts, history }) : null,
        items,
        instances: allInstances,
        categories,
        groups,
        today,
        hideSynced: auth.needsUnlock,
        // Synced data stays hidden until sync is unlocked, and that includes this text.
        profile: auth.needsUnlock ? '' : getAiProfile().text,
      })
      if (built.error) throw new AiError(built.error, 'invalid')
      const { payload, idMap, groupMap, instanceMap } = built
      const raw = await requestProposal(payload)
      if (token !== runToken) return
      const proposal = validateProposal(raw, {
        type: request.type,
        idMap,
        groupMap,
        date: request.date,
        workStart,
        workEnd,
        today,
        categories,
        windowStart: request.windowStart,
        windowEnd: request.windowEnd,
        focusDate: payload.focusDate,
        scheduled: Object.fromEntries(
          (payload.scheduled ?? []).map((s) => [s.id, { ...instanceMap[s.id], date: s.date, time: s.time, minutes: s.minutes }]),
        ),
        busyByDate: Object.fromEntries((payload.days ?? []).map((d) => [d.date, d.busy.map(toMinuteRange)])),
        busy: (payload.busy ?? []).map(toMinuteRange),
        nowMinutes: payload.nowMinutes ?? null,
        durations: Object.fromEntries(items.map((i) => [i.id, i.durationMinutes])),
        parentId: request.taskId,
      })
      set({ status: 'ready', proposal, request: { ...request, parentId: request.taskId } })
    } catch (e) {
      if (token !== runToken) return
      set({ status: 'error', error: e instanceof AiError ? e.message : 'The AI request failed. Try again.' })
    }
  },

  toggleChange: (key) =>
    set((s) =>
      s.proposal ? { proposal: { ...s.proposal, changes: s.proposal.changes.map((c) => (c.key === key ? { ...c, kept: !c.kept } : c)) } } : s,
    ),
  updateChange: (key, patch) =>
    set((s) =>
      s.proposal ? { proposal: { ...s.proposal, changes: s.proposal.changes.map((c) => (c.key === key ? { ...c, ...patch } : c)) } } : s,
    ),

  /** Throws the proposal (or a failure message) away without changing anything. */
  discard: () => {
    runToken += 1
    set({ ...idle })
  },

  apply: async () => {
    const { proposal, request } = get()
    if (!proposal) return
    set({ status: 'applying' })
    try {
      const result = await applyProposal(proposal, { parentId: request?.parentId })
      set({
        ...idle,
        applied: { applied: result.applied, skipped: result.skipped, undo: result.undo },
      })
    } catch {
      set({ status: 'error', error: 'Some changes could not be applied. Nothing more was changed; you can undo from the history or try again.' })
    }
  },

  undoApplied: async () => {
    const a = get().applied
    if (!a) return
    set({ applied: null })
    await a.undo()
  },
  dismissApplied: () => set({ applied: null }),

  /** Called on sign-out so nothing from one account lingers for the next. */
  reset: () => {
    runToken += 1
    set({ ...idle })
  },
}))

// A pull from another device (or sign-out) changes the saved text: keep the screen in step.
subscribeAiProfile((profile) => useAiStore.setState({ profile }))
