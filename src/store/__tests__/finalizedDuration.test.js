import { describe, it, expect, beforeEach } from 'vitest'
import { IDBFactory } from 'fake-indexeddb'
import { _resetDbForTests } from '../../data/db.js'
import * as repo from '../../data/index.js'
import { useEntityStore } from '../useEntityStore.js'

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory()
  _resetDbForTests()
})

describe('shortening a finished occurrence', () => {
  it('updateItem alone leaves a finalized occurrence at its old length; setInstanceDuration fixes it', async () => {
    const item = await repo.saveItem({ title: 'Laundry', durationMinutes: 60, isAllDay: false })
    const inst = await repo.saveInstance({
      itemId: item.id,
      date: '2020-01-05',
      time: '09:00',
      durationMinutes: 60,
      isAllDay: false,
      percentComplete: 100,
      status: 'completed',
      finalized: true,
    })

    // What the item modal did before: only the template changes.
    await useEntityStore.getState().updateItem(item.id, { durationMinutes: 30 })
    expect((await repo.getInstance(inst.id)).durationMinutes).toBe(60)

    // The modal now also writes the occurrence's own duration.
    await useEntityStore.getState().setInstanceDuration(inst.id, 30, false)
    expect((await repo.getInstance(inst.id)).durationMinutes).toBe(30)
  })
})
