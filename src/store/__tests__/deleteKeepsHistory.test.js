import { describe, it, expect, beforeEach } from 'vitest'
import { IDBFactory } from 'fake-indexeddb'
import { _resetDbForTests } from '../../data/db.js'
import * as repo from '../../data/index.js'
import { useEntityStore } from '../useEntityStore.js'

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
})
