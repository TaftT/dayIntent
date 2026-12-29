import { DndContext, DragOverlay, pointerWithin } from '@dnd-kit/core'
import { useState } from 'react'
import { useHideAtBottom } from '../../hooks/useHideAtBottom.js'
import { TopBar } from '../layout/TopBar.jsx'
import { BacklogFilters } from './BacklogFilters.jsx'
import { BacklogList } from './BacklogList.jsx'
import { BacklogSelectionBar } from './BacklogSelectionBar.jsx'
import { Icon } from '../shared/Icon.jsx'
import { AiButton } from '../ai/AiButton.jsx'
import { AiBacklogPreview, previewRows } from '../ai/AiBacklogPreview.jsx'
import { useAiStore } from '../../store/useAiStore.js'
import { useEntityStore } from '../../store/useEntityStore.js'
import { useAppStore } from '../../store/useAppStore.js'
import { usePlannerSensors } from '../../utils/dnd/dndContextConfig.js'
import { useBacklogItems } from '../../hooks/useBacklogItems.js'

export function BacklogPage() {
  const reorderItem = useEntityStore((s) => s.reorderItem)
  const reorderInGroup = useEntityStore((s) => s.reorderInGroup)
  const openModal = useAppStore((s) => s.openModal)
  const sensors = usePlannerSensors()
  const [activeTitle, setActiveTitle] = useState(null)
  const filters = useAppStore((s) => s.backlogFilters)
  const { rows: realRows, counts, groupStats } = useBacklogItems(filters)
  // While an AI proposal is waiting, the To do list is shown in the proposed order (display only).
  const reorder = useAiStore((s) => (s.status === 'ready' ? s.proposal?.changes.find((c) => c.kind === 'reorder') : null))
  const rows = filters.tab === 'todo' ? previewRows(realRows, reorder) : realRows
  const groups = useEntityStore((s) => s.groups)
  const filtersActive = Boolean(filters.searchText.trim() || filters.categoryId)
  const [selecting, setSelecting] = useState(false)
  const [atBottom, onScrollCapture] = useHideAtBottom('backlog-scroll')
  const [selectedIds, setSelectedIds] = useState([])

  const toggleSelect = (id) =>
    setSelectedIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]))
  const endSelecting = () => {
    setSelecting(false)
    setSelectedIds([])
  }
  const selection = { active: selecting, ids: selectedIds, toggle: toggleSelect }

  const handleDragStart = (event) => {
    setActiveTitle(event.active.data.current?.item?.title ?? null)
  }

  const handleDragEnd = async (event) => {
    setActiveTitle(null)
    const { active, over, delta, activatorEvent } = event
    if (!over) return

    // Dropped on another row: reorder (scheduling is done from each row's
    // calendar button, not by dragging). Dropping above/below the target uses
    // the real pointer position (start position + total movement), not the
    // dragged element's rect — the handle can be grabbed anywhere in the row,
    // so the rect has an arbitrary offset from the pointer.
    const targetItemId = over.data.current?.itemId
    if (targetItemId && targetItemId !== active.id) {
      const overRect = over.rect
      const startY = activatorEvent?.touches?.[0]?.clientY ?? activatorEvent?.clientY
      const pointerY = startY != null ? startY + delta.y : null
      const ratio =
        pointerY != null && overRect && overRect.height > 0 ? (pointerY - overRect.top) / overRect.height : null
      const position = ratio != null && ratio <= 0.5 ? 'before' : 'after'

      if (filters.tab === 'todo' && filters.view === 'grouped') {
        // Grouped view: tasks only reorder within their own group (moving
        // between groups is "Group…"), and only that group's tasks swap
        // places — everyone else keeps their priority slot.
        const known = new Set(groups.map((g) => g.id))
        const groupOf = (item) => (item?.groupId && known.has(item.groupId) ? item.groupId : null)
        const group = groupOf(active.data.current?.item)
        const targetGroup = groupOf(over.data.current?.item)
        if (group !== targetGroup) return
        const groupIds = rows.filter((r) => groupOf(r.item) === group).map((r) => r.item.id)
        await reorderInGroup(active.id, targetItemId, position, groupIds)
        return
      }
      await reorderItem(active.id, targetItemId, position)
    }
  }

  return (
    <div className="backlog-page" onScrollCapture={onScrollCapture}>
      <TopBar title="Backlog" />
      {/* Filters and list scroll together, so the filters can be pushed
          up out of the way (e.g. while the keyboard is open). */}
      <div className="backlog-scroll">
      <AiBacklogPreview />
      <BacklogFilters
        counts={counts}
        selecting={selecting}
        onToggleSelecting={() => (selecting ? endSelecting() : setSelecting(true))}
      />
      <DndContext
        sensors={sensors}
        collisionDetection={pointerWithin}
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
      >
        <div className="backlog-page-content">
          <BacklogList
            rows={rows}
            tab={filters.tab}
            view={filters.view}
            groups={groups}
            groupStats={groupStats}
            filtersActive={filtersActive}
            selection={selection}
          />
        </div>
        {/* No drop animation: the default slides the chip back to the row's old
            position before the list reorders, which reads as a jump. */}
        <DragOverlay dropAnimation={null}>{activeTitle && <div className="drag-overlay-chip">{activeTitle}</div>}</DragOverlay>
      </DndContext>
      </div>
      {selecting ? (
        <BacklogSelectionBar ids={selectedIds} onDone={endSelecting} />
      ) : atBottom ? null : (
        <>
        <AiButton className="ai-button-float" />
        <button
          className="fab"
          onClick={() => openModal('itemDetail', { itemId: null })}
          aria-label="New item"
        >
          <Icon name="plus" size={24} />
        </button>
        </>
      )}
    </div>
  )
}
