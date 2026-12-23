import { describe, it, expect } from 'vitest'
import { buildAiContext, busyBlocksForDate, isAiVisible } from '../buildAiContext.js'

const today = '2026-12-21'
const item = (id, over = {}) => ({
  id,
  title: `Task ${id}`,
  durationMinutes: 30,
  notes: 'SECRET NOTES',
  categoryId: null,
  percentComplete: 0,
  groupId: null,
  parentIds: [],
  childIds: [],
  recurrence: null,
  isUnscheduled: true,
  isAllDay: false,
  archived: false,
  order: 0,
  syncEnabled: false,
  createdAt: '2026-12-01T10:00:00.000Z',
  updatedAt: '2026-12-01T10:00:00.000Z',
  ...over,
})
const base = (over = {}) => ({ items: [], instances: [], categories: [], groups: [], today, hideSynced: false, ...over })

describe('buildAiContext', () => {
  it('replaces ids with temporary ones and keeps backlog order as rank', () => {
    const items = [item('b', { order: 2 }), item('a', { order: 1 }), item('c', { order: 3 })]
    const { payload, idMap } = buildAiContext({ type: 'clean_backlog' }, base({ items }))
    expect(payload.tasks.map((t) => [t.id, t.title, t.rank])).toEqual([
      ['t1', 'Task a', 1],
      ['t2', 'Task b', 2],
      ['t3', 'Task c', 3],
    ])
    expect(idMap).toEqual({ t1: 'a', t2: 'b', t3: 'c' })
    expect(JSON.stringify(payload)).not.toContain('"a"')
  })

  it('sends notes as plain text, but never ids or other fields', () => {
    const items = [item('a', { notes: '<p>Due <b>Friday</b>&nbsp;&amp; call Sam</p><ul><li>x</li></ul>' })]
    const { payload } = buildAiContext({ type: 'clean_backlog' }, base({ items }))
    expect(payload.tasks[0].notes).toBe('Due Friday & call Sam x')
    expect(Object.keys(payload.tasks[0]).sort()).toEqual(['daysInBacklog', 'id', 'minutes', 'notes', 'percent', 'rank', 'title'])
    expect(JSON.stringify(payload)).not.toContain('"a"')
  })

  it('clips long notes and omits empty ones', () => {
    const items = [item('a', { notes: 'n'.repeat(2000), order: 1 }), item('b', { notes: '<p> </p>', order: 2 })]
    const t = buildAiContext({ type: 'clean_backlog' }, base({ items })).payload.tasks
    expect(t[0].notes).toHaveLength(500)
    expect(t[1].notes).toBeUndefined()
  })

  const WINDOW = { windowStart: `${today}T09:00`, windowEnd: '2026-12-23T18:00' }

  it('never sends the notes of a private task, in any request type', () => {
    const items = [item('p', { aiExcluded: true, notes: 'TOP SECRET' }), item('ok', { order: 2 })]
    for (const type of ['clean_backlog', 'assist']) {
      const built = buildAiContext({ type, ...WINDOW }, base({ items }))
      expect(JSON.stringify(built.payload)).not.toMatch(/TOP SECRET|Task p/)
    }
  })

  it('assist sends the window, a per-day busy list without titles, the profile, and due dates', () => {
    const items = [item('a', { notes: 'hi', dueDate: '2026-12-24' })]
    const instances = [{ id: 'i1', itemId: 'z', date: '2026-12-22', time: '13:00', durationMinutes: 60, title: 'Dentist', isAllDay: false, locked: true }]
    const { payload, idMap } = buildAiContext(
      { type: 'assist', instruction: 'plan', nowMinutes: 600, ...WINDOW },
      base({ items, instances, categories: [{ id: 'c1', name: 'Work' }], profile: 'I run at 6am' }),
    )
    expect(payload.windowStart).toBe(WINDOW.windowStart)
    expect(payload.days.map((d) => d.date)).toEqual(['2026-12-21', '2026-12-22', '2026-12-23'])
    expect(payload.days[0]).toMatchObject({ weekday: 'Monday' })
    expect(payload.days[1].busy).toEqual([{ start: '13:00', end: '14:00', pinned: true }])
    expect(JSON.stringify(payload)).not.toContain('Dentist')
    expect(payload.categories).toEqual(['Work'])
    expect(payload.profile).toBe('I run at 6am')
    expect(payload.tasks[0]).toMatchObject({ due: '2026-12-24', notes: 'hi' })
    expect(payload.nowMinutes).toBe(600)
    expect(idMap).toEqual({ t1: 'a' })
  })

  it('assist tells the AI which day the person is looking at, defaulting to today', () => {
    expect(buildAiContext({ type: 'assist', focusDate: '2026-12-22', ...WINDOW }, base()).payload.focusDate).toBe('2026-12-22')
    expect(buildAiContext({ type: 'assist', ...WINDOW }, base()).payload.focusDate).toBe(today)
    expect(buildAiContext({ type: 'assist', focusDate: 'soon', ...WINDOW }, base()).payload.focusDate).toBe(today)
  })

  it('assist rejects a window whose start is not before its end', () => {
    expect(buildAiContext({ type: 'assist', windowStart: '2026-12-22T10:00', windowEnd: '2026-12-22T10:00' }, base()).error).toBeTruthy()
    expect(buildAiContext({ type: 'assist' }, base()).error).toBeTruthy()
  })

  it('assist offers movable calendar items with titles and notes, and keeps the rest anonymous', () => {
    const items = [
      item('mv', { title: 'Write report', notes: '<p>due soon</p>', isUnscheduled: false, categoryId: 'c1', dueDate: '2026-12-24' }),
      item('pr', { title: 'Therapy', aiExcluded: true, isUnscheduled: false }),
      item('lk', { title: 'Meeting', isUnscheduled: false }),
      item('dn', { title: 'Done thing', isUnscheduled: false }),
    ]
    const inst = (id, itemId, time, over = {}) => ({ id, itemId, date: '2026-12-22', time, durationMinutes: 60, isAllDay: false, status: 'pending', finalized: false, percentComplete: 0, notes: '', ...over })
    const instances = [
      inst('i1', 'mv', '09:00', { notes: 'occurrence note' }),
      inst('i2', 'pr', '11:00'),
      inst('i3', 'lk', '13:00', { locked: true }),
      inst('i4', 'dn', '15:00', { status: 'completed', percentComplete: 100 }),
    ]
    const { payload, instanceMap } = buildAiContext({ type: 'assist', ...WINDOW }, base({ items, instances, categories: [{ id: 'c1', name: 'Work' }] }))
    expect(payload.scheduled).toEqual([
      { id: 's1', title: 'Write report', date: '2026-12-22', time: '09:00', minutes: 60, recurring: false, category: 'Work', notes: 'occurrence note', due: '2026-12-24' },
    ])
    expect(instanceMap).toEqual({ s1: { instanceId: 'i1', itemId: 'mv' } })
    // The movable one is not also a busy block; private, pinned and finished ones stay as anonymous busy time.
    expect(payload.days[1].busy.map((b) => b.start)).toEqual(['11:00', '13:00', '15:00'])
    expect(JSON.stringify(payload)).not.toMatch(/Therapy|Meeting|Done thing/)
  })

  it('leaves out private, archived, and locked-sync-hidden tasks', () => {
    const items = [
      item('ok', { order: 1 }),
      item('private', { order: 2, aiExcluded: true }),
      item('old', { order: 3, archived: true }),
      item('synced', { order: 4, syncEnabled: true }),
    ]
    const shown = buildAiContext({ type: 'clean_backlog' }, base({ items })).payload.tasks.map((t) => t.title)
    expect(shown).toEqual(['Task ok', 'Task synced'])
    const locked = buildAiContext({ type: 'clean_backlog' }, base({ items, hideSynced: true })).payload.tasks.map((t) => t.title)
    expect(locked).toEqual(['Task ok'])
    expect(isAiVisible(items[1])).toBe(false)
  })

  it('caps the number of tasks sent', () => {
    const items = Array.from({ length: 60 }, (_, i) => item(`i${i}`, { order: i }))
    expect(buildAiContext({ type: 'plan_day', date: today }, base({ items })).payload.tasks).toHaveLength(40)
    expect(buildAiContext({ type: 'clean_backlog' }, base({ items })).payload.tasks).toHaveLength(60)
  })

  it('does not send tasks that are already scheduled or recurring', () => {
    const items = [item('todo', { order: 1 }), item('sched', { order: 2, isUnscheduled: false }), item('rec', { order: 3, recurrence: { freq: 'daily', startDate: today } })]
    const instances = [{ id: 'x', itemId: 'sched', date: '2026-12-22', time: '09:00', finalized: false, percentComplete: 0 }]
    const tasks = buildAiContext({ type: 'clean_backlog' }, base({ items, instances })).payload.tasks
    expect(tasks.map((t) => t.title)).toEqual(['Task todo'])
  })

  it('plan_day sends busy times without titles, including private tasks and overnight spill', () => {
    const items = [item('priv', { aiExcluded: true, isUnscheduled: false })]
    const instances = [
      { id: '1', itemId: 'priv', date: '2026-12-22', time: '10:00', durationMinutes: 60, locked: true },
      { id: '2', itemId: 'priv', date: '2026-12-22', time: null, isAllDay: true, durationMinutes: 1440 },
      { id: '3', itemId: 'x', date: '2026-12-21', time: '23:00', durationMinutes: 120 },
      { id: '4', itemId: 'x', date: '2026-12-22', time: '12:00', durationMinutes: null },
    ]
    const { payload } = buildAiContext({ type: 'plan_day', date: '2026-12-22' }, base({ items, instances }))
    expect(payload.busy).toEqual([
      { start: '00:00', end: '01:00', pinned: false },
      { start: '10:00', end: '11:00', pinned: true },
    ])
    expect(JSON.stringify(payload)).not.toContain('priv')
  })

  it('plan_day sends the current time only for today and defaults work hours', () => {
    const t = buildAiContext({ type: 'plan_day', date: today, nowMinutes: 600 }, base()).payload
    expect(t.nowMinutes).toBe(600)
    expect(t.workStart).toBe('08:00')
    expect(buildAiContext({ type: 'plan_day', date: '2026-12-22', nowMinutes: 600 }, base()).payload.nowMinutes).toBeUndefined()
  })

  it('truncates the typed instruction', () => {
    const { payload } = buildAiContext({ type: 'clean_backlog', instruction: 'x'.repeat(1000) }, base())
    expect(payload.instruction).toHaveLength(600)
  })

  it('breakdown refuses a private task and sends group names and related titles', () => {
    const items = [item('p', { order: 1 }), item('q', { order: 2, groupId: 'g' }), item('priv', { order: 3, aiExcluded: true })]
    const groups = [{ id: 'g', name: 'Kitchen' }]
    const ok = buildAiContext({ type: 'breakdown', taskId: 'p' }, base({ items, groups }))
    expect(ok.payload.task.id).toBe('t1')
    expect(ok.payload.groups).toEqual([{ id: 'g1', name: 'Kitchen' }])
    expect(ok.payload.related).toEqual([{ id: 't2', title: 'Task q', group: 'Kitchen' }])
    expect(ok.groupMap).toEqual({ g1: 'g' })
    expect(buildAiContext({ type: 'breakdown', taskId: 'priv' }, base({ items, groups })).error).toMatch(/private/)
  })

  it('rejects unknown request types', () => {
    expect(buildAiContext({ type: 'chat' }, base()).error).toBeTruthy()
  })
})

describe('busyBlocksForDate', () => {
  it('ignores reminders and all-day items', () => {
    expect(busyBlocksForDate('2026-12-21', [{ date: '2026-12-21', time: '09:00', durationMinutes: null }])).toEqual([])
  })
})
