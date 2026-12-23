import { describe, it, expect, beforeEach } from 'vitest'
import { IDBFactory } from 'fake-indexeddb'
import { _resetDbForTests } from '../../data/db.js'
import * as repo from '../../data/index.js'
import { useEntityStore } from '../../store/useEntityStore.js'
import { applyProposal } from '../applyProposal.js'

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory()
  _resetDbForTests()
  useEntityStore.setState({ categories: [], groups: [], items: [], itemsWithHistory: [], instancesByDate: {}, allInstances: [], journalsByDate: {}, allJournals: [], initialized: false })
})

const T = '2099-01-05'
const noon = new Date('2099-01-01T12:00:00')

describe('applyProposal', () => {
  it('schedules kept blocks, leaves the backlog, and undo restores it', async () => {
    const a = await repo.saveItem({ title: 'A', durationMinutes: 60, order: 1, syncEnabled: false })
    const b = await repo.saveItem({ title: 'B', durationMinutes: 30, order: 2, syncEnabled: false })
    const changes = [
      { key: 's1', kind: 'schedule', itemId: a.id, date: T, time: '09:00', durationMinutes: 40, kept: true },
      { key: 's2', kind: 'schedule', itemId: b.id, date: T, time: '10:00', durationMinutes: 30, kept: false },
    ]
    const r = await applyProposal({ type: 'plan_day', changes }, { now: noon })
    expect(r.applied).toBe(1)
    const insts = await repo.getInstancesForDate(T)
    expect(insts).toHaveLength(1)
    expect(insts[0]).toMatchObject({ itemId: a.id, time: '09:00', durationMinutes: 40 })
    expect((await repo.getItem(a.id)).isUnscheduled).toBe(false)
    expect((await repo.getItem(b.id)).isUnscheduled).toBe(true)

    await r.undo()
    expect(await repo.getInstancesForDate(T)).toHaveLength(0)
    expect(await repo.getItem(a.id)).toMatchObject({ isUnscheduled: true, durationMinutes: 60 })
  })

  it('skips a block whose time has already passed today', async () => {
    const a = await repo.saveItem({ title: 'A', durationMinutes: 30, syncEnabled: false })
    const today = new Date()
    const date = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
    const r = await applyProposal(
      { type: 'plan_day', changes: [{ key: 's', kind: 'schedule', itemId: a.id, date, time: '09:00', durationMinutes: 30, kept: true }] },
      { now: new Date(`${date}T15:00:00`) },
    )
    expect(r.applied).toBe(0)
    expect(r.skipped).toBe(1)
  })

  it('reorders into the same slots and undoes', async () => {
    const a = await repo.saveItem({ title: 'A', order: 1, syncEnabled: false })
    const b = await repo.saveItem({ title: 'B', order: 2, syncEnabled: false })
    const c = await repo.saveItem({ title: 'C', order: 3, syncEnabled: false })
    const mid = await repo.saveItem({ title: 'Other', order: 2.5, syncEnabled: false })
    const r = await applyProposal({ type: 'clean_backlog', changes: [{ key: 'r', kind: 'reorder', itemIds: [c.id, a.id, b.id], kept: true }] })
    const order = async (id) => (await repo.getItem(id)).order
    expect([await order(c.id), await order(a.id), await order(b.id)]).toEqual([1, 2, 3])
    expect(await order(mid.id)).toBe(2.5)
    await r.undo()
    expect([await order(a.id), await order(b.id), await order(c.id)]).toEqual([1, 2, 3])
  })

  it('archives and sets durations only when kept, with undo', async () => {
    const a = await repo.saveItem({ title: 'A', durationMinutes: null, syncEnabled: false })
    const b = await repo.saveItem({ title: 'B', syncEnabled: false })
    const r = await applyProposal({
      type: 'clean_backlog',
      changes: [
        { key: 'd', kind: 'setDuration', itemId: a.id, minutes: 40, kept: true },
        { key: 'x', kind: 'archive', itemIds: [b.id], kept: false },
      ],
    })
    expect((await repo.getItem(a.id)).durationMinutes).toBe(40)
    expect((await repo.getItem(b.id)).archived).toBe(false)
    await r.undo()
    expect((await repo.getItem(a.id)).durationMinutes).toBeNull()
  })

  it('breakdown creates linked sub-tasks in a new group and undo removes it all', async () => {
    const cat = await repo.saveCategory({ name: 'Home', color: '#fff' })
    const parent = await repo.saveItem({ title: 'Remodel kitchen', categoryId: cat.id, order: 5, syncEnabled: false })
    const other = await repo.saveItem({ title: 'Pick tiles', order: 9, syncEnabled: false })
    const changes = [
      { key: '1', kind: 'subtask', title: 'Measure', minutes: 30, kept: true },
      { key: '2', kind: 'subtask', title: 'Order cabinets', minutes: null, kept: true },
      { key: '3', kind: 'subtask', title: 'Dropped', minutes: 10, kept: false },
      { key: '4', kind: 'group', existingId: null, name: 'Kitchen', kept: true },
      { key: '5', kind: 'related', itemId: other.id, kept: true },
    ]
    const r = await applyProposal({ type: 'breakdown', changes }, { parentId: parent.id })
    const all = await repo.getAllItems()
    const kids = all.filter((i) => i.parentIds.includes(parent.id)).sort((a, b) => a.order - b.order)
    expect(kids.map((k) => k.title)).toEqual(['Measure', 'Order cabinets'])
    expect(kids[0]).toMatchObject({ categoryId: cat.id, syncEnabled: false, durationMinutes: 30 })
    expect((await repo.getItem(parent.id)).childIds).toHaveLength(2)
    const groups = await repo.getAllGroups()
    expect(groups.map((g) => g.name)).toEqual(['Kitchen'])
    expect((await repo.getItem(parent.id)).groupId).toBe(groups[0].id)
    expect((await repo.getItem(other.id)).groupId).toBe(groups[0].id)
    expect(kids.every((k) => k.groupId === groups[0].id)).toBe(true)

    await r.undo()
    expect((await repo.getAllItems()).map((i) => i.title).sort()).toEqual(['Pick tiles', 'Remodel kitchen'])
    expect(await repo.getAllGroups()).toHaveLength(0)
    expect((await repo.getItem(parent.id))).toMatchObject({ childIds: [], groupId: null })
    expect((await repo.getItem(other.id)).groupId).toBeNull()
  })
})

