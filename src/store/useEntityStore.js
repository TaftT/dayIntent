import { create } from 'zustand'
import * as repo from '../data/index.js'
import { useAuthStore } from './useAuthStore.js'
import { getDisplayStatus, runRollover } from '../data/rollover.js'
import { ensureOccurrencesOnDate, getBreaks, regenerateFutureInstances, topUpRecurringInstances } from '../data/recurrence.js'
import { reorderWithinGroup } from '../utils/groupOrder.js'
import { todayStr, addDaysStr, timeStrToMinutes } from '../utils/dateUtils.js'
import { DEFAULT_COLOR_SWATCHES } from '../utils/colorUtils.js'
import { adjustTally } from '../utils/moodTally.js'
import { moveDistanceMinutes } from '../utils/scoring.js'
import { loadScoringSettings } from '../utils/scoringSettings.js'

// Two saved places are the same when they point at the same coordinates (or are both absent).
const sameLocation = (a, b) =>
  (a?.lat ?? null) === (b?.lat ?? null) && (a?.lon ?? null) === (b?.lon ?? null)

// True once an occurrence is entirely in the past, so it's marked complete
// when created or moved there: any earlier day, or today with a time that was
// *chosen* and whose end (start + duration) is already behind the clock.
// `time` must be a time the user picked — callers pass null when it is only a
// default (e.g. the noon a backlog task lands on), which never counts, since
// that task is probably about to be dragged somewhere later.
export function hasElapsed(date, time, durationMinutes = 0) {
  const today = todayStr()
  if (date < today) return true
  if (date > today || !time) return false
  const now = new Date()
  return timeStrToMinutes(time) + (durationMinutes || 0) <= now.getHours() * 60 + now.getMinutes()
}

// Thrown when a locked occurrence is moved without the caller having had the
// user confirm it (the UI shows a confirmation modal first, then passes
// `confirmedLocked`).
export class LockedInstanceError extends Error {
  constructor() {
    super('This item is locked')
    this.name = 'LockedInstanceError'
  }
}

// The `moves` list on an occurrence is what the Stats score docks points for.
// Moves within a short grace period of first scheduling are free (fixing a
// misplaced drop), as is a move that goes nowhere.
function movesAfter(inst, newDate, newTime) {
  const moves = inst.moves ?? []
  const minutes = moveDistanceMinutes(inst.date, inst.isAllDay ? null : inst.time, newDate, newTime)
  if (minutes === 0) return moves
  const ageMinutes = (Date.now() - new Date(inst.createdAt).getTime()) / 60000
  if (ageMinutes < loadScoringSettings().graceMinutes) return moves
  return [...moves, { at: new Date().toISOString(), minutes, locked: Boolean(inst.locked) }]
}

// Serializes mood-tally taps (see adjustMoodTally).
let moodTallyQueue = Promise.resolve()

const SLEEP_CATEGORY_NAME = 'Sleep'
const SLEEP_CATEGORY_COLOR = '#8a5fd6'
const SLEEP_ITEM_TITLE = 'Sleep'

// A ghost/worked_on finalize returns a non-recurring item to the backlog
// (isUnscheduled: true). If the user then acts directly on one of its
// instances again (move it, tick its percent, edit its notes), that
// instance is definitely still scheduled — so the item's stale backlog flag
// needs correcting, otherwise the item sits in the backlog while its own
// instance is simultaneously live on the calendar.
async function clearUnscheduledFlag(itemId) {
  const item = await repo.getItem(itemId)
  if (item?.isUnscheduled) {
    await repo.saveItem({ id: itemId, isUnscheduled: false })
  }
}

// Writes each snapshot's fields onto its instance and returns the instances'
// previous values for those same fields — the inverse entry, so undo and redo
// are the same operation. Also records where to jump (lastMoveFocus).
async function applyMoveSnapshots(entry, get) {
  const inverse = []
  const dates = new Set()
  let focus = null
  for (const snap of entry) {
    const cur = await repo.getInstance(snap.id)
    if (!cur) continue // deleted since
    const { id, ...fields } = snap // time, moves, ... and (week view) date + finalization state
    const prev = { id }
    for (const k of Object.keys(fields)) prev[k] = cur[k]
    inverse.push(prev)
    await repo.saveInstance({ ...cur, ...fields })
    dates.add(cur.date)
    if (fields.date) dates.add(fields.date)
    focus = { itemId: cur.itemId, date: fields.date ?? cur.date }
  }
  await Promise.all([...dates].map((d) => get().loadInstancesForDate(d)))
  await get().refreshItems()
  if (focus) useEntityStore.setState({ lastMoveFocus: { ...focus, at: Date.now() } })
  return inverse
}

