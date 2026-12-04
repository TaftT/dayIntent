import { describe, it, expect, beforeEach, vi } from 'vitest'
import { IDBFactory } from 'fake-indexeddb'

vi.mock('../../sync/syncEngine.js', () => ({
  pushItem: vi.fn(async () => {}),
  pushInstance: vi.fn(async () => {}),
  deleteItemRemote: vi.fn(async () => {}),
  deleteInstanceRemote: vi.fn(async () => {}),
}))

import * as syncEngine from '../../sync/syncEngine.js'
import { _resetDbForTests } from '../db.js'
import * as repo from '../index.js'

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory()
  _resetDbForTests()
  vi.clearAllMocks()
})

describe('deleting an item and the cloud', () => {
  it('fully deletes remotely when nothing was finalized', async () => {
    const item = await repo.saveItem({ title: 'Throwaway' })
    await repo.saveInstance({ itemId: item.id, date: '2026-08-20' })
    await repo.deleteItem(item.id)
    expect(syncEngine.deleteItemRemote).toHaveBeenCalledWith(item.id)
  })

  it('keeps finalized history in the cloud: archives the item, tombstones only unfinished instances', async () => {
    const item = await repo.saveItem({ title: 'Historic' })
    const done = await repo.saveInstance({ itemId: item.id, date: '2026-08-01', finalized: true, status: 'completed' })
    const pending = await repo.saveInstance({ itemId: item.id, date: '2026-08-20' })
    await repo.deleteItem(item.id)

    expect(syncEngine.deleteItemRemote).not.toHaveBeenCalled()
    expect(syncEngine.deleteInstanceRemote).toHaveBeenCalledTimes(1)
    expect(syncEngine.deleteInstanceRemote).toHaveBeenCalledWith(pending.id)
    expect(syncEngine.deleteInstanceRemote).not.toHaveBeenCalledWith(done.id)
    const pushed = syncEngine.pushItem.mock.calls.map((c) => c[0]).find((i) => i.id === item.id && i.archived)
    expect(pushed).toBeTruthy()
  })
})
