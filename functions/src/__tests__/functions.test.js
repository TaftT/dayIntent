import { describe, it, expect, vi } from 'vitest'
import { sanitizeRequest, BadRequest } from '../sanitize.js'
import { shapeProposal } from '../shapeProposal.js'
import { handlePlanRequest, ApiError } from '../handler.js'
import { reserveRequest, dayKey, nextResetIso } from '../usage.js'
import { systemPromptFor } from '../prompt.js'

const task = (i, extra = {}) => ({ id: `t${i}`, title: `Task ${i}`, minutes: 30, percent: 0, rank: i, daysInBacklog: 2, ...extra })
const plan = (over = {}) => ({ type: 'plan_day', date: '2026-12-22', today: '2026-12-21', workStart: '08:00', workEnd: '20:00', tasks: [task(1)], busy: [], instruction: '', ...over })

describe('sanitizeRequest', () => {
  it('copies only whitelisted fields', () => {
    const out = sanitizeRequest(plan({ tasks: [task(1, { notes: 'SECRET', realId: 'uuid', category: 'Work' })], extra: 'x', email: 'a@b.c' }))
    expect(JSON.stringify(out)).not.toMatch(/uuid|a@b\.c|extra/)
    expect(out.tasks[0].category).toBe('Work')
    expect(out.tasks[0].notes).toBe('SECRET')
  })

  it('caps counts and text length', () => {
    const many = Array.from({ length: 80 }, (_, i) => task(i + 1))
    expect(sanitizeRequest(plan({ tasks: many })).tasks).toHaveLength(40)
    expect(sanitizeRequest({ type: 'clean_backlog', tasks: Array.from({ length: 150 }, (_, i) => task(i + 1)) }).tasks).toHaveLength(100)
    expect(sanitizeRequest(plan({ instruction: 'y'.repeat(900) })).instruction).toHaveLength(600)
    expect(sanitizeRequest(plan({ tasks: [task(1, { title: 'z'.repeat(500) })] })).tasks[0].title).toHaveLength(120)
  })

  it('rejects bad shapes', () => {
    expect(() => sanitizeRequest(null)).toThrow(BadRequest)
    expect(() => sanitizeRequest({ type: 'chat' })).toThrow(BadRequest)
    expect(() => sanitizeRequest(plan({ date: 'tomorrow' }))).toThrow(BadRequest)
    expect(() => sanitizeRequest(plan({ tasks: [{ id: 'real-uuid-1234', title: 'x' }] }))).toThrow(BadRequest)
    expect(() => sanitizeRequest({ type: 'clean_backlog' })).toThrow(BadRequest)
  })

  it('handles breakdown', () => {
    const out = sanitizeRequest({ type: 'breakdown', task: task(1), groups: [{ id: 'g1', name: 'Kitchen' }, { id: 'bad', name: 'x' }], related: [{ id: 't2', title: 'Tiles', group: 'Kitchen' }], instruction: 'two weekends' })
    expect(out.groups).toEqual([{ id: 'g1', name: 'Kitchen' }])
    expect(out.related).toEqual([{ id: 't2', title: 'Tiles', group: 'Kitchen' }])
    expect(out.task.rank).toBeUndefined()
  })
})

describe('shapeProposal', () => {
  it('keeps expected parts and drops everything else', () => {
    const out = shapeProposal({ summary: 's', evil: 'x', schedule: [{ id: 't1', time: '09:00', durationMinutes: 30, reason: 'r', cmd: 'rm' }], breakdown: null })
    expect(out.schedule[0]).toEqual({ id: 't1', date: '', time: '09:00', durationMinutes: 30, reason: 'r' })
    expect(out.evil).toBeUndefined()
    expect(shapeProposal('garbage').schedule).toEqual([])
  })
})

describe('usage', () => {
  const fakeRef = (start) => {
    let n = start
    return {
      transaction: async (fn) => {
        const next = fn(n)
        if (next === undefined) return { committed: false }
        n = next
        return { committed: true }
      },
      get count() { return n },
    }
  }
  it('counts up to the limit then refuses', async () => {
    const ref = fakeRef(0)
    expect(await reserveRequest(ref, 2)).toBe(true)
    expect(await reserveRequest(ref, 2)).toBe(true)
    expect(await reserveRequest(ref, 2)).toBe(false)
    expect(ref.count).toBe(2)
  })
  it('keys by UTC day and resets at the next UTC midnight', () => {
    const d = new Date('2026-12-21T23:30:00Z')
    expect(dayKey(d)).toBe('2026-12-21')
    expect(nextResetIso(d)).toBe('2026-12-22T00:00:00.000Z')
  })
})

