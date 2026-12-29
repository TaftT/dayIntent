import { useState } from 'react'
import { Button } from '../shared/Button.jsx'
import { useEntityStore } from '../../store/useEntityStore.js'
import { useAuthStore } from '../../store/useAuthStore.js'
import { useAppStore } from '../../store/useAppStore.js'
import * as repo from '../../data/index.js'
import { requestProposal, AiError } from '../../ai/aiClient.js'
import { buildDaySummaryPayload, appendSummary } from '../../ai/daySummaryContext.js'
import { formatShortDate, todayStr } from '../../utils/dateUtils.js'

// "Summarize my day": asks the AI for a short recap, shows it for editing, and
// adds it under whatever the day's journal already says.
export function AiDaySummary({ date, disabled }) {
  const closeModal = useAppStore((s) => s.closeModal)
  const needsUnlock = useAuthStore((s) => Boolean(s.user) && s.needsUnlock)
  const [busy, setBusy] = useState(false)
  const [draft, setDraft] = useState(null)
  const [error, setError] = useState('')
  const label = date === todayStr() ? 'Summarize my day' : `Summarize ${formatShortDate(date)}`

  const summarize = async () => {
    setError('')
    const { itemsWithHistory, allInstances, categories } = useEntityStore.getState()
    const payload = buildDaySummaryPayload(date, { items: itemsWithHistory, instances: allInstances, categories })
    if (!payload) return setError('There is nothing on the calendar for this day to summarize.')
    setBusy(true)
    try {
      const reply = await requestProposal(payload)
      if (!reply?.summary?.trim()) throw new AiError('The AI returned an empty summary. Try again.')
      setDraft(reply.summary.trim())
    } catch (e) {
      setError(e instanceof AiError ? e.message : 'The AI request failed. Try again.')
    } finally {
      setBusy(false)
    }
  }

  const addToJournal = async () => {
    setBusy(true)
    try {
      // Read at the last moment, so the summary goes under the newest text.
      const journal = await repo.getJournalForDate(date)
      await useEntityStore.getState().saveJournalForDate(date, { content: appendSummary(journal?.content, draft) })
      closeModal()
    } catch {
      setError('Couldn’t save to the journal. Try again.')
      setBusy(false)
    }
  }

  return (
    <div className="ai-summary">
      {draft == null ? (
        <Button onClick={summarize} loading={busy} disabled={disabled || needsUnlock}>
          ✨ {label}
        </Button>
      ) : (
        <>
          <label className="ai-field">
            <span>Summary for {formatShortDate(date)} (edit it if you like)</span>
            <textarea rows={6} value={draft} onChange={(e) => setDraft(e.target.value)} />
          </label>
          <div className="ai-summary-actions">
            <Button variant="primary" onClick={addToJournal} loading={busy} disabled={!draft.trim()}>
              Add to journal
            </Button>
            <Button variant="subtle" onClick={() => setDraft(null)}>
              Discard
            </Button>
          </div>
        </>
      )}
      {needsUnlock && <p className="ai-note">Unlock sync to add to your journal.</p>}
      {error && <p className="ai-note ai-error">{error}</p>}
    </div>
  )
}
