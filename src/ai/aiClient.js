// The one place the app talks to the AI service. Everything it needs is passed
// in as a minimal, already-filtered payload (see buildAiContext); this just
// carries it to the signed-in-only cloud function and turns failures into plain
// messages.
import { httpsCallable } from 'firebase/functions'
import { cloudFunctions, firebaseEnabled } from '../firebase/config.js'

export class AiError extends Error {
  constructor(message, code = 'unknown', resetAt = null) {
    super(message)
    this.code = code
    this.resetAt = resetAt
  }
}

const MESSAGES = {
  unauthenticated: 'Sign in to use AI planning.',
  'invalid-argument': 'That request could not be understood. Try again.',
  unavailable: 'The AI service is unavailable right now. Try again in a moment.',
  'deadline-exceeded': 'The AI took too long to answer. Try again.',
  internal: 'Something went wrong on the AI service. Try again later.',
  'permission-denied': 'AI planning is not available for this account.',
}

function formatReset(resetAt) {
  if (!resetAt) return 'tomorrow'
  const d = new Date(resetAt)
  return Number.isNaN(d.getTime()) ? 'tomorrow' : d.toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' })
}

/** @returns {Promise<object>} the raw proposal from the server (validate before use) */
export async function requestProposal(payload, { call } = {}) {
  if (!firebaseEnabled && !call) throw new AiError('AI planning is not set up.', 'disabled')
  if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new AiError('You are offline. AI planning needs a connection.', 'offline')
  const fn = call ?? httpsCallable(cloudFunctions, 'planWithAI')
  try {
    const res = await fn(payload)
    return res.data.proposal
  } catch (e) {
    const code = String(e?.code ?? '').replace('functions/', '')
    if (code === 'resource-exhausted') {
      const resetAt = e?.details?.resetAt ?? null
      throw new AiError(`You have used today's AI requests. They reset ${formatReset(resetAt)}.`, code, resetAt)
    }
    throw new AiError(MESSAGES[code] ?? 'The AI request failed. Try again.', code || 'unknown')
  }
}
