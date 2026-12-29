import { describe, it, expect, beforeEach } from 'vitest'
import { IDBFactory } from 'fake-indexeddb'
import { _resetDbForTests } from '../../data/db.js'
import * as repo from '../../data/index.js'
import { useEntityStore } from '../useEntityStore.js'
import { toDateStr } from '../../utils/dateUtils.js'

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory()
  _resetDbForTests()
  useEntityStore.setState({ items: [], itemsWithHistory: [], allInstances: [], instancesByDate: {} })
})

const store = () => useEntityStore.getState()

describe('deleting an item from the backlog', () => {
  it('leaves its unfinished past day on the calendar, only the backlog entry goes', async () => {
    const item = await repo.saveItem({ title: 'Task', isUnscheduled: true })
    const past = await repo.saveInstance({
      itemId: item.id,
      date: '2026-01-05',
      status: 'ghost',
      finalized: true,
      percentComplete: 20,
    })

    await store().refreshItems()
    await store().deleteItem(item.id)

    expect(store().items.find((i) => i.id === item.id)).toBeUndefined() // gone from the backlog
    expect(store().itemsWithHistory.find((i) => i.id === item.id)).toBeTruthy() // still resolvable for its day
    expect(await repo.getInstance(past.id)).toBeTruthy()
  })

  it('keeps an item missed earlier today on the day view', async () => {
    const item = await repo.saveItem({ title: 'Task', isUnscheduled: true })
    const now = new Date()
    const today = toDateStr(now)
    // A reminder at 00:00 has always passed by now.
    const missed = await repo.saveInstance({ itemId: item.id, date: today, time: '00:00' })
    const later = await repo.saveInstance({ itemId: item.id, date: '2099-01-01', time: '09:00' })

    await store().refreshItems()
    await store().deleteItem(item.id)

    expect(await repo.getInstance(missed.id)).toMatchObject({ finalized: true, status: 'ghost' })
    expect(await repo.getInstance(later.id)).toBeFalsy()
    expect(store().itemsWithHistory.find((i) => i.id === item.id)).toBeTruthy()
  })

  it('deleting from a past day removes that day and the item once nothing is left', async () => {
    const item = await repo.saveItem({ title: 'Task', isUnscheduled: false })
    const past = await repo.saveInstance({ itemId: item.id, date: '2026-01-05', status: 'ghost', finalized: true })

    await store().deleteInstanceAndOrphan(past.id)

    expect(await repo.getInstance(past.id)).toBeFalsy()
    expect(await repo.getItem(item.id)).toBeFalsy()
  })
})
