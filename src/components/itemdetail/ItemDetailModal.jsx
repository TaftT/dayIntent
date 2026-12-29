import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Modal } from '../shared/Modal.jsx'
import { ConfirmModal } from '../shared/ConfirmModal.jsx'
import { moveDistanceMinutes, movePenalty } from '../../utils/scoring.js'
import { loadScoringSettings } from '../../utils/scoringSettings.js'
import { Button } from '../shared/Button.jsx'
import { ToggleButton } from '../shared/ToggleButton.jsx'
import { InfoTip } from '../shared/InfoTip.jsx'
import { DurationStepper } from './DurationStepper.jsx'
import { DaysStepper } from './DaysStepper.jsx'
import { StartTimeEditor } from './StartTimeEditor.jsx'
import { PercentCompleteSlider } from './PercentCompleteSlider.jsx'
import { CategoryPicker } from './CategoryPicker.jsx'
import { RecurrenceEditor } from './RecurrenceEditor.jsx'
import { pruneBreaks } from '../../data/recurrence.js'
import { GroupSection } from './GroupSection.jsx'
import { GoogleCalendarButton } from './GoogleCalendarButton.jsx'
import { RichTextEditor } from '../shared/RichTextEditor.jsx'
import { PlaceSearch } from '../weather/PlaceSearch.jsx'
import { useWeatherStore } from '../../store/useWeatherStore.js'
import { useItem } from '../../hooks/useItem.js'
import { useInstance } from '../../hooks/useInstance.js'
import { useEntityStore } from '../../store/useEntityStore.js'
import { useAppStore } from '../../store/useAppStore.js'
import { useAuthStore } from '../../store/useAuthStore.js'
import { useAiAvailability } from '../ai/useAiAvailability.js'
import { todayStr } from '../../utils/dateUtils.js'

// An all-day item's duration is stored as whole days packed into
// durationMinutes (days * 1440) so it rides the same field as every other
// duration through save, sync, and rendering.
const MINUTES_PER_DAY = 1440
const allDayDaysFromMinutes = (minutes) => Math.max(1, Math.round((minutes || MINUTES_PER_DAY) / MINUTES_PER_DAY))

