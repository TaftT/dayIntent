import { describe, it, expect, beforeEach } from 'vitest'
import { IDBFactory } from 'fake-indexeddb'
import { _resetDbForTests } from '../../data/db.js'
import * as repo from '../../data/index.js'

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory()
  _resetDbForTests()
})

// After the account is deleted the user keeps their planner on this device.
describe('detachSyncedItems', () => {
  it('makes synced items local-only without touching their data or timestamps', async () => {
    const synced = await repo.saveItem({ title: 'Synced task', syncEnabled: true })
    await repo.saveInstance({ itemId: synced.id, date: '2026-09-08' })
    const before = await repo.getItem(synced.id)

    await repo.detachSyncedItems()

    const after = await repo.getItem(synced.id)
    expect(after.syncEnabled).toBe(false)
    expect(after.title).toBe('Synced task')
    expect(after.updatedAt).toBe(before.updatedAt)
    expect(await repo.getInstancesForItem(synced.id)).toHaveLength(1)

    // a later sign-out must no longer purge it
    await repo.purgeSyncedItems()
    expect(await repo.getItem(synced.id)).toBeTruthy()
  })
})

describe('clearAllLocalData', () => {
  it('empties every store on the device', async () => {
    const item = await repo.saveItem({ title: 'A', syncEnabled: true })
    await repo.saveInstance({ itemId: item.id, date: '2026-09-08' })
    await repo.saveJournal({ date: '2026-09-08', content: '<p>hi</p>' })
    await repo.saveCategory({ name: 'Health', color: '#fff' })

    await repo.clearAllLocalData()

    expect(await repo.getAllItems()).toHaveLength(0)
    expect(await repo.getAllInstances()).toHaveLength(0)
    expect(await repo.getAllJournals()).toHaveLength(0)
    expect(await repo.getAllCategories()).toHaveLength(0)
  })
})
