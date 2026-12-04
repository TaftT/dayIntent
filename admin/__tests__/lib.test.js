import { describe, it, expect } from 'vitest'
import lib from '../lib.cjs'

const { summarizeUserData, summarizeTotals, checkDeleteRequest } = lib

describe('summarizeUserData', () => {
  it('counts records, sizes and the latest plaintext timestamp without exposing content', () => {
    const tree = {
      items: { a: { updatedAt: '2026-11-01T00:00:00Z', ciphertext: 'xxxx' }, b: { updatedAt: '2026-12-01T00:00:00Z', ciphertext: 'yy' } },
      instances: { i1: { updatedAt: '2026-10-01T00:00:00Z' } },
      deletedItems: { gone: '2026-12-02T00:00:00Z' },
      meta: { salt: 's', recovery: { wrapped: 'w' } },
    }
    const s = summarizeUserData(tree)
    expect(s.counts.items).toBe(2)
    expect(s.records).toBe(3)
    expect(s.lastActivity).toBe('2026-12-01T00:00:00Z')
    expect(s.hasRecoveryKey).toBe(true)
    expect(s.hasKeyWrap).toBe(false)
    expect(s.bytes).toBe(Buffer.byteLength(JSON.stringify(tree)))
    expect(JSON.stringify(s)).not.toContain('xxxx')
  })

  it('handles a user with no data', () => {
    const s = summarizeUserData(null)
    expect(s.bytes).toBe(0)
    expect(s.hasData).toBe(false)
    expect(s.lastActivity).toBeNull()
  })
})

describe('summarizeTotals', () => {
  it('rolls up users, activity windows and storage', () => {
    const now = Date.parse('2026-12-10T00:00:00Z')
    const mk = (over, bytes = 100) => ({
      emailVerified: false,
      disabled: false,
      createdAt: '2026-01-01T00:00:00Z',
      lastSignIn: '2026-01-01T00:00:00Z',
      data: { bytes, records: 2, hasData: bytes > 0, hasRecoveryKey: false },
      ...over,
    })
    const users = [mk({ emailVerified: true, lastSignIn: '2026-12-08T00:00:00Z', createdAt: '2026-12-05T00:00:00Z' }), mk({ disabled: true }, 0)]
    const t = summarizeTotals(users, [mk({}, 50)], now)
    expect(t).toMatchObject({ users: 2, verified: 1, disabled: 1, withData: 1, active7: 1, active30: 1, new7: 1, orphans: 1, bytes: 150, records: 6 })
  })
})

describe('checkDeleteRequest', () => {
  const uid = 'abc123XYZ789'
  it('accepts the email or the uid as confirmation, case-insensitively', () => {
    expect(checkDeleteRequest({ uid, mode: 'account', confirm: 'Person@Example.com' }, 'person@example.com')).toBeNull()
    expect(checkDeleteRequest({ uid, mode: 'data', confirm: uid }, 'person@example.com')).toBeNull()
  })
  it('refuses a wrong or missing confirmation, bad ids and unknown modes', () => {
    expect(checkDeleteRequest({ uid, mode: 'account', confirm: 'nope' }, 'person@example.com')).toMatch(/confirmation/)
    expect(checkDeleteRequest({ uid, mode: 'account', confirm: '' }, 'person@example.com')).toMatch(/confirmation/)
    expect(checkDeleteRequest({ uid: '../x', mode: 'data', confirm: '../x' }, null)).toMatch(/Invalid/)
    expect(checkDeleteRequest({ uid, mode: 'wipe', confirm: uid }, null)).toMatch(/mode/)
  })
})
