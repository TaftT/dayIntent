import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Modal } from '../shared/Modal.jsx'
import { Button } from '../shared/Button.jsx'
import { useAppStore } from '../../store/useAppStore.js'
import { useAiStore } from '../../store/useAiStore.js'
import { useEntityStore } from '../../store/useEntityStore.js'
import { useAiAvailability } from './useAiAvailability.js'
import { MAX_INSTRUCTION } from '../../ai/limits.js'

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
          times from your calendar for the coming week (times only, no titles).
        </li>
        <li>Checklists, your journal and your account details are never sent.</li>
        <li>
          A task marked <em>Keep private from AI</em> is never sent, notes included. If it is on your calendar, only its start and end
          time is sent so nothing is double-booked.
        </li>
        <li>
          The AI can suggest new tasks, a new order and times. It only suggests: nothing changes until you tap Apply, and you can undo
          it.
        </li>
      </ul>
    </div>
  )
}

const PREFILLS = [
  { label: 'Plan today', text: 'Plan my day today: schedule my highest priority tasks in the free time.' },
  { label: 'Plan tomorrow', text: 'Plan my day tomorrow: schedule my highest priority tasks in the free time.' },
  { label: 'Plan my week', text: 'Spread my most important tasks across the next few days without overfilling any day.' },
  { label: 'Clean up backlog', text: 'Put my backlog in the best order, and suggest anything I should archive or merge.' },
  { label: 'Add tasks…', text: 'Create tasks for: ' },
]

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
  const workHours = useAiStore((s) => s.workHours)
  const setWorkHours = useAiStore((s) => s.setWorkHours)
  const run = useAiStore((s) => s.run)
  const task = useEntityStore((s) => s.items.find((i) => i.id === taskId))
  const breakdownText = 'Break this task into small steps.'
  const [instruction, setInstruction] = useState(taskId ? breakdownText : '')
  const [start, setStart] = useState(workHours.start)
  const [end, setEnd] = useState(workHours.end)
  const [hoursError, setHoursError] = useState('')

  const hoursOk = start && end && start < end
  // A chip fills the box (it never sends). Chips replace an untouched prefill and add to anything the person typed.
  const prefill = (text) => setInstruction((cur) => (!cur.trim() || PREFILLS.some((p) => p.text === cur) ? text : `${cur.trim()} ${text}`))

  const send = () => {
    const text = instruction.trim()
    if (!text) return
    if (taskId) {
      closeModal()
      navigate('/backlog')
      run({ type: 'breakdown', taskId, instruction: text === breakdownText ? '' : text })
      return
    }
    if (!setWorkHours(start, end)) {
      setHoursError('Start must be before end.')
      return
    }
    closeModal()
    run({ type: 'assist', instruction: text })
  }

  const disabledReason = !online ? 'You are offline.' : null

  let body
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
    body = (
      <div className="ai-modal-body">
        {disabledReason && <p className="ai-note">{disabledReason} AI planning needs a connection.</p>}
        {!taskId && (
          <div className="ai-presets" aria-label="Start from an example">
            {PREFILLS.map((p) => (
              <button key={p.label} type="button" className="ai-prefill" onClick={() => prefill(p.text)}>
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
            <div className="ai-hours">
              <label>
                <span>Plan between</span>
                <input type="time" step="600" value={start} onChange={(e) => (setHoursError(''), setStart(e.target.value))} />
              </label>
              <label>
                <span>and</span>
                <input type="time" step="600" value={end} onChange={(e) => (setHoursError(''), setEnd(e.target.value))} />
              </label>
            </div>
            {(hoursError || !hoursOk) && <p className="ai-note ai-error">Start must be before end.</p>}
          </>
        )}
        <Button variant="primary" disabled={Boolean(disabledReason) || !instruction.trim() || (!taskId && !hoursOk) || (taskId && !task)} onClick={send}>
          Send
        </Button>
        <p className="ai-note">
          Backlog order is your priority. The AI can create tasks, reorder your backlog and schedule things in the next 7 days; you
          review everything before it is applied.
        </p>
      </div>
    )
  }

  return (
    <Modal title={taskId ? 'Break down with AI' : 'AI planner'} onClose={closeModal} width={460}>
      {body}
    </Modal>
  )
}
