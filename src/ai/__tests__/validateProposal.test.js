import { describe, it, expect } from 'vitest'
import { validateProposal, snapMinutes } from '../validateProposal.js'

const idMap = { t1: 'A', t2: 'B', t3: 'C' }
const plan = (over = {}) => ({
  type: 'plan_day',
  idMap,
  date: '2026-12-22',
  workStart: '08:00',
  workEnd: '20:00',
  busy: [{ start: 600, end: 660 }],
  nowMinutes: null,
  durations: { A: 30 },
  ...over,
})

describe('snapMinutes', () => {
  it('snaps to 10 and clamps', () => {
    expect(snapMinutes(34)).toBe(30)
    expect(snapMinutes(1)).toBe(10)
    expect(snapMinutes(9999)).toBe(480)
    expect(snapMinutes('x')).toBeNull()
  })
})

describe('validateProposal plan_day', () => {
  it('accepts good blocks and sorts them by time', () => {
    const r = validateProposal({ summary: 'ok', schedule: [{ id: 't2', time: '13:00', durationMinutes: 60, reason: 'later' }, { id: 't1', time: '09:00', reason: 'first' }] }, plan())
    expect(r.changes.map((c) => [c.itemId, c.time, c.durationMinutes, c.date])).toEqual([
      ['A', '09:00', 30, '2026-12-22'],
      ['B', '13:00', 60, '2026-12-22'],
    ])
    expect(r.dropped).toBe(0)
  })

  it('drops unknown ids, duplicates, bad times, and out-of-hours blocks', () => {
    const r = validateProposal(
      {
        schedule: [
          { id: 'zz', time: '09:00' },
          { id: 't1', time: '9am' },
          { id: 't1', time: '07:00' },
          { id: 't1', time: '19:50', durationMinutes: 30 },
          { id: 't2', time: '09:00' },
          { id: 't2', time: '09:30' },
        ],
      },
      plan(),
    )
    expect(r.changes.map((c) => [c.itemId, c.time])).toEqual([['B', '09:00']])
    expect(r.dropped).toBe(5)
  })

  it('drops blocks overlapping busy time or each other', () => {
    const r = validateProposal({ schedule: [{ id: 't1', time: '09:50', durationMinutes: 30 }, { id: 't2', time: '10:30', durationMinutes: 30 }, { id: 't3', time: '11:00', durationMinutes: 30 }, { id: 'tx', time: '11:00' }] }, plan())
    expect(r.changes.map((c) => c.itemId)).toEqual(['C'])
  })

  it('never schedules in the past for today', () => {
    const r = validateProposal({ schedule: [{ id: 't1', time: '09:00' }, { id: 't2', time: '14:00' }] }, plan({ nowMinutes: 13 * 60 + 5 }))
    expect(r.changes.map((c) => c.itemId)).toEqual(['B'])
  })

  it('snaps odd times and strips control characters from reasons', () => {
    const r = validateProposal({ schedule: [{ id: 't1', time: '13:07', durationMinutes: 33, reason: 'a\u0000b\n<b>x</b>' }] }, plan())
    expect(r.changes[0].time).toBe('13:10')
    expect(r.changes[0].durationMinutes).toBe(30)
    expect(r.changes[0].reason).toBe('a b <b>x</b>')
  })

  it('survives garbage', () => {
    expect(validateProposal(null, plan()).changes).toEqual([])
    expect(validateProposal({ schedule: 'nope' }, plan()).changes).toEqual([])
  })

  it('caps the number of changes', () => {
    const idMap2 = Object.fromEntries(Array.from({ length: 30 }, (_, i) => [`t${i + 1}`, `I${i}`]))
    const schedule = Array.from({ length: 30 }, (_, i) => ({ id: `t${i + 1}`, time: `${String(8 + Math.floor(i / 3)).padStart(2, '0')}:${String((i % 3) * 20).padStart(2, '0')}`, durationMinutes: 10 }))
    const r = validateProposal({ schedule }, plan({ idMap: idMap2, busy: [] }))
    expect(r.changes.length).toBeLessThanOrEqual(20)
  })
})

describe('validateProposal clean_backlog', () => {
  const ctx = { type: 'clean_backlog', idMap }
  it('builds a reorder, skipping unknown and repeated ids, and ignores a no-op order', () => {
    const r = validateProposal({ order: [{ id: 't3', reason: 'urgent' }, { id: 't3' }, { id: 'nope' }, { id: 't1' }, { id: 't2' }] }, ctx)
    expect(r.changes[0]).toMatchObject({ kind: 'reorder', itemIds: ['C', 'A', 'B'] })
    expect(r.changes[0].reasons.C).toBe('urgent')
    expect(validateProposal({ order: [{ id: 't1' }, { id: 't2' }, { id: 't3' }] }, ctx).changes).toEqual([])
  })

  it('suggestions: archive and duplicates are off by default; duration is snapped', () => {
    const r = validateProposal(
      { suggestions: [{ type: 'archive', ids: ['t1'], reason: 'stale' }, { type: 'duplicate', ids: ['t2', 't3'] }, { type: 'duplicate', ids: ['t2'] }, { type: 'setDuration', ids: ['t1'], minutes: 47 }, { type: 'rm -rf', ids: ['t1'] }] },
      ctx,
    )
    expect(r.changes.map((c) => [c.kind, c.kept])).toEqual([['archive', false], ['archive', false], ['setDuration', true]])
    expect(r.changes[1]).toMatchObject({ itemIds: ['C'], keepId: 'B' })
    expect(r.changes[2].minutes).toBe(50)
    expect(r.dropped).toBe(2)
  })
})

