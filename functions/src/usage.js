// Per-account daily request count, kept at aiUsage/<uid>/<day> in the Realtime
// Database. Only this server code (admin SDK) can touch it: the database rules
// reject every path they do not list, so clients cannot read or write it.
export const dayKey = (now = new Date()) => now.toISOString().slice(0, 10)

export function nextResetIso(now = new Date()) {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1))
  return d.toISOString()
}

/**
 * Counts one request against today's allowance.
 * @param {{transaction: (fn: (cur: number|null) => number|undefined) => Promise<{committed: boolean}>}} ref
 * @returns {Promise<boolean>} false when the daily limit is already used up
 */
export async function reserveRequest(ref, limit) {
  const res = await ref.transaction((cur) => ((cur ?? 0) >= limit ? undefined : (cur ?? 0) + 1))
  return Boolean(res.committed)
}
