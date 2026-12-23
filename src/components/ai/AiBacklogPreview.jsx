import { useAiStore } from '../../store/useAiStore.js'
import { useEntityStore } from '../../store/useEntityStore.js'
import { titleResolver } from '../../ai/proposalTitles.js'
import { formatShortDate, formatTimeLabel } from '../../utils/dateUtils.js'

/**
 * Shows the non-reorder parts of a proposal inside the backlog page: proposed
 * sub-tasks (dashed rows under the task), the group, tidy-up suggestions and
 * any times chosen. Reordering is shown on the real list (see previewRows).
 */
export function AiBacklogPreview() {
  const proposal = useAiStore((s) => (s.status === 'ready' ? s.proposal : null))
  const toggle = useAiStore((s) => s.toggleChange)
  const parentId = useAiStore((s) => s.request?.parentId)
  const items = useEntityStore((s) => s.items)
  const groups = useEntityStore((s) => s.groups)
  if (!proposal || proposal.changes.length === 0) return null
  const title = titleResolver(items, proposal.changes)
  const subtasks = proposal.changes.filter((c) => c.kind === 'subtask')
  const group = proposal.changes.find((c) => c.kind === 'group')
  const related = proposal.changes.filter((c) => c.kind === 'related')
  const tidy = proposal.changes.filter((c) => c.kind === 'archive' || c.kind === 'setDuration')
  const scheduled = proposal.changes.filter((c) => c.kind === 'schedule')
  const creates = proposal.changes.filter((c) => c.kind === 'create')
  const moves = proposal.changes.filter((c) => c.kind === 'move')
  if (subtasks.length + tidy.length + scheduled.length + creates.length + moves.length === 0) return null

  const row = (c, label, detail) => (
    <label key={c.key} className={`ai-prev-row ${c.kept ? '' : 'is-dropped'}`} title={c.reason}>
      <input type="checkbox" checked={c.kept} onChange={() => toggle(c.key)} />
      <span className="ai-prev-label">{label}</span>
      {detail && <span className="ai-prev-detail">{detail}</span>}
      {c.reason && <span className="ai-reason">{c.reason}</span>}
    </label>
  )

  return (
    <section className="ai-backlog-preview" aria-label="AI proposal">
      <h3>✨ Proposed by AI</h3>
      {subtasks.length > 0 && (
        <>
          <p className="ai-prev-heading">
            Sub-tasks of “{title(parentId)}”
            {group && ` · group “${group.existingId ? groups.find((g) => g.id === group.existingId)?.name : group.name}”`}
          </p>
          {subtasks.map((c, i) => row(c, `${i + 1}. ${c.title}`, c.minutes ? `${c.minutes} min` : null))}
          {related.map((c) => row(c, `Also group “${title(c.itemId)}”`, null))}
        </>
      )}
      {creates.length > 0 && (
        <>
          <p className="ai-prev-heading">New tasks</p>
          {creates.map((c) => row(c, c.title, c.minutes ? `${c.minutes} min` : null))}
        </>
      )}
      {scheduled.length > 0 &&
        scheduled.map((c) => row(c, title(c.itemId), `${formatShortDate(c.date)} ${formatTimeLabel(c.time)} · ${c.durationMinutes} min`))}
      {moves.length > 0 && (
        <>
          <p className="ai-prev-heading">Calendar moves</p>
          {moves.map((c) =>
            row(c, title(c.itemId), `${formatShortDate(c.fromDate)} ${formatTimeLabel(c.fromTime)} → ${formatShortDate(c.date)} ${formatTimeLabel(c.time)}`),
          )}
        </>
      )}
      {tidy.length > 0 && (
        <>
          <p className="ai-prev-heading">Tidy-ups</p>
          {tidy.map((c) =>
            c.kind === 'archive'
              ? row(c, `Archive ${c.itemIds.map(title).join(', ')}`, c.keepId ? `duplicate of “${title(c.keepId)}”` : null)
              : row(c, `Set “${title(c.itemId)}” to ${c.minutes} min`, null),
          )}
        </>
      )}
    </section>
  )
}

/**
 * Reorders what the backlog list displays to match the proposed order: the
 * proposed tasks take the places those tasks already occupy, every other row
 * stays where it is. Display only; nothing is saved.
 */
export function previewRows(rows, reorder) {
  if (!reorder?.kept) return rows
  const byId = new Map(rows.map((r) => [r.item.id, r]))
  // Tasks the proposal would create are not in the list yet; the rest still move into each other's places.
  const ids = new Set(reorder.itemIds.filter((id) => byId.has(id)))
  const slots = []
  rows.forEach((r, i) => {
    if (ids.has(r.item.id)) slots.push(i)
  })
  const proposed = reorder.itemIds.map((id) => byId.get(id)).filter(Boolean)
  if (proposed.length !== slots.length) return rows
  const out = rows.slice()
  slots.forEach((slot, i) => {
    out[slot] = proposed[i]
  })
  return out
}
