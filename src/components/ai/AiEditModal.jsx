import { Modal } from '../shared/Modal.jsx'
import { Button } from '../shared/Button.jsx'
import { useAiStore } from '../../store/useAiStore.js'
import { useEntityStore } from '../../store/useEntityStore.js'
import { titleResolver } from '../../ai/proposalTitles.js'
import { formatShortDate } from '../../utils/dateUtils.js'

const KIND_LABEL = {
  create: 'New task',
  schedule: 'Schedule',
  move: 'Move',
  reorder: 'New backlog order',
  archive: 'Archive',
  setDuration: 'Set length',
  subtask: 'New sub-task',
  group: 'Group',
  related: 'Add to group',
}

/** Every change in the proposal, with a keep/drop box and the fields that can be tweaked before Apply. */
export function AiEditModal({ onClose }) {
  const proposal = useAiStore((s) => s.proposal)
  const toggle = useAiStore((s) => s.toggleChange)
  const update = useAiStore((s) => s.updateChange)
  const items = useEntityStore((s) => s.items)
  const groups = useEntityStore((s) => s.groups)
  if (!proposal) return null
  const title = titleResolver(items, proposal.changes)

  const move = (c, from, to) => {
    if (to < 0 || to >= c.itemIds.length) return
    const next = [...c.itemIds]
    next.splice(to, 0, next.splice(from, 1)[0])
    update(c.key, { itemIds: next })
  }

  return (
    <Modal
      title="Edit AI proposal"
      onClose={onClose}
      width={560}
      footer={
        <Button variant="primary" onClick={onClose}>
          Done
        </Button>
      }
    >
      <div className="ai-edit-list">
        {proposal.changes.length === 0 && <p className="ai-note">No changes to edit.</p>}
        {proposal.changes.map((c) => (
          <div key={c.key} className={`ai-edit-row ${c.kept ? '' : 'is-dropped'}`}>
            <label className="ai-edit-head">
              <input type="checkbox" checked={c.kept} onChange={() => toggle(c.key)} />
              <strong>{KIND_LABEL[c.kind]}</strong>
              {c.itemId && <span>{title(c.itemId)}</span>}
              {c.kind === 'archive' && <span>{c.itemIds.map(title).join(', ')}</span>}
              {c.kind === 'group' && <span>{c.existingId ? groups.find((g) => g.id === c.existingId)?.name : c.name}</span>}
            </label>

            {(c.kind === 'schedule' || c.kind === 'move') && (
              <div className="ai-edit-fields">
                {c.kind === 'move' && <span>from {formatShortDate(c.fromDate)} {c.fromTime} to</span>}
                <span>{formatShortDate(c.date)}</span>
                <input type="time" step="600" value={c.time} disabled={!c.kept} onChange={(e) => e.target.value && update(c.key, { time: e.target.value })} />
                {c.kind === 'schedule' && (
                <label>
                  <input
                    type="number"
                    min="10"
                    max="480"
                    step="10"
                    value={c.durationMinutes}
                    disabled={!c.kept}
                    onChange={(e) => update(c.key, { durationMinutes: Math.min(480, Math.max(10, Math.round(Number(e.target.value) / 10) * 10 || 10)) })}
                  />{' '}
                  min
                </label>
                )}
              </div>
            )}
            {c.kind === 'create' && (
              <div className="ai-edit-fields">
                <input type="text" value={c.title} maxLength={120} disabled={!c.kept} onChange={(e) => update(c.key, { title: e.target.value })} />
                <label>
                  <input
                    type="number"
                    min="10"
                    max="480"
                    step="10"
                    value={c.minutes ?? ''}
                    placeholder="—"
                    disabled={!c.kept}
                    onChange={(e) => update(c.key, { minutes: e.target.value === '' ? null : Math.min(480, Math.max(10, Math.round(Number(e.target.value) / 10) * 10 || 10)) })}
                  />{' '}
                  min
                </label>
                {c.notes && <p className="ai-reason">{c.notes}</p>}
              </div>
            )}
            {c.kind === 'setDuration' && (
              <div className="ai-edit-fields">
                <label>
                  <input
                    type="number"
                    min="10"
                    max="480"
                    step="10"
                    value={c.minutes}
                    disabled={!c.kept}
                    onChange={(e) => update(c.key, { minutes: Math.min(480, Math.max(10, Math.round(Number(e.target.value) / 10) * 10 || 10)) })}
                  />{' '}
                  min
                </label>
              </div>
            )}
            {c.kind === 'subtask' && (
              <div className="ai-edit-fields">
                <input type="text" value={c.title} maxLength={120} disabled={!c.kept} onChange={(e) => update(c.key, { title: e.target.value })} />
                <label>
                  <input
                    type="number"
                    min="10"
                    max="480"
                    step="10"
                    value={c.minutes ?? ''}
                    placeholder="—"
                    disabled={!c.kept}
                    onChange={(e) => update(c.key, { minutes: e.target.value === '' ? null : Math.min(480, Math.max(10, Math.round(Number(e.target.value) / 10) * 10 || 10)) })}
                  />{' '}
                  min
                </label>
              </div>
            )}
            {c.kind === 'group' && !c.existingId && (
              <div className="ai-edit-fields">
                <input type="text" value={c.name} maxLength={60} disabled={!c.kept} onChange={(e) => update(c.key, { name: e.target.value })} />
              </div>
            )}
            {c.kind === 'reorder' && (
              <ol className="ai-edit-order">
                {c.itemIds.map((id, i) => (
                  <li key={id}>
                    <span>{title(id)}</span>
                    <span className="ai-edit-move">
                      <button type="button" aria-label="Move up" disabled={!c.kept || i === 0} onClick={() => move(c, i, i - 1)}>
                        ▲
                      </button>
                      <button type="button" aria-label="Move down" disabled={!c.kept || i === c.itemIds.length - 1} onClick={() => move(c, i, i + 1)}>
                        ▼
                      </button>
                    </span>
                  </li>
                ))}
              </ol>
            )}
            {c.reason && <p className="ai-reason">{c.reason}</p>}
          </div>
        ))}
      </div>
    </Modal>
  )
}
