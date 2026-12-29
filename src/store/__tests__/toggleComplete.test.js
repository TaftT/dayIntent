import { describe, it, expect, beforeEach } from 'vitest'
import { IDBFactory } from 'fake-indexeddb'
import { _resetDbForTests } from '../../data/db.js'
import * as repo from '../../data/index.js'
import { useEntityStore } from '../useEntityStore.js'

const toggle = (id) => useEntityStore.getState().toggleInstanceComplete(id)

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory()
  _resetDbForTests()
})

describe('unmarking a completed task from the day and week views', () => {
  it('tapping the circle twice completes the task and then puts its progress back', async () => {
    const item = await repo.saveItem({ title: 'Task' })
    const inst = await repo.saveInstance({ itemId: item.id, date: '2099-01-01', percentComplete: 40 })

    await toggle(inst.id)
    expect((await repo.getInstance(inst.id)).percentComplete).toBe(100)

    await toggle(inst.id)
    expect((await repo.getInstance(inst.id)).percentComplete).toBe(40)
  })

  it('a past one-off task that is unmarked goes back to the backlog', async () => {
    const item = await repo.saveItem({ title: 'Task' })
    const inst = await repo.saveInstance({
      itemId: item.id,
      date: '2020-01-01',
      finalized: true,
      status: 'completed',
      startPercent: 0,
      percentComplete: 100,
    })

    await toggle(inst.id)

    expect(await repo.getInstance(inst.id)).toMatchObject({ status: 'ghost', percentComplete: 0 })
    expect(await repo.getItem(item.id)).toMatchObject({ isUnscheduled: true, percentComplete: 0 })
  })
})