export function ItemDetailModal({ itemId, instanceId, date, time, initialTitle, initialCategoryId, initialDuration, initialAllDay = false, showGoToDay = false }) {
  const existingItem = useItem(itemId)
  const instance = useInstance(instanceId)
  const closeModal = useAppStore((s) => s.closeModal)
  const openModal = useAppStore((s) => s.openModal)
  const flashItem = useAppStore((s) => s.flashItem)
  const navigate = useNavigate()
  const instancesForGoTo = useEntityStore((s) => s.allInstances)
  const signedIn = useAuthStore((s) => Boolean(s.user))
  const createItem = useEntityStore((s) => s.createItem)
  const updateItem = useEntityStore((s) => s.updateItem)
  const splitSeriesFrom = useEntityStore((s) => s.splitSeriesFrom)
  const deleteItem = useEntityStore((s) => s.deleteItem)
  const deleteInstanceAndOrphan = useEntityStore((s) => s.deleteInstanceAndOrphan)
  const scheduleItemOnDate = useEntityStore((s) => s.scheduleItemOnDate)
  const unscheduleInstance = useEntityStore((s) => s.unscheduleInstance)
  const deleteInstanceOnly = useEntityStore((s) => s.deleteInstanceOnly)
  const deleteFutureSeries = useEntityStore((s) => s.deleteFutureSeries)
  const moveInstanceTime = useEntityStore((s) => s.moveInstanceTime)
  const moveInstanceDate = useEntityStore((s) => s.moveInstanceDate)
  const setInstancePercentComplete = useEntityStore((s) => s.setInstancePercentComplete)
  const setInstanceNotes = useEntityStore((s) => s.setInstanceNotes)
  const setInstanceJournalExcluded = useEntityStore((s) => s.setInstanceJournalExcluded)
  const setJournalExcludedForItem = useEntityStore((s) => s.setJournalExcludedForItem)
  const setInstanceLocked = useEntityStore((s) => s.setInstanceLocked)
  const setLockedForItem = useEntityStore((s) => s.setLockedForItem)
  const setInstanceDuration = useEntityStore((s) => s.setInstanceDuration)
  const setInstanceOverrides = useEntityStore((s) => s.setInstanceOverrides)

  const isCreate = !itemId

  const [title, setTitle] = useState(instance?.titleOverride ?? existingItem?.title ?? initialTitle ?? '')
  // Duration lives on the template (existingItem) by default, but once an
  // occurrence has its own override (see setInstanceDuration / "Save for
  // all" below) the instance's own value takes precedence for that one day.
  const [durationMinutes, setDurationMinutes] = useState(
    instance ? instance.durationMinutes : (existingItem ? existingItem.durationMinutes : (initialDuration ?? (initialAllDay ? MINUTES_PER_DAY : 30)))
  )
  // Notes live on the instance once an item is scheduled — each occurrence
  // of a recurring series gets its own, same reasoning as percent complete.
  // Only a plain (unscheduled) backlog item's notes live on the item itself.
  const [notes, setNotes] = useState(instance ? instance.notes : (existingItem?.notes ?? ''))
  const [categoryId, setCategoryId] = useState(
    instance?.categoryIdOverride !== undefined ? instance.categoryIdOverride : (existingItem?.categoryId ?? initialCategoryId ?? null)
  )
  // Progress lives on the instance once an item is scheduled — each
  // occurrence of a recurring series tracks its own completion. Only a
  // plain (unscheduled) backlog item's percent lives on the item itself.
  const [percentComplete, setPercentComplete] = useState(
    instance ? instance.percentComplete : (existingItem?.percentComplete ?? 0)
  )
  // Whether this occurrence's notes show in the journal (instances only).
  const [inJournal, setInJournalState] = useState(!instance?.journalExcluded)
  // Whether the toggle was touched: a series-wide save then applies the choice
  // to every occurrence even if this one already matched it.
  const [journalTouched, setJournalTouched] = useState(false)
  const setInJournal = (v) => {
    setInJournalState(v)
    setJournalTouched(true)
  }
  // Pinned: no dragging, and moving/deleting asks first (and moves cost more).
  const [locked, setLocked] = useState(Boolean(instance?.locked))
  // A confirmation waiting on the user: { title, message, confirmLabel, run }.
  const [pendingConfirm, setPendingConfirm] = useState(null)
  const [isAllDay, setIsAllDay] = useState(instance ? instance.isAllDay : (existingItem?.isAllDay ?? initialAllDay))
  const [scheduledDate, setScheduledDate] = useState(instance?.date ?? date ?? todayStr())
  const [startTime, setStartTime] = useState(instance?.time ?? time ?? '09:00')
  const [recurrence, setRecurrence] = useState(existingItem?.recurrence ?? null)
  const [isHabit, setIsHabit] = useState(existingItem?.isHabit ?? false)
  // New items default to syncing only when signed in (the toggle below is
  // hidden while signed out); an item created offline stays local-only and
  // won't be pushed to the cloud on a later sign-in.
  const [syncEnabled, setSyncEnabled] = useState(existingItem?.syncEnabled ?? signedIn)
  const [groupId, setGroupId] = useState(existingItem?.groupId ?? '')
  // Private from the AI planner: never sent to the AI (see src/ai/buildAiContext.js).
  const [dueDate, setDueDate] = useState(existingItem?.dueDate ?? '')
  const [aiExcluded, setAiExcluded] = useState(Boolean(existingItem?.aiExcluded))
  const aiAvailable = useAiAvailability().enabled
  // Where it happens; the day view shows that place's weather while it's on.
  const [location, setLocation] = useState(
    instance?.locationOverride !== undefined ? instance.locationOverride : (existingItem?.location ?? null),
  )
  const weatherEnabled = useWeatherStore((s) => s.settings.enabled)
  // When this task was last sent to Google Calendar (see GoogleCalendarButton).
  const [googleSharedAt, setGoogleSharedAt] = useState(existingItem?.googleSharedAt ?? null)
  const [error, setError] = useState('')
  // The ref blocks a second save in the same tick (before `saving` re-renders);
  // the state drives the disabled/spinner buttons.
  const [saving, setSaving] = useState(false)
  const savingRef = useRef(false)
  // Notes, recurrence, habit, sync and links stay tucked away until asked for.
  // Starts open when anything inside has already been set, so existing values
  // are never hidden; otherwise stays collapsed.
  const [showMore, setShowMore] = useState(
    () =>
      Boolean(recurrence) ||
      Boolean(existingItem?.groupId) ||
      Boolean(existingItem?.aiExcluded) ||
      Boolean(existingItem?.dueDate) ||
      Boolean(existingItem?.googleSharedAt) ||
      Boolean(existingItem?.location) ||
      isHabit ||
      (!isCreate && percentComplete > 0) ||
      notes.replace(/<[^>]*>|&nbsp;/g, '').trim() !== '' ||
      Boolean(existingItem && (existingItem.parentIds?.length || existingItem.childIds?.length)) ||
      (!isCreate && syncEnabled !== signedIn)
  )

  // Deleting one occurrence of a recurring series is ambiguous — "delete"
  // could mean just this day or the whole series — so a recurring item
  // being edited from a specific instance gets both options spelled out
  // instead of a single Delete button. The same ambiguity applies to
  // duration/all-day: "Save" below only ever touches this one occurrence;
  // "Save for all" is the explicit opt-in to change the series' template.
  const isRecurringInstance = !isCreate && instanceId && existingItem?.recurrence

  // `scope` only matters for a recurring-instance edit (everywhere else there's
  // one Save): 'this' changes just this occurrence, 'future' applies the edit
  // to this occurrence and every later one (earlier ones keep their old
  // values), 'all' changes the whole series, past included.
  // `percentOverride` lets "Mark complete" save 100% in the same call —
  // state set just before handleSave wouldn't be visible to it yet.
  const handleSave = async (scope = 'this', percentOverride = null, confirmedLocked = false) => {
    if (savingRef.current) return
    const applyToSeries = scope !== 'this'
    const percent = percentOverride ?? percentComplete
    if (!title.trim()) {
      setError('Title is required')
      return
    }
    if (!scheduledDate) {
      setError('Pick a valid date')
      return
    }
    // A locked occurrence can't have its date/time changed without an explicit
    // OK, which also spells out the (larger) cost.
    const wasLocked = Boolean(instance?.locked)
    const movesLocked =
      Boolean(instanceId) && wasLocked && (scheduledDate !== instance?.date || (!isAllDay && startTime !== instance?.time))
    if (movesLocked && applyToSeries && startTime !== instance?.time) {
      setError('This event is locked — unlock it to change the whole series’ time')
      return
    }
    if (movesLocked && !confirmedLocked) {
      const settings = loadScoringSettings()
      const minutes = moveDistanceMinutes(instance.date, instance.isAllDay ? null : instance.time, scheduledDate, isAllDay ? null : startTime)
      const cost = movePenalty({ minutes, locked: true }, settings)
      setPendingConfirm({
        title: 'Move a locked item?',
        message: `This item is locked. Moving it will cost about ${cost} points (${settings.lockedMultiplier}× the usual).`,
        confirmLabel: 'Move it',
        run: () => handleSave(scope, percentOverride, true),
      })
      return
    }
    // Duration/all-day live on the item as the series' template. Editing one
    // occurrence defaults to changing just that occurrence (scopeToInstance)
    // — the template payload sent to updateItem below keeps the template's
    // existing values untouched, and setInstanceDuration patches the
    // instance directly instead. "Save for all" (applyToSeries) skips that
    // and lets the real edited values flow into the template payload as
    // usual, which updateItem then applies to every future occurrence.
    const scopeToInstance = isRecurringInstance && !applyToSeries
    // Notes are excluded here when editing a specific instance — they live
    // on the instance in that case (added back into the item payload only
    // for a plain, unscheduled item below).
    //
    // The series' own regular time (recurrence.time) must not be derived
    // from startTime when editing just ONE occurrence (plain "Save"):
    // startTime is seeded from that instance's own time, which can differ
    // from the series' regular time whenever this occurrence was previously
    // moved. Overwriting the rule's time with a one-off occurrence's time
    // would look like a recurrence change and trigger a full regeneration,
    // wiping out any other occurrence that had been individually moved.
    // "Save for all" (applyToSeries) is the explicit opt-in to change the
    // series' regular time — there, startTime IS the new series time.
    // An item that is only now being made repeating has no regular time yet:
    // it takes this one's, or the series would come out all day.
    const recurrenceTime =
      !instanceId || applyToSeries || !existingItem?.recurrence ? (isAllDay ? null : startTime) : (recurrence?.time ?? null)
    // An all-day item carries its length as whole days (days * 1440); coerce
    // here so an untouched stepper (still holding null from old data) still
    // saves a valid 1-day span.
    const effectiveDuration = isAllDay
      ? allDayDaysFromMinutes(durationMinutes) * MINUTES_PER_DAY
      : durationMinutes
    const payload = {
      // Title/category are series-wide on the item; a plain "Save" keeps the
      // item's values and stores the edit as a per-occurrence override instead.
      title: scopeToInstance ? existingItem.title : title.trim(),
      durationMinutes: scopeToInstance ? existingItem.durationMinutes : effectiveDuration,
      categoryId: scopeToInstance ? existingItem.categoryId : categoryId,
      isAllDay: scopeToInstance ? existingItem.isAllDay : isAllDay,
      recurrence: recurrence
        ? pruneBreaks(
            { ...recurrence, startDate: recurrence.startDate ?? scheduledDate, time: recurrenceTime },
            todayStr(),
          )
        : null,
      isHabit: recurrence ? isHabit : false,
      syncEnabled,
      groupId: groupId || null,
      aiExcluded,
      // A deadline belongs to the task itself, so a one-occurrence edit keeps the series' value.
      dueDate: scopeToInstance ? (existingItem.dueDate ?? null) : dueDate || null,
      googleSharedAt,
      // Like title/category: a plain "Save" keeps the series' place and stores the edit on this occurrence.
      location: scopeToInstance ? (existingItem.location ?? null) : location,
    }

    savingRef.current = true
    setSaving(true)
    try {
      if (isCreate) {
        const saved = await createItem({ ...payload, notes, isUnscheduled: true })
        if (recurrence) {
          await updateItem(saved.id, { recurrence: payload.recurrence, isUnscheduled: false })
        } else if (date) {
          await scheduleItemOnDate(saved.id, scheduledDate, { time: startTime, isAllDay })
        }
      } else if (instanceId) {
        // Instance-specific changes (which day/time this one occurrence
        // falls on, its own progress) go first and are independent of the
        // series — moving this occurrence must not depend on, or be undone
        // by, the item-level save below.
        const dateChanged = scheduledDate !== instance?.date
        if (dateChanged) {
          await moveInstanceDate(instanceId, scheduledDate, {
            confirmedLocked,
            toTime: !applyToSeries && !isAllDay ? startTime : undefined,
          })
        }
        // Plain "Save" moves just this occurrence's time. "Save for all"
        // instead flows startTime into recurrence.time above, so updateItem
        // regenerates every future occurrence at the new time — no per-
        // instance move needed (and doing one here would be undone anyway).
        if (!applyToSeries && !isAllDay && startTime !== instance?.time) {
          await moveInstanceTime(instanceId, startTime, { confirmedLocked, record: !dateChanged })
        }
        // After the moves, so unlocking and moving in one save still counts
        // (and is confirmed) as moving a locked item.
        // "This & future" / "All events" carry the lock across the series. (Done
        // before any series split below, while the occurrences are still this item's.)
        if (locked !== wasLocked) {
          if (scope === 'this') await setInstanceLocked(instanceId, locked)
          else await setLockedForItem(itemId, locked, scope === 'future' ? scheduledDate : null)
        }
        if (percent !== instance?.percentComplete) {
          await setInstancePercentComplete(instanceId, percent)
        }
        if (notes !== instance?.notes) {
          await setInstanceNotes(instanceId, notes)
        }
        // "This" applies right away. "This & future" applies before the split
        // below, while the occurrences still belong to this item. "All events"
        // applies after the item save instead (see below), because that save
        // can regenerate future occurrences and would wipe the setting.
        const journalChanged = inJournal === Boolean(instance?.journalExcluded)
        if (scope === 'this') {
          if (journalChanged) await setInstanceJournalExcluded(instanceId, !inJournal)
        } else if (scope === 'future' && (journalChanged || journalTouched)) {
          await setJournalExcludedForItem(itemId, !inJournal, scheduledDate)
        }
        // Always write the edited occurrence's own duration, whatever the scope:
        // updateItem below only carries a template change to occurrences that
        // aren't finalized yet, so a past day (or any finished one) would
        // otherwise silently keep its old length.
        if (effectiveDuration !== instance?.durationMinutes || isAllDay !== instance?.isAllDay) {
          await setInstanceDuration(instanceId, effectiveDuration, isAllDay)
        }
        if (scopeToInstance) {
          await setInstanceOverrides(instanceId, { title: title.trim(), categoryId, location })
        }
        if (scope === 'future') await splitSeriesFrom(itemId, scheduledDate, payload)
        else await updateItem(itemId, payload)
        // A series-wide edit means this occurrence follows the series again.
        if (applyToSeries && instance?.locationOverride !== undefined) await clearInstanceLocationOverride(instanceId)
        if (scope === 'all' && (inJournal === Boolean(instance?.journalExcluded) || journalTouched)) {
          await setJournalExcludedForItem(itemId, !inJournal, null)
        }
      } else {
        // Remember the pre-completion percent so "Mark incomplete" can restore it.
        const before = existingItem?.percentComplete ?? 0
        let percentBeforeComplete = existingItem?.percentBeforeComplete ?? null
        if (percent >= 100 && before < 100) percentBeforeComplete = before
        else if (percent < 100) percentBeforeComplete = null
        await updateItem(itemId, { ...payload, percentComplete: percent, percentBeforeComplete, notes })
      }
      closeModal()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong saving this item')
      savingRef.current = false
      setSaving(false)
    }
  }

  // Closing without saving still keeps notes typed for this one occurrence
  // (everything else typed is discarded, as before). Notes live on the
  // occurrence, so this never touches the rest of the series.
  const handleClose = async () => {
    if (savingRef.current) return
    if (instanceId && !isCreate && notes !== (instance?.notes ?? '')) {
      savingRef.current = true
      try {
        await setInstanceNotes(instanceId, notes)
      } catch {
        // Closing must always work; a failed notes save just isn't kept.
      }
    }
    closeModal()
  }

  // Deleting or unscheduling a locked occurrence asks first.
  const confirmIfLocked = (fn) => () =>
    instance?.locked
      ? setPendingConfirm({
          title: 'Change a locked item?',
          message: 'This item is locked. Are you sure you want to remove it?',
          confirmLabel: 'Continue',
          run: fn,
        })
      : fn()

  const handleLockToggle = (next) => {
    if (next || !instance?.locked) return setLocked(next)
    setPendingConfirm({
      title: 'Unlock this item?',
      message: 'It will be draggable again. Moves while it was locked still count against your score.',
      confirmLabel: 'Unlock',
      run: () => setLocked(false),
    })
  }

  const handleDelete = async () => {
    // Opened from a specific day: delete that day (even a past, finalized one).
    // A backlog-only item has no day, so it's the item delete (which keeps any
    // finalized history).
    if (instanceId) await deleteInstanceAndOrphan(instanceId)
    else await deleteItem(itemId)
    closeModal()
  }

  const handleDeleteThisInstance = async () => {
    await deleteInstanceOnly(instanceId)
    closeModal()
  }

  const handleDeleteSeries = async () => {
    // Anchor on the occurrence this modal was opened from — "delete series"
    // removes this one and every later occurrence, keeping earlier history.
    await deleteFutureSeries(itemId, instance?.date ?? date ?? todayStr())
    closeModal()
  }

  const handleUnschedule = async () => {
    await unscheduleInstance(instanceId)
    closeModal()
  }

  const effectiveDurationForShare = allDayDaysFromMinutes(durationMinutes) * MINUTES_PER_DAY

  // What "Add to Google Calendar" sends. Opened from the day view the modal is
  // handed the day (or the occurrence) and the form fields are the truth. Opened
  // from the backlog list it has neither, so a scheduled task falls back to its
  // own next occurrence — otherwise the button was disabled for exactly those.
  const allInstances = useEntityStore((s) => s.allInstances)
  const nextOccurrence =
    existingItem && !existingItem.isUnscheduled && !date && !instance
      ? allInstances
          .filter((i) => i.itemId === existingItem.id && !i.finalized)
          .sort((a, b) => a.date.localeCompare(b.date))[0]
      : null
  const shareTask = nextOccurrence
    ? {
        title,
        notes,
        date: nextOccurrence.date,
        time: nextOccurrence.time,
        durationMinutes: nextOccurrence.durationMinutes ?? durationMinutes,
        isAllDay: nextOccurrence.isAllDay,
        recurrence,
      }
    : {
        title,
        notes,
        date: date || instance ? scheduledDate : null,
        time: startTime,
        durationMinutes: isAllDay ? effectiveDurationForShare : durationMinutes,
        isAllDay,
        recurrence,
      }

  const handleAllDayChange = (next) => {
    setIsAllDay(next)
    // Switching in/out of all-day swaps the meaning of the duration field, so
    // reset it to a sane default for the new mode unless it already holds a
    // value that fits.
    if (next) {
      setDurationMinutes((d) => (d && d % MINUTES_PER_DAY === 0 ? d : MINUTES_PER_DAY))
    } else {
      setDurationMinutes((d) => (d && d % MINUTES_PER_DAY === 0 ? 30 : (d ?? 30)))
    }
  }

  const footer = (
    <>
      {isRecurringInstance ? (
        <>
          <Button variant="danger" onClick={confirmIfLocked(handleDeleteThisInstance)}>
            Delete this event
          </Button>
          <Button variant="danger" onClick={confirmIfLocked(handleDeleteSeries)} title="Removes this occurrence and every later one — earlier occurrences are kept">
            Delete series
          </Button>
        </>
      ) : null}
      {!isCreate && instanceId && !existingItem?.recurrence && (
        <Button variant="subtle" onClick={confirmIfLocked(handleUnschedule)}>
          Unschedule
        </Button>
      )}
      <Button variant="subtle" onClick={handleClose}>
        {instanceId && !isCreate ? 'Close' : 'Cancel'}
      </Button>
    </>
  )

  // "Go to": for a task that's on the calendar, jump to its day with the task
  // highlighted — the occurrence being edited, else its next one, else its
  // latest. (Leaving closes this form, like the ✕ does.)
  const goToDate = (() => {
    if (!existingItem || existingItem.isUnscheduled) return null
    if (instance) return instance.date
    const mine = instancesForGoTo
      .filter((i) => i.itemId === existingItem.id)
      .sort((a, b) => a.date.localeCompare(b.date))
    if (mine.length === 0) return null
    return (mine.find((i) => !i.finalized) ?? mine[mine.length - 1]).date
  })()
  const handleGoTo = () => {
    closeModal()
    flashItem(itemId)
    navigate(`/day/${goToDate}`)
  }
  // Opened from the year view to add something: a way to just open that day instead.
  const handleGoToDay = () => {
    closeModal()
    navigate(`/day/${scheduledDate}`)
  }

  // The header button always saves just this event; the extra scopes
  // ("This & future", "All events") live in the buttons at the bottom.
  const saveButton = (
    <Button variant="primary" loading={saving} onClick={() => handleSave('this')}>
      Save
      {isRecurringInstance && (
        <small style={{ display: 'block', fontSize: '0.65em', fontWeight: 400, opacity: 0.85 }}>
          this event
        </small>
      )}
    </Button>
  )

  return (
    <>
    <Modal
      title={isCreate ? 'New Item' : 'Edit Item'}
      onClose={handleClose}
      headerAction={
        <div className="modal-header-actions">
          {isCreate && showGoToDay && (
            <Button variant="subtle" onClick={handleGoToDay} title="Open this day instead of adding an item">
              Go to day
            </Button>
          )}
          {goToDate && (
            <Button variant="subtle" onClick={handleGoTo} title="Open this task on its day">
              Go to
            </Button>
          )}
          {saveButton}
        </div>
      }
    >
      <div className="item-detail-form">
        <input
          type="text"
          className="title-input"
          placeholder="Title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          autoFocus={isCreate}
        />
        {error && <div className="form-error">{error}</div>}

        <CategoryPicker categoryId={categoryId} onChange={setCategoryId} syncedOnly={signedIn && syncEnabled} />

        <div className="scheduled-info-row">
          {date && (
            <input
              type="date"
              className="scheduled-date-input"
              value={scheduledDate}
              onChange={(e) => setScheduledDate(e.target.value)}
              aria-label="Scheduled date"
            />
          )}
          {date && isRecurringInstance && (
            <InfoTip label="About changing the date or time">
              Changing the date only moves this occurrence. Changing the time moves just this
              occurrence on "Save", or the series' regular time from this event on ("This & future") or for every event ("All events").
            </InfoTip>
          )}
          <ToggleButton pressed={isAllDay} onChange={handleAllDayChange}>
            All day
          </ToggleButton>
          {instanceId && (
            <ToggleButton pressed={locked} onChange={handleLockToggle}>
              🔒 Lock
            </ToggleButton>
          )}
        </div>
        {/* Own line: date + time + toggle together are wider than a phone, which
            pushed "All day" onto a line by itself. */}
        {date && !isAllDay && (
          <div className="scheduled-info-row">
            <StartTimeEditor time={startTime} onChange={setStartTime} />
          </div>
        )}
        {isAllDay ? (
          <DaysStepper
            days={allDayDaysFromMinutes(durationMinutes)}
            onChange={(d) => setDurationMinutes(d * MINUTES_PER_DAY)}
            info={isRecurringInstance ? (
              <InfoTip label="About changing the duration">
                Duration/all-day changes only apply to this occurrence — use "This & future" or "All events" at the bottom of the form to change more than this one.
              </InfoTip>
            ) : null}
          />
        ) : (
          <DurationStepper
            durationMinutes={durationMinutes}
            onChange={setDurationMinutes}
            startTime={date ? startTime : null}
            info={isRecurringInstance ? (
              <InfoTip label="About changing the duration">
                Duration/all-day changes only apply to this occurrence — use "This & future" or "All events" at the bottom of the form to change more than this one.
              </InfoTip>
            ) : null}
          />
        )}
        {!isCreate && percentComplete >= 100 && (
          <Button
            variant="subtle"
            loading={saving}
            onClick={() => {
              // Back to where it was before being completed (0 if unknown).
              const prev = (instanceId ? instance : existingItem)?.percentBeforeComplete
              const restored = prev != null && prev < 100 ? prev : 0
              setPercentComplete(restored)
              handleSave('this', restored)
            }}
          >
            ↺ Mark incomplete
          </Button>
        )}
        {!isCreate && percentComplete < 100 && (
          <Button variant="success" loading={saving} onClick={() => { setPercentComplete(100); handleSave('this', 100) }}>
            ✓ Mark complete
          </Button>
        )}

        <button
          type="button"
          className="btn btn-subtle more-options-toggle"
          aria-expanded={showMore}
          onClick={() => setShowMore((v) => !v)}
        >
          {showMore ? 'Fewer options ▴' : 'More options ▾'}
        </button>

        {showMore && (
          <>
          {!isCreate && (
            <PercentCompleteSlider percentComplete={percentComplete} onChange={setPercentComplete} />
          )}

          <RichTextEditor value={notes} onChange={setNotes} className="notes-editor" placeholder="Notes" />
          {!recurrence && (
            <label className="item-due">
              <span>Due date (optional)</span>
              <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
              {dueDate && (
                <button type="button" className="btn btn-subtle" onClick={() => setDueDate('')}>
                  Clear
                </button>
              )}
            </label>
          )}
          {instanceId && (
            <ToggleButton pressed={inJournal} onChange={setInJournal}>
              Show notes in journal
            </ToggleButton>
          )}

        {(weatherEnabled || location) && (
          <div className="item-location">
            {location ? (
              <div className="item-location-current">
                <span>📍 {location.label || `${location.lat}, ${location.lon}`}</span>
                <button type="button" className="icon-button" onClick={() => setLocation(null)} aria-label="Remove location">
                  ✕
                </button>
              </div>
            ) : (
              <PlaceSearch placeholder="📍 Location (for weather)" onPick={setLocation} />
            )}
            {isRecurringInstance && <p className="stats-section-hint">"This event" changes the location for this day only; "This & future" or "All events" change it for the series.</p>}
          </div>
        )}

          <RecurrenceEditor recurrence={recurrence} defaultStartDate={scheduledDate} onChange={setRecurrence} />

          {recurrence && (
            <ToggleButton pressed={isHabit} onChange={setIsHabit}>
              Track as habit
            </ToggleButton>
          )}

          <div className="item-detail-toggle-row">
            {signedIn && (
              <ToggleButton pressed={syncEnabled} onChange={setSyncEnabled}>
                Sync to cloud
              </ToggleButton>
            )}
              <GoogleCalendarButton
                task={shareTask}
                sharedAt={googleSharedAt}
                onShared={() => {
                  const now = new Date().toISOString()
                  setGoogleSharedAt(now)
                  // An existing task is marked right away (even if the form is never
                  // saved); a brand-new one is marked when it's saved.
                  if (itemId) updateItem(itemId, { googleSharedAt: now })
                }}
              />
          </div>

          <GroupSection groupId={groupId} onChange={setGroupId} />

          {aiAvailable && (
            <div className="item-detail-toggle-row">
              <ToggleButton pressed={aiExcluded} onChange={setAiExcluded}>
                Keep private from AI
              </ToggleButton>
              {!isCreate && !recurrence && (
                <button
                  type="button"
                  className="btn btn-subtle"
                  disabled={aiExcluded || existingItem?.aiExcluded}
                  title={aiExcluded ? 'Private tasks are never sent to the AI' : 'Ask the AI to split this task into steps'}
                  onClick={() => {
                    openModal('aiPlan', { taskId: itemId })
                  }}
                >
                  ✨ Break down with AI
                </button>
              )}
            </div>
          )}

          <div className="item-detail-actions">{footer}</div>
          </>
        )}

        {/* Same save as the header, repeated at the bottom so it's in reach
            after scrolling a long form. A recurring occurrence gets both
            choices side by side instead of a menu. */}
        <div className="item-detail-save-bottom">
          {isRecurringInstance ? (
            <>
              <Button variant="primary" loading={saving} onClick={() => handleSave('this')}>
                This event
              </Button>
              <Button
                variant="primary"
                disabled={saving}
                onClick={() => handleSave('future')}
                title="Applies the changes to this event and every later one; earlier events keep how they were"
              >
                This & future
              </Button>
              <Button
                variant="primary"
                disabled={saving}
                onClick={() => handleSave('all')}
                title="Applies the changes to every event in the series, including past ones"
              >
                All events
              </Button>
            </>
          ) : (
            <>
              {/* Never for a recurring item: this would remove the whole series. */}
              {!isCreate && !existingItem?.recurrence && (
                <Button
                  variant="danger"
                  disabled={saving}
                  onClick={() =>
                    setPendingConfirm({
                      title: 'Delete this item?',
                      message: instance?.locked
                        ? 'This item is locked. Are you sure you want to delete it?'
                        : 'This item will be removed.',
                      confirmLabel: 'Delete',
                      run: handleDelete,
                    })
                  }
                >
                  Delete
                </Button>
              )}
              <Button variant="primary" loading={saving} onClick={() => handleSave('this')}>
                Save
              </Button>
            </>
          )}
        </div>
      </div>
    </Modal>
    {pendingConfirm && (
      <ConfirmModal
        title={pendingConfirm.title}
        message={pendingConfirm.message}
        confirmLabel={pendingConfirm.confirmLabel}
        danger
        onConfirm={() => {
          const { run } = pendingConfirm
          setPendingConfirm(null)
          run()
        }}
        onCancel={() => setPendingConfirm(null)}
      />
    )}
    </>
  )
}
