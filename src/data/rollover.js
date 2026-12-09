import * as repo from './index.js'
import * as raw from './indexedDbRepository.js'
import { timeStrToMinutes, toDateStr } from '../utils/dateUtils.js'

// Rollover is derived bookkeeping, not a user edit: every device reaches the
// same finalized status from the same percent values on its own. So its writes
// go straight to the local DB (never pushed to the cloud) and keep the
// record's existing `updatedAt`. Otherwise a device holding a stale copy — e.g.
// a freshly signed-in desktop that rolls over before its first sync — would
// stamp "now" on a ghost/uncompleted day and win last-write-wins against the
// cloud's newer, genuinely completed version.
const KEEP_TS = { preserveTimestamp: true }

/**
 * Lazy, idempotent end-of-day rollover pass. Safe to call repeatedly (app
 * bootstrap, view mount, window focus, interval) — only ever advances
 * instances forward, never re-processes already-finalized days.
 *
 * Each instance tracks its own percentComplete — recurring items need every
 * occurrence's progress tracked independently, not one shared value on the
 * item. For every non-finalized instance with date <= today (oldest first):
 *  1. Activate: if startPercent is unset, snapshot the instance's own
 *     percentComplete as the value "carried into" that day.
 *  2. Finalize (only when date < today, never for today): compare the
 *     instance's current percentComplete to startPercent to classify the day
 *     as completed / worked_on / ghost, lock the instance, and — if not
 *     completed and the item isn't recurring — return the item to the
 *     backlog (isUnscheduled: true), syncing the item's percentComplete to
 *     the instance's so the backlog reflects the real last-known progress.
 * @param {string} today - 'YYYY-MM-DD'
 */
export async function runRollover(today) {
  const pending = await repo.getPendingInstancesThrough(today)
  let changed = false

  for (const instance of pending) {
    const item = await repo.getItem(instance.itemId)
    if (!item) continue

    let next = instance
    if (next.startPercent === null) {
      next = await raw.saveInstance({ ...next, startPercent: next.percentComplete }, KEEP_TS)
    }

    // Today's own instance that has already ended with no progress is a ghost
    // right now (see getDisplayStatus) — so, like a past ghost, a non-recurring
    // item goes back to the backlog straight away instead of waiting for
    // midnight. The instance stays on today's grid (shown as a ghost) until the
    // day rolls over; acting on it again clears the flag (clearUnscheduledFlag).
    if (
      next.date === today &&
      !item.recurrence &&
      !item.isUnscheduled &&
      getDisplayStatus(next, next.durationMinutes ?? item.durationMinutes ?? 0) === 'ghost'
    ) {
      await raw.saveItem(
        { ...item, isUnscheduled: true, percentComplete: next.percentComplete, order: -Date.now() },
        KEEP_TS,
      )
      changed = true
    }

    if (next.date < today) {
      const currentPercent = next.percentComplete
      let status
      if (currentPercent >= 100) status = 'completed'
      else if (currentPercent > next.startPercent) status = 'worked_on'
      else status = 'ghost'

      await raw.saveInstance(
        {
          ...next,
          status,
          finalPercent: currentPercent,
          finalized: true,
        },
        KEEP_TS,
      )

      if (status !== 'completed' && !item.recurrence && !item.isUnscheduled) {
        // Land it at the top of the backlog (negative order sorts ahead of
        // every positive one) so a task that fell off the calendar is the
        // first thing seen, not buried at the bottom.
        await raw.saveItem(
          {
            ...item,
            isUnscheduled: true,
            percentComplete: currentPercent,
            order: -Date.now(),
          },
          KEEP_TS,
        )
      }
      changed = true
    }
  }
  return changed
}

/**
 * Live display status for an instance, without waiting for it to be
 * finalized. Finalized instances return their locked-in historical status.
 *
 * An instance with no progress turns into a 'ghost' the moment its end time
 * passes (start + duration; a reminder ends at its time) — the same label the
 * rollover will lock in at midnight — rather than waiting for the day to end.
 * @param {import('./types.js').ScheduledInstance} instance
 * @param {number} [durationMinutes] - the occurrence's length (instance's own, else its item's)
 * @param {Date} [now]
 * @returns {'completed'|'worked_on'|'ghost'|'in_progress'|'pending'}
 */
export function getDisplayStatus(instance, durationMinutes = 0, now = new Date()) {
  if (instance.finalized) return instance.status
  if (instance.percentComplete >= 100) return 'completed'
  if (instance.startPercent != null && instance.percentComplete > instance.startPercent) {
    return 'in_progress'
  }
  // No baseline recorded yet: any progress at all is progress made on this day.
  if (instance.startPercent == null && instance.percentComplete > 0) return 'in_progress'
  return hasEnded(instance, durationMinutes, now) ? 'ghost' : 'pending'
}

function hasEnded(instance, durationMinutes, now) {
  if (!instance.date) return false
  const today = toDateStr(now)
  if (instance.date < today) return true
  if (instance.date > today || !instance.time) return false
  return timeStrToMinutes(instance.time) + (durationMinutes || 0) <= now.getHours() * 60 + now.getMinutes()
}
