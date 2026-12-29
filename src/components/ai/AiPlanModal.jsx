import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Modal } from '../shared/Modal.jsx'
import { Button } from '../shared/Button.jsx'
import { useAppStore } from '../../store/useAppStore.js'
import { useAiStore } from '../../store/useAiStore.js'
import { useEntityStore } from '../../store/useEntityStore.js'
import { useAiAvailability } from './useAiAvailability.js'
import { AiDaySummary } from './AiDaySummary.jsx'
import { useAuthStore } from '../../store/useAuthStore.js'
import * as library from '../../ai/promptLibrary.js'
import { MAX_INSTRUCTION, MAX_PROFILE, ASSIST_DAYS } from '../../ai/limits.js'
import { addDaysStr, todayStr, formatShortDate } from '../../utils/dateUtils.js'

function Disclosure() {
  return (
    <div className="ai-disclosure">
      <p>
        <strong>Before you use AI planning</strong>
      </p>
      <ul>
        <li>
          When you send a request, your backlog tasks (titles, <strong>notes</strong>, categories, lengths, how long they have been
          waiting and their order) and what you type are sent to Google’s Gemini service through DayIntent’s server, along with busy
          what is on your calendar in the time window you pick (titles, notes and times, so it can re-time them), and the short
          “what the AI should know” text you write here.
        </li>
        <li><em>Summarize my day</em> sends that day’s calendar items with their status, times and notes. Your journal is not sent.</li>
        <li>If you have weather turned on, the forecast (temperatures, rain chance and conditions) is sent too, but not your location.</li>
        <li>Checklists, your journal and your account details are never sent.</li>
        <li>
          A task marked <em>Keep private from AI</em> is never sent, notes included, and the AI cannot move it. If it is on your
          calendar, only its start and end time is sent so nothing is double-booked.
        </li>
        <li>
          The AI can suggest new tasks, a new order, times, and moves for things already on your calendar. It only suggests: nothing changes until you tap Apply, and you can undo
          it.
        </li>
      </ul>
    </div>
  )
}

// Local "YYYY-MM-DDTHH:MM" for a datetime-local input.
const pad = (n) => String(n).padStart(2, '0')
const stamp = (date, h, m) => `${date}T${pad(h)}:${pad(m)}`
function nextTenMinutes(now = new Date()) {
  const total = Math.ceil((now.getHours() * 60 + now.getMinutes() + 1) / 10) * 10
  return total >= 1440 ? stamp(todayStr(), 23, 50) : stamp(todayStr(), Math.floor(total / 60), total % 60)
}
const dayEnd = (date) => stamp(date, 20, 0)
// The window a chip fills in, around the day the person is looking at (`focus`, never earlier than today).
function windowFor(kind, focus) {
  const today = todayStr()
  const startOf = (d) => (d === today ? nextTenMinutes() : stamp(d, 8, 0))
  const fit = (start, d) => ({ start, end: start < dayEnd(d) ? dayEnd(d) : stamp(d, 23, 59) })
  if (kind === 'next') {
    const d = addDaysStr(focus, 1)
    return fit(startOf(d), d)
  }
  if (kind === 'week') return { start: startOf(focus), end: dayEnd(addDaysStr(focus, 6)) }
  return fit(startOf(focus), focus)
}

function prefillsFor(focus) {
  const isToday = focus === todayStr()
  return [
    { label: isToday ? 'Plan today' : `Plan ${formatShortDate(focus)}`, window: 'day', text: 'Plan this day: schedule my highest priority tasks in the free time.' },
    { label: isToday ? 'Plan tomorrow' : 'Plan the next day', window: 'next', text: 'Plan the next day: schedule my highest priority tasks in the free time.' },
    { label: 'Plan my week', window: 'week', text: 'Spread my most important tasks across these days without overfilling any day.' },
    { label: 'Optimize this day', window: 'day', text: 'Reorder what is left of this day so the most important and demanding work comes first, keeping fixed appointments where they are.' },
    { label: 'Clean up backlog', window: null, text: 'Put my backlog in the best order, and suggest anything I should archive or merge.' },
    { label: 'Add tasks…', window: null, text: 'Create tasks for: ' },
  ]
}

