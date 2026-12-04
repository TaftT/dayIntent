// Pure helpers for the local admin dashboard (no Firebase, no network), so they can be unit tested.

// What one user's cloud data looks like (see src/sync/syncEngine.js).
const COLLECTIONS = ['items', 'instances', 'categories', 'groups', 'journals', 'weatherDays', 'deletedItems', 'deletedInstances', 'meta']
const RECORD_COLLECTIONS = ['items', 'instances', 'categories', 'groups', 'journals', 'weatherDays']

const byteLength = (value) => (value == null ? 0 : Buffer.byteLength(JSON.stringify(value), 'utf8'))

/**
 * Size and shape of one user's data. Looks only at counts, sizes and plaintext timestamps.
 * The encrypted content itself is never returned (the admin can't read it anyway).
 */
function summarizeUserData(tree) {
  const data = tree && typeof tree === 'object' ? tree : {}
  const counts = {}
  const bytesBy = {}
  let lastActivity = null
  for (const key of COLLECTIONS) {
    const node = data[key]
    counts[key] = node && typeof node === 'object' ? Object.keys(node).length : 0
    bytesBy[key] = byteLength(node)
  }
  for (const key of RECORD_COLLECTIONS) {
    for (const record of Object.values(data[key] ?? {})) {
      const t = record && typeof record === 'object' ? record.updatedAt : null
      if (typeof t === 'string' && (!lastActivity || t > lastActivity)) lastActivity = t
    }
  }
  const unknown = Object.keys(data).filter((k) => !COLLECTIONS.includes(k))
  const bytes = Object.keys(data).length ? byteLength(data) : 0
  return {
    bytes,
    records: RECORD_COLLECTIONS.reduce((n, k) => n + counts[k], 0),
    counts,
    bytesBy,
    lastActivity,
    hasData: bytes > 0,
    hasRecoveryKey: Boolean(data.meta && data.meta.recovery),
    hasKeyWrap: Boolean(data.meta && data.meta.keyWrap),
    unknownKeys: unknown,
  }
}

/** Roll-up numbers for the top of the dashboard. */
function summarizeTotals(users, orphans, now = Date.now()) {
  const day = 24 * 60 * 60 * 1000
  const within = (iso, days) => Boolean(iso) && now - Date.parse(iso) <= days * day
  return {
    users: users.length,
    verified: users.filter((u) => u.emailVerified).length,
    disabled: users.filter((u) => u.disabled).length,
    withData: users.filter((u) => u.data.hasData).length,
    withRecoveryKey: users.filter((u) => u.data.hasRecoveryKey).length,
    active7: users.filter((u) => within(u.lastSignIn, 7)).length,
    active30: users.filter((u) => within(u.lastSignIn, 30)).length,
    new7: users.filter((u) => within(u.createdAt, 7)).length,
    new30: users.filter((u) => within(u.createdAt, 30)).length,
    orphans: orphans.length,
    bytes: [...users, ...orphans].reduce((n, u) => n + u.data.bytes, 0),
    records: [...users, ...orphans].reduce((n, u) => n + u.data.records, 0),
  }
}

/**
 * A delete only goes ahead when the typed confirmation is the account's email
 * (or its uid, for data with no account), so a stray click can't remove someone.
 */
function checkDeleteRequest({ uid, mode, confirm }, email) {
  if (typeof uid !== 'string' || !/^[A-Za-z0-9_-]{6,128}$/.test(uid)) return 'Invalid user id.'
  if (mode !== 'data' && mode !== 'account') return 'Unknown delete mode.'
  const typed = String(confirm ?? '').trim().toLowerCase()
  const expected = [email, uid].filter(Boolean).map((s) => s.toLowerCase())
  if (!typed || !expected.includes(typed)) return 'The confirmation text does not match.'
  if (mode === 'account' && !email && typed !== uid.toLowerCase()) return 'The confirmation text does not match.'
  return null
}

module.exports = { COLLECTIONS, summarizeUserData, summarizeTotals, checkDeleteRequest, byteLength }
