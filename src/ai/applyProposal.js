// Writes the changes the person kept. Goes through the normal store/repository
// calls, so the edits sync, back up and rollover like any other. Returns an
// `undo` that reverses exactly what was written (the AI bar offers it as an
// Undo button), plus counts for the confirmation message.
import * as repo from '../data/index.js'
import { useEntityStore } from '../store/useEntityStore.js'
import { todayStr, timeStrToMinutes } from '../utils/dateUtils.js'
import { NEW_PREFIX } from './validateProposal.js'

/**
 * @param {{type: string, changes: object[]}} proposal
 * @param {{parentId?: string, now?: Date}} [opts]
 * @returns {Promise<{applied: number, skipped: number, undo: () => Promise<void>}>}
 */
export async function applyProposal(proposal, { parentId, now = new Date() } = {}) {
  const store = useEntityStore.getState()
  const log = [] // undo steps, replayed in reverse
  let applied = 0
  let skipped = 0
  const kept = proposal.changes.filter((c) => c.kept)
  const nowMinutes = now.getHours() * 60 + now.getMinutes()
  const today = todayStr()

  const saveItemField = async (id, patch) => {
    const before = await repo.getItem(id)
    if (!before || before.archived) return false
    const prev = {}
    for (const k of Object.keys(patch)) prev[k] = before[k]
    await repo.saveItem({ id, ...patch })
    log.push(async () => {
      await repo.saveItem({ id, ...prev })
    })
    return true
  }

  // ---- create: new backlog tasks first, so order and schedule can refer to them ----
  const createdIds = new Map() // ref -> new item id
  const newOnes = []
  for (const c of kept.filter((c) => c.kind === 'create')) {
    try {
      const item = await store.createItem({
        title: c.title,
        durationMinutes: c.minutes ?? null,
        notes: c.notes ? `<p>${c.notes.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')}</p>` : '',
        categoryId: c.categoryId ?? null,
        isUnscheduled: true,
      })
      createdIds.set(c.ref, item.id)
      newOnes.push(item.id)
      applied += 1
    } catch {
      skipped += 1
    }
  }
  if (newOnes.length > 0) {
    log.push(async () => {
      for (const id of newOnes) await store.deleteItem(id)
    })
  }
  // A proposal id is either a real item id or "new:<ref>" for a task created above.
  const resolve = (id) => (id.startsWith(NEW_PREFIX) ? createdIds.get(id.slice(NEW_PREFIX.length)) : id)

  // ---- schedule ----
  for (const c of kept.filter((c) => c.kind === 'schedule')) {
    try {
      const itemId = resolve(c.itemId)
      if (!itemId) {
        skipped += 1
        continue
      }
      const item = await repo.getItem(itemId)
      // Skip anything that has since moved off the backlog, or whose time has passed while the proposal sat open.
      if (!item || item.archived || item.recurrence || !item.isUnscheduled) {
        skipped += 1
        continue
      }
      if (c.date === today && timeStrToMinutes(c.time) < nowMinutes) {
        skipped += 1
        continue
      }
      const prevDuration = item.durationMinutes
      if (prevDuration !== c.durationMinutes) await repo.saveItem({ id: itemId, durationMinutes: c.durationMinutes })
      const inst = await store.scheduleItemOnDate(itemId, c.date, { time: c.time })
      log.push(async () => {
        await repo.deleteInstance(inst.id)
        await repo.saveItem({ id: itemId, isUnscheduled: true, durationMinutes: prevDuration })
      })
      applied += 1
    } catch {
      skipped += 1
    }
  }

  // ---- move: re-time calendar items. Saved directly, so an AI move is not charged to the planner score as a manual move would be;
  // undo puts the whole occurrence back exactly as it was. ----
  for (const c of kept.filter((c) => c.kind === 'move')) {
    try {
      const inst = await repo.getInstance(c.instanceId)
      // Skip anything that changed while the proposal sat open (moved, pinned, finished) or whose new time has passed.
      if (!inst || inst.locked || inst.finalized || inst.date !== c.fromDate || inst.time !== c.fromTime) {
        skipped += 1
        continue
      }
      if (c.date === today && timeStrToMinutes(c.time) < nowMinutes) {
        skipped += 1
        continue
      }
      await repo.saveInstance({ ...inst, date: c.date, time: c.time })
      log.push(async () => {
        await repo.saveInstance(inst)
      })
      applied += 1
    } catch {
      skipped += 1
    }
  }

  // ---- reorder: the proposed sequence takes over the slots those tasks already occupy, so everything else keeps its place.
  // Tasks created in this proposal slot in right after whatever precedes them in the sequence. ----
  for (const c of kept.filter((c) => c.kind === 'reorder')) {
    const seq = c.itemIds.map((id) => ({ id: resolve(id), isNew: id.startsWith(NEW_PREFIX) })).filter((e) => e.id)
    const found = await Promise.all(seq.map((e) => repo.getItem(e.id)))
    const entries = seq.filter((e, i) => found[i])
    const existing = entries.filter((e) => !e.isNew)
    const slots = existing.map((e) => found[seq.indexOf(e)].order ?? 0).sort((a, b) => a - b)
    const prev = new Map(existing.map((e) => [e.id, found[seq.indexOf(e)].order]))
    let nextSlot = 0
    let last = null
    let sinceLast = 0
    for (const [idx, e] of entries.entries()) {
      let order
      if (!e.isNew) {
        order = slots[nextSlot++]
        last = order
        sinceLast = 0
      } else if (slots.length === 0) {
        order = -Date.now() - (entries.length - idx)
      } else if (last == null) {
        sinceLast += 1
        order = slots[0] - 1 + 0.001 * sinceLast
      } else {
        sinceLast += 1
        order = last + 0.001 * sinceLast
      }
      if (e.isNew || prev.get(e.id) !== order) await repo.saveItem({ id: e.id, order })
    }
    log.push(async () => {
      for (const [id, order] of prev) await repo.saveItem({ id, order })
    })
    applied += 1
  }

  for (const c of kept.filter((c) => c.kind === 'setDuration')) {
    if (await saveItemField(c.itemId, { durationMinutes: c.minutes })) applied += 1
    else skipped += 1
  }
  for (const c of kept.filter((c) => c.kind === 'archive')) {
    for (const id of c.itemIds) {
      if (await saveItemField(id, { archived: true })) applied += 1
      else skipped += 1
    }
  }

  // ---- break down: optional group, then sub-tasks linked as children ----
  const subtasks = kept.filter((c) => c.kind === 'subtask')
  if (proposal.type === 'breakdown' && subtasks.length > 0 && parentId) {
    const parent = await repo.getItem(parentId)
    if (parent) {
      let groupId = null
      const g = kept.find((c) => c.kind === 'group')
      if (g?.existingId) {
        groupId = g.existingId
      } else if (g?.name) {
        const created = await store.createGroup(g.name)
        groupId = created.id
        log.push(async () => {
          await repo.deleteGroup(created.id)
        })
      }
      const prevLinks = { childIds: parent.childIds, groupId: parent.groupId }
      const createdIds = []
      for (const [i, s] of subtasks.entries()) {
        const child = await store.createItem({
          title: s.title,
          durationMinutes: s.minutes ?? null,
          categoryId: parent.categoryId,
          syncEnabled: parent.syncEnabled,
          groupId,
          // Sit right after the parent in the backlog, in the order given.
          order: (parent.order ?? 0) + 0.001 * (i + 1),
        })
        await store.linkParentChild(parentId, child.id)
        createdIds.push(child.id)
        applied += 1
      }
      log.push(async () => {
        for (const id of createdIds) await store.deleteItem(id)
        await repo.saveItem({ id: parentId, ...prevLinks })
      })
      if (groupId) {
        await repo.saveItem({ id: parentId, groupId })
        for (const r of kept.filter((c) => c.kind === 'related')) {
          const before = await repo.getItem(r.itemId)
          if (!before || before.archived) {
            skipped += 1
            continue
          }
          await repo.saveItem({ id: r.itemId, groupId })
          log.push(async () => {
            await repo.saveItem({ id: r.itemId, groupId: before.groupId ?? null })
          })
          applied += 1
        }
      }
    }
  }

  const refresh = async () => {
    await store.refreshItems()
    await store.refreshGroups()
    await store.reloadLoadedDates()
    await store.refreshAllInstances()
  }
  await refresh()

  return {
    applied,
    skipped,
    undo: async () => {
      for (const step of [...log].reverse()) await step()
      await refresh()
    },
  }
}