describe('validateProposal breakdown', () => {
  const ctx = { type: 'breakdown', idMap, groupMap: { g1: 'GROUP' }, parentId: 'A' }
  it('keeps sub-tasks, caps them at 12, maps an existing group, and limits related tasks to real, other ones', () => {
    const subtasks = Array.from({ length: 15 }, (_, i) => ({ title: `Step ${i + 1}`, minutes: 25 }))
    const r = validateProposal({ breakdown: { subtasks, group: { id: 'g1' }, related: [{ id: 't1' }, { id: 't2', reason: 'same job' }, { id: 'zz' }] } }, ctx)
    expect(r.changes.filter((c) => c.kind === 'subtask')).toHaveLength(12)
    expect(r.changes.find((c) => c.kind === 'group')).toMatchObject({ existingId: 'GROUP' })
    expect(r.changes.filter((c) => c.kind === 'related').map((c) => c.itemId)).toEqual(['B'])
  })

  it('creates a new group by name, ignores related without a group, and rejects empty titles', () => {
    const r = validateProposal({ breakdown: { subtasks: [{ title: '  ' }, { title: 'Buy paint' }], group: { name: 'Painting' } } }, ctx)
    expect(r.changes.map((c) => c.kind)).toEqual(['subtask', 'group'])
    expect(r.changes[1]).toMatchObject({ existingId: null, name: 'Painting' })
    const none = validateProposal({ breakdown: { subtasks: [{ title: 'x' }], related: [{ id: 't2' }] } }, ctx)
    expect(none.changes.map((c) => c.kind)).toEqual(['subtask'])
  })

  it('empty or missing breakdown yields no changes', () => {
    expect(validateProposal({ breakdown: { subtasks: [] } }, ctx).changes).toEqual([])
    expect(validateProposal({}, ctx).changes).toEqual([])
  })
})