export const useEntityStore = create((set, get) => ({
  categories: [],
  groups: [], // backlog groups, in the user's chosen order
  items: [],
  // items + archived ones: deleting an item keeps its finalized days on the
  // calendar/journal, so those days still need their parent for display.
  itemsWithHistory: [],
  instancesByDate: {}, // date -> ScheduledInstance[]
  allInstances: [], // every instance, regardless of date — backs "has a future/past instance" checks
  journalsByDate: {}, // date -> DayJournal|null
  allJournals: [], // every journal entry — backs the Stats page's screen-time aggregates
  initialized: false,

  init: async () => {
    if (get().initialized) return
    await runRollover(todayStr())
    await topUpRecurringInstances(await repo.getAllItems(), todayStr())
    await get().migrateGroupNames()
    await Promise.all([
      get().refreshCategories(),
      get().refreshGroups(),
      get().refreshItems(),
      get().refreshAllInstances(),
      get().refreshAllJournals(),
    ])
    set({ initialized: true })
  },

  refreshCategories: async () => {
    const categories = await repo.getAllCategories()
    set({ categories })
  },

  refreshGroups: async () => {
    const groups = await repo.getAllGroups()
    set({ groups })
  },

  refreshItems: async () => {
    const [items, itemsWithHistory] = await Promise.all([repo.getAllItems(), repo.getAllItemsWithHistory()])
    set({ items, itemsWithHistory })
  },

  refreshAllInstances: async () => {
    const allInstances = await repo.getAllInstances()
    set({ allInstances })
  },

  refreshAllJournals: async () => {
    const allJournals = await repo.getAllJournals()
    set({ allJournals })
  },

  // Extends every recurring series out to the rolling horizon. Cheap and safe
  // to call often (app start, day change, after a sync).
  topUpRecurring: async () => {
    const created = await topUpRecurringInstances(await repo.getAllItems(), todayStr())
    if (created > 0) {
      await get().refreshAllInstances()
      await get().reloadLoadedDates()
    }
    return created
  },

  // Re-runs rollover as the clock moves (an item that just ended turns ghost and
  // drops into the backlog) and refreshes what's on screen if anything changed.
  rolloverNow: async () => {
    if (!(await runRollover(todayStr()))) return
    await get().refreshItems()
    await get().reloadLoadedDates()
    await get().refreshAllInstances()
  },

  loadInstancesForDate: async (date) => {
    await runRollover(todayStr())
    await ensureOccurrencesOnDate(date, todayStr())
    const instances = await repo.getInstancesForDate(date)
    set((s) => ({ instancesByDate: { ...s.instancesByDate, [date]: instances } }))
    await get().refreshAllInstances()
    return instances
  },

  loadJournalForDate: async (date) => {
    const journal = await repo.getJournalForDate(date)
    set((s) => ({
      journalsByDate: { ...s.journalsByDate, [date]: journal },
      allJournals: journal
        ? [...s.allJournals.filter((j) => j.date !== date), journal]
        : s.allJournals,
    }))
    return journal
  },

  // ---- Items -------------------------------------------------------------

  createItem: async (itemPartial) => {
    // Sync is only meaningful when someone's signed in — an item created
    // while signed out defaults to local-only (syncEnabled: false) so it
    // stays put and never gets pushed to the cloud, even after a later
    // sign-in. Signed in, new items still default to syncing. An explicit
    // syncEnabled in itemPartial (the item modal's toggle) always wins.
    const syncDefault = { syncEnabled: Boolean(useAuthStore.getState().user) }
    // New items land at the TOP of the backlog. saveItem's default order is
    // Date.now() (a large positive), which sorts last; a negative order
    // beats every positive/renumbered one, and the monotonic clock keeps
    // successive creations in newest-first order. An explicit order in
    // itemPartial still wins.
    const saved = await repo.saveItem({ order: -Date.now(), ...syncDefault, ...itemPartial })
    // A recurring item's instances are normally (re)generated by updateItem
    // when it detects the recurrence rule changed — but a brand new item is
    // often created with its recurrence already set in this same save, so
    // there's no "before" state for updateItem to diff against. Generate
    // instances here too, up front, so a recurring item shows up right away.
    if (saved.recurrence) {
      await regenerateFutureInstances(saved, todayStr())
    }
    await get().refreshItems()
    await get().reloadLoadedDates()
    await get().refreshAllInstances()
    return saved
  },

  updateItem: async (itemId, patch) => {
    const before = get().items.find((i) => i.id === itemId) ?? (await repo.getItem(itemId))
    const saved = await repo.saveItem({ id: itemId, ...patch })

    // Regenerating deletes and recreates every future instance (fresh ids,
    // percent reset to 0, time reset to the series' regular time) — only
    // actually needed when the recurrence RULE changed, since that's what
    // determines which dates get an instance at all. A duration/all-day-only
    // change doesn't affect which dates recur, so it's patched onto each
    // existing instance in place instead: regenerating for a duration change
    // used to blow away an in-flight edit to one specific occurrence (e.g.
    // moving its time, changed right before this call in the item modal),
    // snapping it back to the template's default time.
    // Compare actual values, not key presence — the item modal always sends
    // the full form (title, durationMinutes, isAllDay, recurrence, ...) on
    // every save, so `'durationMinutes' in patch` is always true whether or
    // not it actually changed.
    const recurrenceChanged =
      JSON.stringify(before?.recurrence ?? null) !== JSON.stringify(saved.recurrence ?? null)
    const durationOrAllDayChanged =
      before && (before.durationMinutes !== saved.durationMinutes || before.isAllDay !== saved.isAllDay)

    if (saved.recurrence && recurrenceChanged) {
      await regenerateFutureInstances(saved, todayStr())
    } else if (before?.recurrence && recurrenceChanged && !saved.recurrence) {
      // recurrence was just turned off — clear the remaining future instances of the old series
      const instances = await repo.getInstancesForItem(itemId)
      for (const inst of instances.filter((i) => !i.finalized)) {
        await repo.deleteInstance(inst.id)
      }
    } else if (durationOrAllDayChanged) {
      const instances = await repo.getInstancesForItem(itemId)
      for (const inst of instances.filter((i) => !i.finalized)) {
        await repo.saveInstance({
          ...inst,
          durationMinutes: saved.durationMinutes,
          isAllDay: saved.isAllDay,
          time: saved.isAllDay ? null : inst.time,
        })
      }
    }
    await get().refreshItems()
    await get().reloadLoadedDates()
    await get().refreshAllInstances()
    return saved
  },

  deleteItem: async (itemId) => {
    // Deleting keeps history. A past day is already finalized, but today's
    // entry isn't until midnight, so lock in anything that has happened (missed,
    // worked on or done) first. Only what's still to come is removed.
    const item = await repo.getItem(itemId)
    for (const inst of await repo.getInstancesForItem(itemId)) {
      if (inst.finalized) continue
      const status = getDisplayStatus(inst, inst.durationMinutes ?? item?.durationMinutes ?? 0)
      if (status === 'pending') continue
      await repo.saveInstance({
        ...inst,
        status: status === 'in_progress' ? 'worked_on' : status,
        startPercent: inst.startPercent ?? 0,
        finalPercent: inst.percentComplete,
        finalized: true,
      })
    }
    await repo.deleteItem(itemId)
    await get().refreshItems()
    await get().reloadLoadedDates()
    await get().refreshAllInstances()
  },

  // "Delete series" for a recurring item — stops the series from a given
  // point forward without touching history. `fromDate` is the occurrence the
  // user deleted from (defaults to today): that occurrence and every later
  // one are removed, every earlier one is left alone.
  //  - Nothing left at all  -> delete the item (repo keeps it archived if any
  //    of its instances were finalized history).
  //  - Occurrences remain before the cutoff -> cap the rule with an endDate
  //    so the series legitimately ends there.
  //  - Cutoff at/before the series start -> clear the rule.
  // Either way habit tracking is turned off — a deleted series shouldn't keep
  // showing on the Stats page.
  /**
   * "This and following events": applies `patch` (title, category, rule, ...)
   * to a recurring series from `fromDate` onward while leaving earlier
   * occurrences exactly as they were. The series is split in two: the original
   * item is capped the day before `fromDate` (keeping its past, with its old
   * category etc.), and a copy carrying the edits takes over from `fromDate` —
   * occurrences on/after that date, with their progress, move to the copy.
   * If `fromDate` is the series' first day there is nothing earlier to protect,
   * so it is a plain update.
   */
  splitSeriesFrom: async (itemId, fromDate, patch) => {
    const old = await repo.getItem(itemId)
    if (!old?.recurrence || fromDate <= (old.recurrence.startDate ?? '')) {
      return get().updateItem(itemId, patch)
    }

    const ruleShape = (r) => JSON.stringify({ f: r?.freq, i: r?.interval, w: r?.byWeekday, t: r?.time, b: getBreaks(r) })
    const newRule = { ...(patch.recurrence ?? old.recurrence), startDate: fromDate }
    const ruleChanged = ruleShape(newRule) !== ruleShape(old.recurrence)

    const { id: _id, createdAt: _c, updatedAt: _u, ...rest } = old
    const created = await repo.saveItem({
      ...rest,
      ...patch,
      recurrence: newRule,
      parentIds: [],
      childIds: [],
      googleSharedAt: null,
      // Both halves of a split are one habit as far as Stats is concerned:
      // the copy inherits the history of the capped original under one card.
      habitRootId: old.habitRootId ?? old.id,
    })

    // Occurrences carry their own copy of duration/all-day, so a changed
    // length has to be pushed onto the ones that move (finished ones keep theirs).
    const durationChanged = patch.durationMinutes !== undefined && patch.durationMinutes !== old.durationMinutes
    const allDayChanged = patch.isAllDay !== undefined && patch.isAllDay !== old.isAllDay
    const instances = await repo.getInstancesForItem(itemId)
    for (const inst of instances.filter((i) => i.date >= fromDate)) {
      const moved = { ...inst, itemId: created.id }
      if (!inst.finalized && (durationChanged || allDayChanged)) {
        moved.durationMinutes = patch.durationMinutes ?? inst.durationMinutes
        moved.isAllDay = patch.isAllDay ?? inst.isAllDay
        if (moved.isAllDay) moved.time = null
      }
      await repo.saveInstance(moved)
    }
    // The capped original stops being tracked on its own — otherwise the
    // split would show up as a second habit card.
    await repo.saveItem({
      id: itemId,
      recurrence: { ...old.recurrence, endDate: addDaysStr(fromDate, -1) },
      habitRootId: old.habitRootId ?? old.id,
      ...(old.isHabit ? { isHabit: false } : {}),
    })

    if (ruleChanged) await regenerateFutureInstances(created, todayStr())

    await get().refreshItems()
    await get().reloadLoadedDates()
    await get().refreshAllInstances()
    return created
  },

  deleteFutureSeries: async (itemId, fromDate) => {
    const cutoff = fromDate ?? todayStr()
    const item = await repo.getItem(itemId)
    const instances = await repo.getInstancesForItem(itemId)
    for (const inst of instances) {
      if (inst.date >= cutoff) {
        await repo.deleteInstance(inst.id)
      }
    }
    const remaining = instances.filter((inst) => inst.date < cutoff)
    const rule = item?.recurrence

    if (remaining.length === 0) {
      await repo.deleteItem(itemId)
    } else if (rule && rule.startDate < cutoff) {
      const newEnd = addDaysStr(cutoff, -1)
      const endDate = rule.endDate && rule.endDate < newEnd ? rule.endDate : newEnd
      await repo.saveItem({ id: itemId, recurrence: { ...rule, endDate }, isHabit: false })
    } else {
      await repo.saveItem({ id: itemId, recurrence: null, isHabit: false })
    }
    await get().refreshItems()
    await get().reloadLoadedDates()
    await get().refreshAllInstances()
  },

  adjustDuration: async (itemId, deltaMinutes) => {
    const item = get().items.find((i) => i.id === itemId) ?? (await repo.getItem(itemId))
    const current = item.durationMinutes ?? 0
    const next = Math.max(10, current + deltaMinutes)
    return get().updateItem(itemId, { durationMinutes: next })
  },

  // Item-level percent — the "resting" value for a backlog (unscheduled)
  // item. Once an item is scheduled, its progress lives on the instance
  // instead (see setInstancePercentComplete) since a recurring series needs
  // each occurrence tracked independently.
  setPercentComplete: async (itemId, percent) => {
    const clamped = Math.max(0, Math.min(100, Math.round(percent)))
    return get().updateItem(itemId, { percentComplete: clamped })
  },

  setInstancePercentComplete: async (instanceId, percent) => {
    const clamped = Math.max(0, Math.min(100, Math.round(percent)))
    const inst = await repo.getInstance(instanceId)
    const patch = { percentComplete: clamped }

    // Remember where it stood before being completed so "Mark incomplete" can
    // put it back; forget it once it's no longer complete.
    if (clamped >= 100 && inst.percentComplete < 100) patch.percentBeforeComplete = inst.percentComplete
    else if (clamped < 100) patch.percentBeforeComplete = null

    // A finalized instance's status is normally locked-in history — but the
    // user can still go back and correct a past day (e.g. mark a ghost
    // complete because it actually got done), so recompute it here rather
    // than leaving it stuck at whatever it was originally finalized as.
    if (inst.finalized) {
      if (clamped >= 100) patch.status = 'completed'
      else if (clamped > inst.startPercent) patch.status = 'worked_on'
      else patch.status = 'ghost'
      patch.finalPercent = clamped
    }

    const updated = await repo.saveInstance({ ...inst, ...patch })
    await clearUnscheduledFlag(inst.itemId)
    await get().loadInstancesForDate(inst.date)

    // Keep a non-recurring item's own percent in sync too, so the backlog
    // (where it's likely sitting after ghosting) reflects the correction.
    if (clamped === 100 && inst.finalized) {
      const item = await repo.getItem(inst.itemId)
      if (item && !item.recurrence) {
        await repo.saveItem({ id: item.id, percentComplete: clamped })
      }
    }
    // Un-completing a past day's task: it's unfinished again, so a one-off goes
    // back to the backlog as the end-of-day rollover would have sent it (unless
    // it has since been put on another day).
    if (inst.finalized && clamped < 100 && inst.percentComplete >= 100) {
      const item = await repo.getItem(inst.itemId)
      const others = (await repo.getInstancesForItem(inst.itemId)).filter((i) => i.id !== inst.id)
      if (item && !item.recurrence && !others.some((i) => !i.finalized)) {
        await repo.saveItem({ id: item.id, percentComplete: clamped, isUnscheduled: true })
      }
    }
    await get().refreshItems()
    return updated
  },

  /** The day and week views' circle: completes, or puts back where it stood. */
  toggleInstanceComplete: async (instanceId) => {
    const inst = await repo.getInstance(instanceId)
    if (inst.percentComplete < 100) return get().setInstancePercentComplete(instanceId, 100)
    const before = inst.percentBeforeComplete
    return get().setInstancePercentComplete(instanceId, before != null && before < 100 ? before : 0)
  },

  markInstanceComplete: async (instanceId) => {
    return get().setInstancePercentComplete(instanceId, 100)
  },

  // Notes live on the instance once an item is scheduled, same reasoning as
  // percent: a recurring series' occurrences need their own notes, not one
  // shared value that edits every occurrence at once.
  setInstanceNotes: async (instanceId, notes) => {
    const inst = await repo.getInstance(instanceId)
    const updated = await repo.saveInstance({ ...inst, notes })
    await clearUnscheduledFlag(inst.itemId)
    await get().loadInstancesForDate(inst.date)
    await get().refreshItems()
    return updated
  },

  // Whether this occurrence's notes appear in the journal (day panel and
  // journal view). Absent/false means included.
  setInstanceJournalExcluded: async (instanceId, excluded) => {
    const inst = await repo.getInstance(instanceId)
    const updated = await repo.saveInstance({ ...inst, journalExcluded: excluded })
    await get().loadInstancesForDate(inst.date)
    return updated
  },

  // Series version of the above: sets it on every occurrence of an item, or
  // only those on/after `fromDate`. Occurrences already matching are left alone.
  setJournalExcludedForItem: async (itemId, excluded, fromDate = null) => {
    const instances = await repo.getInstancesForItem(itemId)
    for (const inst of instances) {
      if (fromDate && inst.date < fromDate) continue
      if (Boolean(inst.journalExcluded) === excluded) continue
      await repo.saveInstance({ ...inst, journalExcluded: excluded })
    }
    await get().refreshAllInstances()
    const dates = Object.keys(get().instancesByDate)
    const reloaded = await Promise.all(dates.map(async (d) => [d, await repo.getInstancesForDate(d)]))
    set((s) => ({ instancesByDate: { ...s.instancesByDate, ...Object.fromEntries(reloaded) } }))
  },

  // Per-occurrence title/category ("Save" on a recurring instance). Stored on
  // the instance as titleOverride/categoryIdOverride only when they differ
  // from the series' item; null means "inherit from the item".
  setInstanceOverrides: async (instanceId, { title, categoryId, location }) => {
    const inst = await repo.getInstance(instanceId)
    const item = await repo.getItem(inst.itemId)
    const updated = await repo.saveInstance({
      ...inst,
      titleOverride: title !== item.title ? title : null,
      categoryIdOverride: (categoryId ?? null) !== (item.categoryId ?? null) ? (categoryId ?? null) : undefined,
      // Only touched when the caller passes a location. undefined = inherit
      // the series' place; null = this occurrence has none.
      ...(location === undefined
        ? {}
        : {
            locationOverride:
              sameLocation(location, item.location) ? undefined : (location ?? null),
          }),
    })
    await get().loadInstancesForDate(inst.date)
    await get().refreshAllInstances()
    return updated
  },

  // ---- Undo for day-view moves -------------------------------------------
  // Each entry is the "before" snapshot of the instance(s) one drag moved
  // (a multi-select drag is one entry). Capped so it can't grow forever.
  moveHistory: [],
  // Entries undone and available to redo (cleared by any fresh move).
  redoHistory: [],
  // Where the last undo/redo landed — the UI jumps to it and flashes it.
  lastMoveFocus: null,
  recordMove: (before) => {
    if (before.length === 0) return
    set((s) => ({ moveHistory: [...s.moveHistory, before].slice(-20), redoHistory: [] }))
  },
  /** Puts the most recently moved item(s) back. @returns {Promise<boolean>} whether anything was undone */
  undoLastMove: async () => {
    const history = get().moveHistory
    if (history.length === 0) return false
    const entry = history[history.length - 1]
    set({ moveHistory: history.slice(0, -1) })
    const after = await applyMoveSnapshots(entry, get)
    if (after.length > 0) set((s) => ({ redoHistory: [...s.redoHistory, after].slice(-20) }))
    return true
  },
  /** Re-applies the move most recently undone. @returns {Promise<boolean>} whether anything was redone */
  redoLastMove: async () => {
    const redo = get().redoHistory
    if (redo.length === 0) return false
    const entry = redo[redo.length - 1]
    set({ redoHistory: redo.slice(0, -1) })
    const before = await applyMoveSnapshots(entry, get)
    if (before.length > 0) set((s) => ({ moveHistory: [...s.moveHistory, before].slice(-20) }))
    return true
  },

  // Drops this occurrence's own place so it follows the series again.
  clearInstanceLocationOverride: async (instanceId) => {
    const inst = await repo.getInstance(instanceId)
    if (!inst || inst.locationOverride === undefined) return
    const { locationOverride: _drop, ...rest } = inst
    await repo.saveInstance({ ...rest, locationOverride: undefined })
    await get().loadInstancesForDate(inst.date)
    await get().refreshAllInstances()
  },

  // Changes just this one occurrence's duration/all-day, leaving the series'
  // template and every other occurrence untouched — the counterpart to
  // updateItem's duration handling, which is for "apply to every future
  // occurrence" instead (see the item modal's "Save for all" option).
  setInstanceDuration: async (instanceId, durationMinutes, isAllDay) => {
    const inst = await repo.getInstance(instanceId)
    const updated = await repo.saveInstance({
      ...inst,
      durationMinutes,
      isAllDay,
      time: isAllDay ? null : inst.time,
    })
    await get().loadInstancesForDate(inst.date)
    await get().refreshAllInstances()
    return updated
  },

  // ---- Scheduling ----------------------------------------------------------

  // Dragging an item onto a new date reschedules it — its existing
  // not-yet-finalized (today/future) instance(s) are removed so it moves
  // rather than duplicates. A finalized (past) instance is history and is
  // left untouched; recurring series are left untouched too (dropping a
  // recurring item just adds a one-off extra instance alongside its series).
  scheduleItemOnDate: async (itemId, date, opts = {}) => {
    const item = await repo.getItem(itemId)
    const isAllDay = opts.isAllDay ?? item.isAllDay
    // Scheduling straight onto a day that's already passed means the event
    // can't still be pending — there's no "later today" left for it to
    // happen in. Marking it complete up front (rather than waiting for the
    // next rollover pass) makes getDisplayStatus show it as done right away;
    // rollover still finalizes it into locked-in history the normal way.
    const time = isAllDay ? null : (opts.time ?? '12:00')
    // Only a time that was actually picked can make today count as "past";
    // the default noon used when none is given must not.
    const pickedTime = isAllDay ? null : (opts.time ?? null)
    const isPastDate = hasElapsed(date, pickedTime, item.durationMinutes)

    // Rescheduling an item that's already on the calendar is a move: the new
    // occurrence inherits the old one's lock and move history.
    let carried = {}
    if (!item.recurrence) {
      const existing = await repo.getInstancesForItem(itemId)
      const open = existing.filter((i) => !i.finalized)
      const prev = open[0]
      if (prev) {
        if (prev.locked && !opts.confirmedLocked) throw new LockedInstanceError()
        carried = { locked: prev.locked, moves: movesAfter(prev, date, time) }
      }
      for (const inst of open) {
        await repo.deleteInstance(inst.id)
      }
    }

    const instance = await repo.saveInstance({
      ...carried,
      itemId,
      date,
      time,
      durationMinutes: item.durationMinutes,
      isAllDay,
      notes: item.notes,
      percentComplete: isPastDate ? 100 : item.percentComplete,
      // The percent it arrives with is the baseline; anything added on this day
      // counts as work done that day (and survives the end-of-day rollover).
      startPercent: isPastDate ? 0 : (item.percentComplete ?? 0),
    })
    await repo.saveItem({ id: itemId, isUnscheduled: false })
    await get().refreshItems()
    await get().reloadLoadedDates()
    await get().loadInstancesForDate(date)
    return instance
  },

  // `opts.confirmedLocked` is required for a locked occurrence; `opts.record:
  // false` skips the score cost when the caller already recorded this move
  // (a combined date + time change).
  moveInstanceTime: async (instanceId, newTime, opts = {}) => {
    const inst = await repo.getInstance(instanceId)
    if (inst.locked && !opts.confirmedLocked) throw new LockedInstanceError()
    const elapsed = hasElapsed(inst.date, newTime, inst.durationMinutes)
    const updated = await repo.saveInstance({
      ...inst,
      moves: opts.record === false ? inst.moves : movesAfter(inst, inst.date, newTime),
      time: newTime,
      isAllDay: false,
      percentComplete: elapsed ? 100 : inst.percentComplete,
    })
    await clearUnscheduledFlag(inst.itemId)
    await get().loadInstancesForDate(inst.date)
    await get().refreshItems()
    return updated
  },

  // Moving a task to a different day (from the item modal) restarts its
  // tracking for that day — otherwise a stale locked-in status from wherever
  // it used to be finalized could carry over to the new date.
  // `opts.toTime` is the time-of-day the caller is about to set as well, so
  // the date + time change is costed as one move.
  moveInstanceDate: async (instanceId, newDate, opts = {}) => {
    const inst = await repo.getInstance(instanceId)
    if (newDate === inst.date) return inst
    if (inst.locked && !opts.confirmedLocked) throw new LockedInstanceError()
    const updated = await repo.saveInstance({
      ...inst,
      moves: movesAfter(inst, newDate, opts.toTime ?? (inst.isAllDay ? null : inst.time)),
      date: newDate,
      // Only a previously-finalized (locked-in-history) instance needs its
      // percent reset — otherwise it shows up already "completed" on the new
      // date before any work has happened there. A still-pending instance
      // just being rescheduled keeps whatever in-progress percent it had.
      percentComplete: hasElapsed(newDate, inst.isAllDay ? null : inst.time, inst.durationMinutes)
        ? 100
        : inst.finalized ? 0 : inst.percentComplete,
      finalized: false,
      status: 'pending',
      startPercent: 0,
      finalPercent: null,
    })
    await clearUnscheduledFlag(inst.itemId)
    await get().reloadLoadedDates()
    await get().loadInstancesForDate(newDate)
    await get().refreshItems()
    return updated
  },

  // Locking pins an occurrence: it can't be dragged, and changing or deleting
  // it goes through a confirmation (and costs more to move).
  setInstanceLocked: async (instanceId, locked) => {
    const inst = await repo.getInstance(instanceId)
    const updated = await repo.saveInstance({ ...inst, locked })
    await get().loadInstancesForDate(inst.date)
    return updated
  },

  // Series version: locks/unlocks every upcoming (not yet finalized) occurrence
  // of an item, or only those on/after `fromDate`.
  setLockedForItem: async (itemId, locked, fromDate = null) => {
    const instances = await repo.getInstancesForItem(itemId)
    for (const inst of instances) {
      if (inst.finalized || (fromDate && inst.date < fromDate)) continue
      if (Boolean(inst.locked) === locked) continue
      await repo.saveInstance({ ...inst, locked })
    }
    await get().refreshAllInstances()
    const dates = Object.keys(get().instancesByDate)
    const reloaded = await Promise.all(dates.map(async (d) => [d, await repo.getInstancesForDate(d)]))
    set((s) => ({ instancesByDate: { ...s.instancesByDate, ...Object.fromEntries(reloaded) } }))
  },

  unscheduleInstance: async (instanceId) => {
    const inst = await repo.getInstance(instanceId)
    await repo.deleteInstance(instanceId)
    // A just-unscheduled item jumps to the top of the backlog — a negative
    // order beats every Date.now()/renumbered positive one, and the
    // monotonic clock keeps successive unschedules in newest-first order.
    await repo.saveItem({ id: inst.itemId, isUnscheduled: true, order: -Date.now() })
    await get().refreshItems()
    await get().loadInstancesForDate(inst.date)
  },

  // Removes just this one occurrence of a recurring series — the item and
  // its other instances are untouched. Distinct from unscheduleInstance,
  // which is for a non-recurring item and puts it back in the backlog;
  // a recurring series has no single "the item" state to return to.
  // "Delete" on a non-recurring item opened from a specific day: removes that
  // day's occurrence (even a finalized past one), and the item itself once no
  // occurrence is left. Distinct from deleteItem (backlog delete), which keeps
  // finalized days as history.
  deleteInstanceAndOrphan: async (instanceId) => {
    const inst = await repo.getInstance(instanceId)
    if (!inst) return
    await repo.deleteInstance(instanceId)
    const remaining = await repo.getInstancesForItem(inst.itemId)
    if (remaining.length === 0) await repo.deleteItem(inst.itemId)
    await get().refreshItems()
    await get().loadInstancesForDate(inst.date)
    await get().refreshAllInstances()
  },

  deleteInstanceOnly: async (instanceId) => {
    const inst = await repo.getInstance(instanceId)
    await repo.deleteInstance(instanceId)
    await get().loadInstancesForDate(inst.date)
    await get().refreshAllInstances()
  },

  reloadLoadedDates: async () => {
    const dates = Object.keys(get().instancesByDate)
    await Promise.all(dates.map((d) => get().loadInstancesForDate(d)))
  },

  // ---- Parent/child links (informational only) ----------------------------

  linkParentChild: async (parentId, childId) => {
    if (parentId === childId) return
    const parent = await repo.getItem(parentId)
    const child = await repo.getItem(childId)
    if (!parent.childIds.includes(childId)) {
      await repo.saveItem({ id: parentId, childIds: [...parent.childIds, childId] })
    }
    if (!child.parentIds.includes(parentId)) {
      await repo.saveItem({ id: childId, parentIds: [...child.parentIds, parentId] })
    }
    await get().refreshItems()
  },

  unlinkParentChild: async (parentId, childId) => {
    const parent = await repo.getItem(parentId)
    const child = await repo.getItem(childId)
    await repo.saveItem({ id: parentId, childIds: parent.childIds.filter((x) => x !== childId) })
    await repo.saveItem({ id: childId, parentIds: child.parentIds.filter((x) => x !== parentId) })
    await get().refreshItems()
  },

  // ---- Backlog ordering ----------------------------------------------------

  /**
   * Checks an item off (or back on) from the backlog list. A scheduled item's
   * progress lives on its instance, so that's what gets completed; an
   * unscheduled one has its own percent. Un-completing restores whatever the
   * percent was before it was completed (0 if unknown).
   */
  setItemComplete: async (itemId, complete) => {
    const item = await repo.getItem(itemId)
    if (!item) return
    let target = null
    if (!item.isUnscheduled) {
      const insts = (await repo.getInstancesForItem(itemId)).sort((a, b) => a.date.localeCompare(b.date))
      target = insts.find((i) => !i.finalized) ?? insts[insts.length - 1] ?? null
    }
    const restore = (rec) => (rec.percentBeforeComplete != null && rec.percentBeforeComplete < 100 ? rec.percentBeforeComplete : 0)

    if (target) {
      await get().setInstancePercentComplete(target.id, complete ? 100 : restore(target))
      return
    }
    const before = item.percentComplete ?? 0
    await get().updateItem(itemId, {
      percentComplete: complete ? 100 : restore(item),
      percentBeforeComplete: complete ? (before < 100 ? before : item.percentBeforeComplete ?? null) : null,
    })
  },

  /**
   * Moves draggedId to sit just before/after targetId in the shared backlog
   * order, then renumbers everyone sequentially. Renumbering the whole list
   * (rather than fractional-indexing between neighbors) is simplest and
   * plenty cheap for a personal list of this size.
   *
   * If draggedId has subtasks, they move with it as a contiguous block
   * (in their existing relative order) so reordering a parent can't strand
   * its children elsewhere in the list.
   */
  reorderItem: async (draggedId, targetId, position) => {
    if (draggedId === targetId) return
    const ordered = get().items.slice().sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
    const dragged = ordered.find((i) => i.id === draggedId)
    if (!dragged) return
    const childIds = new Set(dragged.childIds)
    const draggedGroup = [dragged, ...ordered.filter((i) => childIds.has(i.id))]
    const rest = ordered.filter((i) => i.id !== draggedId && !childIds.has(i.id))
    const targetIndex = rest.findIndex((i) => i.id === targetId)
    if (targetIndex === -1) return
    const insertIndex = position === 'after' ? targetIndex + 1 : targetIndex
    rest.splice(insertIndex, 0, ...draggedGroup)

    // Show the new order immediately, before the (sequential) IndexedDB
    // writes finish — otherwise the list sits in its old order for a moment
    // after the drop and then visibly jumps once the store refreshes.
    const newOrder = new Map(rest.map((item, idx) => [item.id, idx]))
    set((s) => ({
      items: s.items.map((i) => (newOrder.has(i.id) ? { ...i, order: newOrder.get(i.id) } : i)),
    }))

    for (let i = 0; i < rest.length; i++) {
      if (rest[i].order !== i) {
        await repo.saveItem({ id: rest[i].id, order: i })
      }
    }
    await get().refreshItems()
  },

  /**
   * Reorders one group's tasks among themselves (see utils/groupOrder.js),
   * leaving every other task's priority position untouched. `groupIds` are the
   * group's currently visible task ids.
   */
  reorderInGroup: async (draggedId, targetId, position, groupIds) => {
    const orderedItems = get().items.slice().sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
    const orderedIds = orderedItems.map((i) => i.id)
    const next = reorderWithinGroup(orderedIds, groupIds, draggedId, targetId, position)
    if (next === orderedIds) return

    const newOrder = new Map(next.map((id, idx) => [id, idx]))
    set((s) => ({
      items: s.items.map((i) => (newOrder.has(i.id) ? { ...i, order: newOrder.get(i.id) } : i)),
    }))
    for (const [id, idx] of newOrder) {
      const current = orderedItems.find((i) => i.id === id)
      if (current && current.order !== idx) await repo.saveItem({ id, order: idx })
    }
    await get().refreshItems()
  },

  // ---- Backlog groups --------------------------------------------------
  // A group is a record (name, color, order) that items point at via groupId,
  // so it can be renamed, recolored and reordered in one place, and can exist
  // before it has any tasks.

  saveGroup: async (groupPartial) => {
    const saved = await repo.saveGroup(groupPartial)
    await get().refreshGroups()
    return saved
  },

  /** Creates a group, picking the next swatch color unless one is given. */
  createGroup: async (name, color) => {
    const chosen = color ?? DEFAULT_COLOR_SWATCHES[get().groups.length % DEFAULT_COLOR_SWATCHES.length]
    return get().saveGroup({ name: name.trim(), color: chosen })
  },

  /** Deletes the group; its tasks are kept and simply become ungrouped. */
  deleteGroup: async (groupId) => {
    await repo.deleteGroup(groupId)
    await get().refreshGroups()
    await get().refreshItems()
  },

  /** Puts the given items in a group (or takes them out with null). */
  setItemsGroup: async (itemIds, groupId) => {
    for (const id of itemIds) await repo.saveItem({ id, groupId: groupId || null })
    await get().refreshItems()
  },

  /** Persists a new group order — `orderedIds` is the full list, first to last. */
  reorderGroups: async (orderedIds) => {
    const byId = new Map(get().groups.map((g) => [g.id, g]))
    set({ groups: orderedIds.map((id, i) => ({ ...byId.get(id), order: i })).filter((g) => g.id) })
    for (const [i, id] of orderedIds.entries()) {
      if (byId.get(id) && byId.get(id).order !== i) await repo.saveGroup({ id, order: i })
    }
    await get().refreshGroups()
  },

  /**
   * One-time upgrade for items grouped by name before groups were records:
   * creates a group per distinct name and points the items at it. Safe to
   * run repeatedly (does nothing once no legacy `group` strings remain).
   */
  migrateGroupNames: async () => {
    const legacy = (await repo.getAllItems()).filter((i) => typeof i.group === 'string' && i.group.trim())
    if (legacy.length === 0) return
    const byName = new Map((await repo.getAllGroups()).map((g) => [g.name.toLowerCase(), g]))
    for (const item of legacy) {
      const key = item.group.trim().toLowerCase()
      let group = byName.get(key)
      if (!group) {
        group = await repo.saveGroup({
          name: item.group.trim(),
          color: DEFAULT_COLOR_SWATCHES[byName.size % DEFAULT_COLOR_SWATCHES.length],
        })
        byName.set(key, group)
      }
      await repo.saveItem({ id: item.id, groupId: group.id, group: null })
    }
  },

  // ---- Categories ------------------------------------------------------

  // Categories are either synced (shared across your signed-in devices) or
  // local to this device. A new one syncs only when someone is signed in —
  // the same default items use — so categories made offline never leak into
  // the account later. Records from before this existed have no flag and
  // count as synced (see isCategorySynced).
  saveCategory: async (categoryPartial) => {
    const input =
      !categoryPartial.id && categoryPartial.syncEnabled === undefined
        ? { ...categoryPartial, syncEnabled: Boolean(useAuthStore.getState().user) }
        : categoryPartial
    const saved = await repo.saveCategory(input)
    await get().refreshCategories()
    return saved
  },

  /** Persists a new category order — `orderedIds` is the full list, first to last. */
  reorderCategories: async (orderedIds) => {
    const byId = new Map(get().categories.map((c) => [c.id, c]))
    set({ categories: orderedIds.map((id, i) => ({ ...byId.get(id), order: i })).filter((c) => c.id) })
    for (const [i, id] of orderedIds.entries()) {
      if (byId.get(id) && byId.get(id).order !== i) await repo.saveCategory({ id, order: i })
    }
    await get().refreshCategories()
  },

  deleteCategory: async (categoryId) => {
    await repo.deleteCategory(categoryId)
    await get().refreshCategories()
    await get().refreshItems()
  },

  // ---- Sleep -------------------------------------------------------------

  /**
   * Sets tonight's sleep as a normal scheduled item (bedtime + computed
   * duration) so it renders on the day grid like anything else — including
   * running past midnight via the overnight-continuation rendering. Reuses
   * a single "Sleep" item/category across calls rather than creating a new
   * one each time.
   * @param {{date: string, bedtime: string, wakeTime: string, recurring: boolean}} args
   */
  setSleepSchedule: async ({ date, bedtime, wakeTime, recurring }) => {
    const bedMinutes = timeStrToMinutes(bedtime)
    const wakeMinutes = timeStrToMinutes(wakeTime)
    const durationMinutes =
      wakeMinutes <= bedMinutes ? 1440 - bedMinutes + wakeMinutes : wakeMinutes - bedMinutes

    let sleepCategory = get().categories.find((c) => c.name === SLEEP_CATEGORY_NAME)
    if (!sleepCategory) {
      sleepCategory = await repo.saveCategory({
        name: SLEEP_CATEGORY_NAME,
        color: SLEEP_CATEGORY_COLOR,
        syncEnabled: Boolean(useAuthStore.getState().user),
      })
      await get().refreshCategories()
    }

    let sleepItem = get().items.find((i) => i.title === SLEEP_ITEM_TITLE)
    if (!sleepItem) {
      sleepItem = await repo.saveItem({
        title: SLEEP_ITEM_TITLE,
        categoryId: sleepCategory.id,
        durationMinutes,
        isUnscheduled: true,
      })
      await get().refreshItems()
    }

    if (recurring) {
      await get().updateItem(sleepItem.id, {
        durationMinutes,
        categoryId: sleepCategory.id,
        recurrence: {
          freq: 'daily',
          interval: 1,
          byWeekday: null,
          startDate: date,
          endDate: null,
          time: bedtime,
        },
        isUnscheduled: false,
      })
    } else {
      await get().updateItem(sleepItem.id, { durationMinutes, categoryId: sleepCategory.id, recurrence: null })
      await get().scheduleItemOnDate(sleepItem.id, date, { time: bedtime })
    }
  },

  // ---- Journal -----------------------------------------------------------

  saveJournalForDate: async (date, patch) => {
    const journal = await repo.saveJournal({ date, ...patch })
    set((s) => ({
      journalsByDate: { ...s.journalsByDate, [date]: journal },
      allJournals: [...s.allJournals.filter((j) => j.date !== date), journal],
    }))
    return journal
  },

  // One +1/-1 tap on a person's mood tally. Taps are queued so rapid presses
  // each read the previous one's result instead of overwriting it.
  adjustMoodTally: (date, who, kind, delta) => {
    const run = async () => {
      const current = await repo.getJournalForDate(date)
      return get().saveJournalForDate(date, { moodTally: adjustTally(current?.moodTally, who, kind, delta) })
    }
    const next = moodTallyQueue.then(run, run)
    moodTallyQueue = next.catch(() => {})
    return next
  },

  // ---- Search --------------------------------------------------------------

  search: async (query) => repo.searchItems(query),
}))
