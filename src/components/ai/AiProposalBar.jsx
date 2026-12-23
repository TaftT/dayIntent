import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button } from '../shared/Button.jsx'
import { useAiStore } from '../../store/useAiStore.js'
import { useAuthStore } from '../../store/useAuthStore.js'
import { AiEditModal } from './AiEditModal.jsx'

/**
 * The bar at the bottom of the screen while an AI request is running or has
 * a proposal waiting: Apply / Edit / Discard, then an Undo once applied.
 * Rendered once, in the app shell, so it follows the person between pages.
 */
export function AiProposalBar() {
  const status = useAiStore((s) => s.status)
  const proposal = useAiStore((s) => s.proposal)
  const error = useAiStore((s) => s.error)
  const applied = useAiStore((s) => s.applied)
  const apply = useAiStore((s) => s.apply)
  const discard = useAiStore((s) => s.discard)
  const undoApplied = useAiStore((s) => s.undoApplied)
  const dismissApplied = useAiStore((s) => s.dismissApplied)
  const reset = useAiStore((s) => s.reset)
  const signedIn = useAuthStore((s) => Boolean(s.user))
  const request = useAiStore((s) => s.request)
  const navigate = useNavigate()
  const [editing, setEditing] = useState(false)

  // A free-form request can touch any day or the backlog: open the first place the proposal shows up.
  useEffect(() => {
    if (status !== 'ready' || request?.type !== 'assist' || !proposal) return
    const firstBlock = proposal.changes.find((c) => c.kind === 'schedule' || c.kind === 'move')
    const backlogChange = proposal.changes.some((c) => c.kind === 'create' || c.kind === 'reorder' || c.kind === 'archive' || c.kind === 'setDuration')
    if (firstBlock && !backlogChange) navigate(`/day/${firstBlock.date}`)
    else if (backlogChange) navigate('/backlog')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status])

  // Nothing from one account should linger for the next.
  useEffect(() => {
    if (!signedIn) reset()
  }, [signedIn, reset])

  useEffect(() => {
    if (status !== 'ready') setEditing(false)
  }, [status])

  if (status === 'idle' && !applied) return null

  let content
  if (status === 'loading') {
    content = (
      <>
        <span className="ai-bar-text">
          <span className="btn-spinner btn-spinner-inline" aria-hidden="true" /> Thinking…
        </span>
        <Button variant="subtle" onClick={discard}>
          Cancel
        </Button>
      </>
    )
  } else if (status === 'applying') {
    content = <span className="ai-bar-text">Applying…</span>
  } else if (status === 'error') {
    content = (
      <>
        <span className="ai-bar-text ai-error">{error}</span>
        <Button variant="subtle" onClick={discard}>
          Dismiss
        </Button>
      </>
    )
  } else if (status === 'ready') {
    const total = proposal.changes.length
    const kept = proposal.changes.filter((c) => c.kept).length
    content =
      total === 0 ? (
        <>
          <span className="ai-bar-text">
            {proposal.summary || 'The AI had nothing to change.'}
            {proposal.dropped > 0 && (
              <small>
                {proposal.dropped} suggestion{proposal.dropped === 1 ? ' was' : 's were'} not usable (overlapping your calendar, outside the time window,
                or in the past). Try a wider From/To window.
              </small>
            )}
          </span>
          <Button variant="subtle" onClick={discard}>
            Dismiss
          </Button>
        </>
      ) : (
        <>
          <span className="ai-bar-text">
            {proposal.summary && <span className="ai-bar-summary">{proposal.summary}</span>}
            <small>
              {kept} of {total} change{total === 1 ? '' : 's'} selected{proposal.dropped > 0 ? ` · ${proposal.dropped} not usable` : ''}
            </small>
          </span>
          <span className="ai-bar-actions">
            <Button variant="primary" disabled={kept === 0} onClick={apply}>
              Apply
            </Button>
            <Button onClick={() => setEditing(true)}>Edit</Button>
            <Button variant="subtle" onClick={discard}>
              Discard
            </Button>
          </span>
        </>
      )
  } else if (applied) {
    content = (
      <>
        <span className="ai-bar-text">
          Applied {applied.applied} change{applied.applied === 1 ? '' : 's'}
          {applied.skipped > 0 ? ` (${applied.skipped} skipped, things had changed)` : ''}.
        </span>
        <span className="ai-bar-actions">
          <Button onClick={undoApplied}>Undo</Button>
          <Button variant="subtle" onClick={dismissApplied}>
            Done
          </Button>
        </span>
      </>
    )
  }

  return (
    <>
      <div className="ai-bar" role="status" aria-live="polite">
        {content}
      </div>
      {editing && <AiEditModal onClose={() => setEditing(false)} />}
    </>
  )
}
