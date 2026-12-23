import { describe, it, expect, beforeEach, vi } from 'vitest'
import { IDBFactory } from 'fake-indexeddb'
import { _resetDbForTests } from '../../data/db.js'
import * as repo from '../../data/index.js'

const mocks = vi.hoisted(() => {
  class MockAiError extends Error {
    constructor(message, code) {
      super(message)
      this.code = code
    }
  }
  return { AiError: MockAiError, requestProposal: vi.fn() }
})
vi.mock('../../ai/aiClient.js', () => mocks)

import { requestProposal, AiError } from '../../ai/aiClient.js'
import { useAiStore } from '../useAiStore.js'
import { useEntityStore } from '../useEntityStore.js'
import { useAuthStore } from '../useAuthStore.js'

const DAY = '2099-03-02'

beforeEach(async () => {
  globalThis.indexedDB = new IDBFactory()
  _resetDbForTests()
  requestProposal.mockReset()
  useEntityStore.setState({ categories: [], groups: [], items: [], itemsWithHistory: [], instancesByDate: {}, allInstances: [], journalsByDate: {}, allJournals: [], initialized: false })
  useAuthStore.setState({ user: { uid: 'u', email: 'a@b.c' }, needsUnlock: false })
  useAiStore.getState().discard()
  useAiStore.setState({ applied: null })
})

async function seed() {
  const a = await repo.saveItem({ title: 'Write report', durationMinutes: 60, order: 1, syncEnabled: false })
  const b = await repo.saveItem({ title: 'Call dentist', durationMinutes: 20, order: 2, syncEnabled: false })
  const priv = await repo.saveItem({ title: 'Secret thing', order: 3, aiExcluded: true, syncEnabled: false })
  await useEntityStore.getState().refreshItems()
  await useEntityStore.getState().refreshAllInstances()
  return { a, b, priv }
}

describe('useAiStore', () => {
  it('sends only visible tasks, validates the reply, then applies the kept changes', async () => {
    const { a, b } = await seed()
    requestProposal.mockImplementation(async (payload) => {
      expect(JSON.stringify(payload)).not.toContain('Secret thing')
      expect(payload.tasks.map((t) => t.title)).toEqual(['Write report', 'Call dentist'])
      return {
        summary: 'Report first.',
        schedule: [
          { id: 't1', time: '09:00', durationMinutes: 60, reason: 'top priority' },
          { id: 't2', time: '09:30', durationMinutes: 20, reason: 'overlaps' },
          { id: 'bogus', time: '13:00' },
        ],
      }
    })
    await useAiStore.getState().run({ type: 'plan_day', date: DAY })
    const s = useAiStore.getState()
    expect(s.status).toBe('ready')
    expect(s.proposal.changes).toHaveLength(1)
    expect(s.proposal.dropped).toBe(2)

    await useAiStore.getState().apply()
    expect(useAiStore.getState().status).toBe('idle')
    expect(useAiStore.getState().applied.applied).toBe(1)
    expect((await repo.getInstancesForDate(DAY)).map((i) => i.itemId)).toEqual([a.id])
    expect((await repo.getItem(b.id)).isUnscheduled).toBe(true)

    await useAiStore.getState().undoApplied()
    expect(await repo.getInstancesForDate(DAY)).toHaveLength(0)
  })

  it('a dropped change is not applied, and discard changes nothing', async () => {
    await seed()
    requestProposal.mockResolvedValue({ summary: 's', schedule: [{ id: 't1', time: '10:00', durationMinutes: 30 }] })
    await useAiStore.getState().run({ type: 'plan_day', date: DAY })
    const key = useAiStore.getState().proposal.changes[0].key
    useAiStore.getState().toggleChange(key)
    useAiStore.getState().updateChange(key, { time: '11:00' })
    expect(useAiStore.getState().proposal.changes[0]).toMatchObject({ kept: false, time: '11:00' })
    useAiStore.getState().discard()
    expect(useAiStore.getState().status).toBe('idle')
    expect(await repo.getInstancesForDate(DAY)).toHaveLength(0)
  })

  it('refuses when signed out without calling the service', async () => {
    await seed()
    useAuthStore.setState({ user: null })
    await useAiStore.getState().run({ type: 'clean_backlog' })
    expect(useAiStore.getState().status).toBe('error')
    expect(requestProposal).not.toHaveBeenCalled()
  })

  it('shows a plain message when the service fails and changes nothing', async () => {
    await seed()
    requestProposal.mockRejectedValue(new AiError('The AI service is unavailable right now. Try again in a moment.', 'unavailable'))
    await useAiStore.getState().run({ type: 'clean_backlog' })
    expect(useAiStore.getState()).toMatchObject({ status: 'error', error: 'The AI service is unavailable right now. Try again in a moment.' })
  })

  it('ignores a reply that arrives after a discard', async () => {
    await seed()
    let release
    requestProposal.mockImplementation(() => new Promise((r) => (release = r)))
    const p = useAiStore.getState().run({ type: 'clean_backlog' })
    await vi.waitFor(() => expect(release).toBeTypeOf('function'))
    useAiStore.getState().discard()
    release({ summary: 'late', order: [{ id: 't2' }, { id: 't1' }] })
    await p
    expect(useAiStore.getState().status).toBe('idle')
  })

  it('breakdown of a private task is refused before anything is sent', async () => {
    const { priv } = await seed()
    await useAiStore.getState().run({ type: 'breakdown', taskId: priv.id })
    expect(useAiStore.getState().status).toBe('error')
    expect(requestProposal).not.toHaveBeenCalled()
  })

  it('breakdown reply creates linked sub-tasks on apply', async () => {
    const { a } = await seed()
    requestProposal.mockResolvedValue({ summary: 'Three steps.', breakdown: { subtasks: [{ title: 'Outline', minutes: 20 }, { title: 'Draft', minutes: 40 }], group: { name: 'Report' }, related: [] } })
    await useAiStore.getState().run({ type: 'breakdown', taskId: a.id })
    await useAiStore.getState().apply()
    const kids = (await repo.getAllItems()).filter((i) => i.parentIds.includes(a.id))
    expect(kids.map((k) => k.title).sort()).toEqual(['Draft', 'Outline'])
  })
})
