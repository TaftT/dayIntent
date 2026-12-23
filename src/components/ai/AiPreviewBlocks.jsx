import { useAiStore } from '../../store/useAiStore.js'
import { useEntityStore } from '../../store/useEntityStore.js'
import { minutesToPx, MIN_BLOCK_HEIGHT_PX } from '../dayview/gridConstants.js'
import { titleResolver } from '../../ai/proposalTitles.js'
import { timeStrToMinutes, formatTimeLabel } from '../../utils/dateUtils.js'

/** Dashed blocks on the day grid for the AI's proposed times (nothing is saved until Apply). */
export function AiPreviewBlocks({ date }) {
  const changes = useAiStore((s) => (s.status === 'ready' ? s.proposal?.changes : null))
  const items = useEntityStore((s) => s.items)
  if (!changes) return null
  const title = titleResolver(items, changes)
  const blocks = changes.filter((c) => (c.kind === 'schedule' || c.kind === 'move') && c.kept && c.date === date)
  if (blocks.length === 0) return null
  return blocks.map((c) => {
    return (
      <div
        key={c.key}
        className="ai-preview-block"
        style={{ top: minutesToPx(timeStrToMinutes(c.time)), height: Math.max(minutesToPx(c.durationMinutes), MIN_BLOCK_HEIGHT_PX) }}
        title={c.reason || 'Proposed by AI'}
        onClick={(e) => e.stopPropagation()}
      >
        <span className="ai-preview-title">✨ {title(c.itemId)}</span>
        <span className="ai-preview-time">
          {c.kind === 'move' ? `moved from ${c.fromDate === date ? '' : `${c.fromDate} `}${formatTimeLabel(c.fromTime)} to ` : ''}
          {formatTimeLabel(c.time)} · {c.durationMinutes} min{c.reason ? ` · ${c.reason}` : ''}
        </span>
      </div>
    )
  })
}
