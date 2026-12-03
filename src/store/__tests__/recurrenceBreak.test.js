import { describe, it, expect, beforeEach } from 'vitest'
import { IDBFactory } from 'fake-indexeddb'
import { _resetDbForTests } from '../../data/db.js'
import * as repo from '../../data/index.js'
import { regenerateFutureInstances } from '../../data/recurrence.js'
import { useEntityStore } from '../useEntityStore.js'

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory()
  _resetDbForTests()
})

const base = { freq: 'weekly', interval: 1, byWeekday: [1, 3], startDate: '2026-09-01', endDate: null, time: '09:00' }

async function setup() {
  const item = await repo.saveItem({ title: 'Class', durationMinutes: 60, recurrence: base })
  await regenerateFutureInstances(item, '2026-12-03')
  await useEntityStore.getState().refreshItems()
  return item
}
const dates = async (id) => (await repo.getInstancesForItem(id)).map((i) => i.date)

describe('saving a break', () => {
  it('updateItem removes occurrences inside the break', async () => {
    const item = await setup()
    expect((await dates(item.id)).includes('2026-12-14')).toBe(true)
    await useEntityStore.getState().updateItem(item.id, {
      recurrence: { ...base, breaks: [{ from: '2026-12-12', resumeOn: '2027-01-11' }] },
    })
    const after = await dates(item.id)
    expect(after.includes('2026-12-14')).toBe(false)
    expect(after.includes('2027-01-11')).toBe(true)
  })

  it('"this & future" with only a break change also applies it', async () => {
    const item = await setup()
    const inst = (await repo.getInstancesForItem(item.id)).find((i) => i.date === '2026-12-07')
    await useEntityStore.getState().splitSeriesFrom(item.id, inst.date, {
      recurrence: { ...base, breaks: [{ from: '2026-12-12', resumeOn: '2027-01-11' }] },
    })
    const items = await repo.getAllItems()
    const copy = items.find((i) => i.id !== item.id)
    const after = await dates(copy.id)
    expect(after.includes('2026-12-14')).toBe(false)
    expect(after.includes('2027-01-11')).toBe(true)
  })
})