describe('validateProposal: assist', () => {
  const ctx = (over = {}) => ({
    type: 'assist',
    idMap: { t1: 'a', t2: 'b' },
    today: '2099-01-05',
    windowStart: '2099-01-05T08:00',
    windowEnd: '2099-01-06T18:00',
    nowMinutes: null,
    durations: { a: 60, b: 30 },
    scheduled: {},
    categories: [{ id: 'c1', name: 'Work' }],
    busyByDate: { '2099-01-05': [{ start: 600, end: 660 }], '2099-01-06': [] },
    ...over,
  })

  it('creates tasks, matches categories by name, and drops duplicates refs', () => {
    const out = validateProposal(
      { summary: 's', create: [{ ref: 'n1', title: 'Buy tape', minutes: 25, notes: 'aisle 4', category: 'work' }, { ref: 'n1', title: 'dup' }, { ref: 'bad', title: 'x' }] },
      ctx(),
    )
    const creates = out.changes.filter((c) => c.kind === 'create')
    expect(creates).toHaveLength(1)
    expect(creates[0]).toMatchObject({ ref: 'n1', title: 'Buy tape', minutes: 30, categoryId: 'c1', notes: 'aisle 4' })
    expect(out.dropped).toBe(2)
  })

  it('schedules existing and new tasks on different days, never over busy time or the past', () => {
    const out = validateProposal(
      {
        create: [{ ref: 'n1', title: 'New', minutes: 30 }],
        schedule: [
          { id: 't1', date: '2099-01-05', time: '10:30', durationMinutes: 60 }, // overlaps busy 10:00-11:00
          { id: 't1', date: '2099-01-06', time: '09:00', durationMinutes: 60 },
          { id: 'n1', date: '2099-01-06', time: '10:00' },
          { id: 't2', date: '2099-01-09', time: '09:00' }, // outside the window
          { id: 'zz', date: '2099-01-06', time: '12:00' }, // unknown id
          { id: 't2', date: '2098-12-30', time: '09:00' }, // past
        ],
      },
      ctx(),
    )
    const sched = out.changes.filter((c) => c.kind === 'schedule')
    expect(sched.map((c) => [c.itemId, c.date, c.time, c.durationMinutes])).toEqual([
      ['a', '2099-01-06', '09:00', 60],
      ['new:n1', '2099-01-06', '10:00', 30],
    ])
    expect(out.dropped).toBe(4)
  })

  it('does not schedule before the current time today', () => {
    const out = validateProposal({ schedule: [{ id: 't1', date: '2099-01-05', time: '08:00' }, { id: 't2', date: '2099-01-05', time: '13:00' }] }, ctx({ nowMinutes: 12 * 60 }))
    expect(out.changes.map((c) => c.time)).toEqual(['13:00'])
  })

  it('orders mixed existing and new tasks and skips an unchanged order', () => {
    const out = validateProposal({ create: [{ ref: 'n1', title: 'N' }], order: [{ id: 'n1' }, { id: 't2' }, { id: 't1' }] }, ctx())
    expect(out.changes.find((c) => c.kind === 'reorder').itemIds).toEqual(['new:n1', 'b', 'a'])
    const same = validateProposal({ order: [{ id: 't1' }, { id: 't2' }] }, ctx())
    expect(same.changes.find((c) => c.kind === 'reorder')).toBeUndefined()
  })

  it('caps created tasks at 15', () => {
    const create = Array.from({ length: 20 }, (_, i) => ({ ref: `n${i + 1}`, title: `T${i}` }))
    expect(validateProposal({ create }, ctx()).changes.filter((c) => c.kind === 'create')).toHaveLength(15)
  })

  it('treats a missing date as the day being viewed', () => {
    const out = validateProposal(
      { create: [{ ref: 'n1', title: 'New' }], schedule: [{ id: 'n1', time: '14:00', durationMinutes: 30 }] },
      ctx({ focusDate: '2099-01-06' }),
    )
    expect(out.changes.find((c) => c.kind === 'schedule')).toMatchObject({ itemId: 'new:n1', date: '2099-01-06', time: '14:00' })
  })

  it('stays inside the picked window on its first and last day', () => {
    const out = validateProposal(
      {
        schedule: [
          { id: 't1', date: '2099-01-05', time: '07:00' }, // before the window opens
          { id: 't2', date: '2099-01-06', time: '17:30', durationMinutes: 60 }, // runs past the window end
          { id: 't1', date: '2099-01-06', time: '17:00', durationMinutes: 60 }, // ends exactly at the end: fine
        ],
      },
      ctx(),
    )
    expect(out.changes.map((c) => [c.itemId, c.date, c.time])).toEqual([['a', '2099-01-06', '17:00']])
  })

  describe('moving calendar items', () => {
    const scheduled = {
      s1: { instanceId: 'i1', itemId: 'x', date: '2099-01-06', time: '09:00', minutes: 60 },
      s2: { instanceId: 'i2', itemId: 'y', date: '2099-01-06', time: '10:00', minutes: 60 },
      s3: { instanceId: 'i3', itemId: 'z', date: '2099-01-06', time: '11:00', minutes: 60 },
    }
    const moves = (move, over = {}) => validateProposal({ move }, ctx({ scheduled, ...over })).changes.filter((c) => c.kind === 'move')

    it('moves an item and remembers where it was', () => {
      const m = moves([{ id: 's1', date: '2099-01-06', time: '14:00', reason: 'afternoon focus' }])
      expect(m).toEqual([expect.objectContaining({ instanceId: 'i1', itemId: 'x', date: '2099-01-06', time: '14:00', fromDate: '2099-01-06', fromTime: '09:00', durationMinutes: 60, kept: true })])
    })

    it('allows a swap of two items', () => {
      const m = moves([{ id: 's1', date: '2099-01-06', time: '10:00' }, { id: 's2', date: '2099-01-06', time: '09:00' }])
      expect(m.map((c) => [c.instanceId, c.time])).toEqual([['i1', '10:00'], ['i2', '09:00']])
    })

    it('drops a move onto an item that stays, onto busy time, outside the window, or to the same place', () => {
      const m = moves([
        { id: 's1', date: '2099-01-06', time: '10:30' }, // overlaps s2, which stays
        { id: 's2', date: '2099-01-05', time: '10:00' }, // busy 10:00-11:00 on the 5th
        { id: 's3', date: '2099-01-06', time: '18:00' }, // past the window end
        { id: 's3', date: '2099-01-06', time: '11:00' }, // same place
        { id: 'zz', date: '2099-01-06', time: '12:00' }, // unknown
      ])
      expect(m).toEqual([])
    })

    it('puts a rejected move back in its old slot, so nothing else may take it', () => {
      const out = validateProposal(
        { move: [{ id: 's1', date: '2099-01-06', time: '18:00' }, { id: 's3', date: '2099-01-06', time: '09:00' }] },
        ctx({ scheduled }),
      )
      expect(out.changes.filter((c) => c.kind === 'move')).toEqual([])
    })

    it('lets a backlog task use the slot a move frees, but not the one it moves into', () => {
      const out = validateProposal(
        { move: [{ id: 's1', date: '2099-01-06', time: '14:00' }], schedule: [{ id: 't1', date: '2099-01-06', time: '09:00', durationMinutes: 60 }, { id: 't2', date: '2099-01-06', time: '14:00', durationMinutes: 30 }] },
        ctx({ scheduled }),
      )
      expect(out.changes.filter((c) => c.kind === 'schedule').map((c) => [c.itemId, c.time])).toEqual([['a', '09:00']])
    })

    it('does not move anything into the past', () => {
      expect(moves([{ id: 's1', date: '2099-01-05', time: '08:00' }], { nowMinutes: 12 * 60 })).toEqual([])
    })
  })
})