describe('handlePlanRequest', () => {
  const ok = { reserve: async () => true, generate: async () => ({ summary: 'hi', schedule: [] }) }

  it('refuses callers who are not signed in, before anything else runs', async () => {
    const generate = vi.fn()
    const reserve = vi.fn()
    await expect(handlePlanRequest({ auth: null, data: plan() }, { generate, reserve })).rejects.toMatchObject({ code: 'unauthenticated' })
    expect(generate).not.toHaveBeenCalled()
    expect(reserve).not.toHaveBeenCalled()
  })

  it('rejects malformed requests without spending the allowance', async () => {
    const reserve = vi.fn(async () => true)
    await expect(handlePlanRequest({ auth: { uid: 'u' }, data: { type: 'x' } }, { ...ok, reserve })).rejects.toMatchObject({ code: 'invalid-argument' })
    expect(reserve).not.toHaveBeenCalled()
  })

  it('refuses over the daily limit with a reset time', async () => {
    const generate = vi.fn()
    await expect(handlePlanRequest({ auth: { uid: 'u' }, data: plan() }, { reserve: async () => false, generate, now: () => new Date('2026-12-21T10:00:00Z') })).rejects.toMatchObject({
      code: 'resource-exhausted',
      details: { resetAt: '2026-12-22T00:00:00.000Z' },
    })
    expect(generate).not.toHaveBeenCalled()
  })

  it('sends the model only the sanitized request and returns a shaped proposal', async () => {
    const generate = vi.fn(async () => ({ summary: 'done', schedule: [{ id: 't1', time: '09:00', reason: 'ok' }], junk: 1 }))
    const res = await handlePlanRequest({ auth: { uid: 'u' }, data: plan({ tasks: [task(1, { notes: 'SECRET' })] }) }, { ...ok, generate })
    const arg = generate.mock.calls[0][0]
    expect(arg.content).toContain('SECRET') // notes are sent (the app removes private tasks before this point)
    expect(arg.system).toBe(systemPromptFor('plan_day'))
    expect(res.proposal.summary).toBe('done')
    expect(res.proposal.junk).toBeUndefined()
  })

  it('maps model failures to a plain unavailable error without leaking details', async () => {
    const err = await handlePlanRequest({ auth: { uid: 'u' }, data: plan() }, { ...ok, generate: async () => { throw new Error('API key abc123 invalid') } }).catch((e) => e)
    expect(err).toBeInstanceOf(ApiError)
    expect(err.code).toBe('unavailable')
    expect(err.message).not.toMatch(/abc123/)
  })
})

describe('assist request', () => {
  const assist = (over = {}) => ({
    type: 'assist',
    today: '2026-12-21',
    windowStart: '2026-12-21T09:00',
    windowEnd: '2026-12-23T18:00',
    tasks: [task(1, { notes: 'n'.repeat(900), due: '2026-12-24' })],
    scheduled: [{ id: 's1', title: 'Report', date: '2026-12-22', time: '09:00', minutes: 60, recurring: false, notes: 'x', realId: 'uuid' }, { id: 'bad', title: 'x' }],
    days: Array.from({ length: 20 }, (_, i) => ({ date: `2026-12-${21 + (i % 9)}`, weekday: 'Monday', busy: [{ start: '09:00', end: '10:00', pinned: true }], title: 'leak' })),
    categories: ['Work', 'Home'],
    profile: 'p'.repeat(2000),
    instruction: 'plan',
    ...over,
  })

  it('keeps the window and days, caps notes and profile, and drops unknown fields', () => {
    const out = sanitizeRequest(assist())
    expect(out.windowStart).toBe('2026-12-21T09:00')
    expect(out.days).toHaveLength(14)
    expect(out.tasks[0].notes).toHaveLength(500)
    expect(out.tasks[0].due).toBe('2026-12-24')
    expect(out.profile).toHaveLength(1000)
    expect(out.scheduled).toEqual([{ id: 's1', title: 'Report', date: '2026-12-22', time: '09:00', minutes: 60, recurring: false, notes: 'x' }])
    expect(JSON.stringify(out)).not.toMatch(/leak|uuid/)
    expect(out.categories).toEqual(['Work', 'Home'])
  })

  it('keeps a valid focusDate and falls back to today', () => {
    expect(sanitizeRequest(assist({ focusDate: '2026-12-22' })).focusDate).toBe('2026-12-22')
    expect(sanitizeRequest(assist({ focusDate: 'junk' })).focusDate).toBe('2026-12-21')
  })

  it('rejects a request with no days or a backwards window', () => {
    expect(() => sanitizeRequest(assist({ days: [] }))).toThrow(BadRequest)
    expect(() => sanitizeRequest(assist({ windowEnd: '2026-12-21T08:00' }))).toThrow(BadRequest)
    expect(() => sanitizeRequest(assist({ windowStart: 'tomorrow' }))).toThrow(BadRequest)
  })

  it('shapeProposal keeps created tasks, moves and per-entry dates', () => {
    const out = shapeProposal({
      summary: 's',
      create: [{ ref: 'n1', title: 'T', minutes: 30, notes: 'x', category: 'Work' }],
      schedule: [{ id: 'n1', date: '2026-12-22', time: '09:00' }],
      move: [{ id: 's1', date: '2026-12-22', time: '10:00', reason: 'r', cmd: 'x' }],
    })
    expect(out.create[0]).toMatchObject({ ref: 'n1', title: 'T', minutes: 30 })
    expect(out.schedule[0].date).toBe('2026-12-22')
    expect(out.move[0]).toEqual({ id: 's1', date: '2026-12-22', time: '10:00', reason: 'r' })
  })

  it('has a prompt that covers priority, moves and the profile', () => {
    const p = systemPromptFor('assist')
    expect(p).toContain('"move"')
    expect(p).toContain('profile')
    expect(p).toContain('due')
  })
})