/**
 * Opened with { date } from the day view or backlog (presets), or with
 * { taskId } to break one task down.
 */
export function AiPlanModal({ date = null, taskId = null }) {
  const closeModal = useAppStore((s) => s.closeModal)
  const openModal = useAppStore((s) => s.openModal)
  const navigate = useNavigate()
  const { signedIn, online } = useAiAvailability()
  const consented = useAiStore((s) => s.consented)
  const acceptConsent = useAiStore((s) => s.acceptConsent)
  const run = useAiStore((s) => s.run)
  const task = useEntityStore((s) => s.items.find((i) => i.id === taskId))
  const breakdownText = 'Break this task into small steps.'
  const [instruction, setInstruction] = useState(taskId ? breakdownText : '')
  // The day the person is looking at (the day view passes it); the backlog has none, so it means today.
  const focusDate = date && date >= todayStr() ? date : todayStr()
  const prefills = prefillsFor(focusDate)
  const initial = windowFor('day', focusDate)
  const [windowStart, setWindowStart] = useState(initial.start)
  const [windowEnd, setWindowEnd] = useState(initial.end)
  const profile = useAiStore((s) => s.profile)
  const saveProfile = useAiStore((s) => s.saveProfile)
  const [profileText, setProfileText] = useState(profile.text)
  const uid = useAuthStore((s) => s.user?.uid)
  const [prompts, setPrompts] = useState(() => library.loadPrompts(uid))
  // A summary looks back, so a future day summarizes today.
  const summaryDate = date && date < todayStr() ? date : todayStr()

  const spanDays = windowStart && windowEnd ? Math.floor((new Date(windowEnd) - new Date(windowStart)) / 86400000) + 1 : 0
  const windowError = !windowStart || !windowEnd || windowStart >= windowEnd
    ? 'The start must be before the end.'
    : spanDays > ASSIST_DAYS
      ? `Pick at most ${ASSIST_DAYS} days.`
      : ''
  // Chips replace an untouched prefill and add to anything the person typed.
  const prefill = (p) => {
    setInstruction((cur) => (!cur.trim() || prefills.some((x) => x.text === cur) ? p.text : `${cur.trim()} ${p.text}`))
    if (p.window) {
      const w = windowFor(p.window, focusDate)
      setWindowStart(w.start)
      setWindowEnd(w.end)
    }
  }

  const send = () => {
    const text = instruction.trim()
    if (!text) return
    if (taskId) {
      closeModal()
      navigate('/backlog')
      run({ type: 'breakdown', taskId, instruction: text === breakdownText ? '' : text })
      return
    }
    if (windowError) return
    saveProfile(profileText)
    library.recordPrompt(uid, text)
    closeModal()
    run({ type: 'assist', instruction: text, windowStart, windowEnd, focusDate })
  }

  const disabledReason = !online ? 'You are offline.' : null

  let body
  let footer = null
  if (!signedIn) {
    body = (
      <div className="ai-modal-body">
        <p>AI planning is for signed-in accounts. Sign in to plan your day, tidy your backlog, or break a task down.</p>
        <Button variant="primary" onClick={() => openModal('auth')}>
          Sign in
        </Button>
      </div>
    )
  } else if (!consented) {
    body = (
      <div className="ai-modal-body">
        <Disclosure />
        <Button variant="primary" onClick={acceptConsent}>
          I understand, continue
        </Button>
      </div>
    )
  } else {
    footer = (
      <Button variant="primary" disabled={Boolean(disabledReason) || !instruction.trim() || (!taskId && Boolean(windowError)) || (taskId && !task)} onClick={send}>
        Send
      </Button>
    )
    body = (
      <div className="ai-modal-body">
        {disabledReason && <p className="ai-note">{disabledReason} AI planning needs a connection.</p>}
        {!taskId && <AiDaySummary date={summaryDate} disabled={Boolean(disabledReason)} />}
        {!taskId && prompts.saved.length > 0 && (
          <div className="ai-presets" aria-label="Your saved prompts">
            {prompts.saved.map((text) => (
              <span key={text} className="ai-saved">
                <button type="button" className="ai-prefill" title={text} onClick={() => setInstruction(text)}>
                  ★ {text.length > 32 ? `${text.slice(0, 32)}…` : text}
                </button>
                <button type="button" className="ai-saved-remove" aria-label={`Remove saved prompt: ${text}`} onClick={() => setPrompts(library.removeSavedPrompt(uid, text))}>
                  ×
                </button>
              </span>
            ))}
          </div>
        )}
        {!taskId && (
          <div className="ai-presets" aria-label="Start from an example">
            {prefills.map((p) => (
              <button key={p.label} type="button" className="ai-prefill" onClick={() => prefill(p)}>
                {p.label}
              </button>
            ))}
          </div>
        )}
        <label className="ai-field">
          <span>{taskId ? `Break down “${task?.title?.slice(0, 40) ?? 'task'}”: add a hint if you like` : 'What should the AI do?'}</span>
          <textarea
            rows={taskId ? 3 : 5}
            value={instruction}
            maxLength={MAX_INSTRUCTION}
            autoFocus
            placeholder={
              taskId
                ? 'It’s a kitchen remodel, I have two weekends'
                : 'Add tasks for my trip on Friday, order everything by deadline, and schedule what fits this week'
            }
            onChange={(e) => setInstruction(e.target.value)}
          />
        </label>
        {!taskId && (
          <>
            <button
              type="button"
              className="ai-link"
              disabled={!instruction.trim() || prompts.saved.includes(instruction.trim())}
              onClick={() => setPrompts(library.savePrompt(uid, instruction))}
            >
              {prompts.saved.includes(instruction.trim()) ? '★ Saved' : '☆ Save this prompt'}
            </button>
            <div className="ai-hours">
              <label>
                <span>From</span>
                <input type="datetime-local" step="600" value={windowStart} onChange={(e) => setWindowStart(e.target.value)} />
              </label>
              <label>
                <span>To</span>
                <input type="datetime-local" step="600" value={windowEnd} onChange={(e) => setWindowEnd(e.target.value)} />
              </label>
            </div>
            {windowError && <p className="ai-note ai-error">{windowError}</p>}
            <label className="ai-field">
              <span>What the AI should know (remembered, and synced to your other devices)</span>
              <textarea
                rows={3}
                value={profileText}
                maxLength={MAX_PROFILE}
                placeholder="My goals, and anything it should always keep in mind. For example: I’m training for a 10k, mornings are for deep work, never schedule after 6pm."
                onChange={(e) => setProfileText(e.target.value)}
                onBlur={() => saveProfile(profileText)}
              />
            </label>
          </>
        )}
        {!taskId && prompts.history.length > 0 && (
          <details className="ai-history">
            <summary>Prompt history</summary>
            <ul>
              {prompts.history.map((text) => (
                <li key={text}>
                  <button type="button" onClick={() => setInstruction(text)}>
                    {text}
                  </button>
                </li>
              ))}
            </ul>
            <button type="button" className="ai-link" onClick={() => setPrompts(library.clearPromptHistory(uid))}>
              Clear history
            </button>
          </details>
        )}
        <p className="ai-note">
          Backlog order is your starting priority; the AI also weighs due dates, notes and categories. It can create tasks, reorder your
          backlog, schedule things and re-time what is already on your calendar inside the window; you review everything before it is
          applied.
        </p>
      </div>
    )
  }

  return (
    <Modal title={taskId ? 'Break down with AI' : 'AI planner'} onClose={closeModal} width={460} footer={footer}>
      {body}
    </Modal>
  )
}