describe('applyProposal: created tasks', () => {
  it('creates tasks, orders them among existing ones, schedules a new one, and undo removes it all', async () => {
    const a = await repo.saveItem({ title: 'A', durationMinutes: 60, order: 10, syncEnabled: false })
    const b = await repo.saveItem({ title: 'B', durationMinutes: 30, order: 20, syncEnabled: false })
    const changes = [
      { key: 'c1', kind: 'create', ref: 'n1', title: 'New one', minutes: 30, notes: 'a <b> & c', categoryId: null, kept: true },
      { key: 'c2', kind: 'create', ref: 'n2', title: 'Dropped', minutes: null, notes: '', categoryId: null, kept: false },
      { key: 'r1', kind: 'reorder', itemIds: [b.id, 'new:n1', a.id], reasons: {}, kept: true },
      { key: 's1', kind: 'schedule', itemId: 'new:n1', date: T, time: '09:00', durationMinutes: 30, kept: true },
      { key: 's2', kind: 'schedule', itemId: 'new:n2', date: T, time: '11:00', durationMinutes: 30, kept: true },
    ]
    const r = await applyProposal({ type: 'assist', changes }, { now: noon })
    const items = await repo.getAllItems()
    const created = items.find((i) => i.title === 'New one')
    expect(created).toBeTruthy()
    expect(created.notes).toBe('<p>a &lt;b&gt; &amp; c</p>')
    expect(items.find((i) => i.title === 'Dropped')).toBeUndefined()
    expect((await repo.getItem(b.id)).order).toBeLessThan((await repo.getItem(a.id)).order)
    expect(created.order).toBeGreaterThan((await repo.getItem(b.id)).order)
    expect(created.order).toBeLessThan((await repo.getItem(a.id)).order)
    const insts = await repo.getInstancesForDate(T)
    expect(insts).toHaveLength(1)
    expect(insts[0]).toMatchObject({ itemId: created.id, time: '09:00' })
    expect(r.skipped).toBe(1) // the schedule entry for the task that was not kept

    await r.undo()
    expect((await repo.getAllItems()).find((i) => i.title === 'New one')).toBeUndefined()
    expect(await repo.getInstancesForDate(T)).toHaveLength(0)
    expect((await repo.getItem(a.id)).order).toBe(10)
    expect((await repo.getItem(b.id)).order).toBe(20)
  })
})

describe('applyProposal: moving calendar items', () => {
  it('re-times an occurrence without charging the move score, and undo restores it exactly', async () => {
    const item = await repo.saveItem({ title: 'Report', durationMinutes: 60, isUnscheduled: false, syncEnabled: false })
    const inst = await repo.saveInstance({ itemId: item.id, date: T, time: '09:00', durationMinutes: 60, moves: [] })
    const change = { key: 'm1', kind: 'move', instanceId: inst.id, itemId: item.id, date: T, time: '14:00', durationMinutes: 60, fromDate: T, fromTime: '09:00', kept: true }
    const r = await applyProposal({ type: 'assist', changes: [change] }, { now: noon })
    expect(r.applied).toBe(1)
    const moved = await repo.getInstance(inst.id)
    expect(moved).toMatchObject({ date: T, time: '14:00' })
    expect(moved.moves).toEqual([])

    await r.undo()
    expect(await repo.getInstance(inst.id)).toMatchObject({ date: T, time: '09:00' })
  })

  it('skips a move when the occurrence changed or was pinned in the meantime', async () => {
    const item = await repo.saveItem({ title: 'Report', durationMinutes: 60, isUnscheduled: false, syncEnabled: false })
    const a = await repo.saveInstance({ itemId: item.id, date: T, time: '09:00', durationMinutes: 60 })
    const b = await repo.saveInstance({ itemId: item.id, date: T, time: '10:00', durationMinutes: 60, locked: true })
    const mk = (inst, fromTime) => ({ key: inst.id, kind: 'move', instanceId: inst.id, itemId: item.id, date: T, time: '15:00', durationMinutes: 60, fromDate: T, fromTime, kept: true })
    const r = await applyProposal({ type: 'assist', changes: [mk(a, '08:00'), mk(b, '10:00')] }, { now: noon })
    expect(r.applied).toBe(0)
    expect(r.skipped).toBe(2)
    expect((await repo.getInstance(a.id)).time).toBe('09:00')
  })
})

