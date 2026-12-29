// The whole request flow with its outside dependencies (Gemini, the usage
// counter) passed in, so it can be tested without a network or Firebase.
import { sanitizeRequest, BadRequest } from './sanitize.js'
import { systemPromptFor, userContentFor } from './prompt.js'
import { shapeProposal } from './shapeProposal.js'
import { nextResetIso } from './usage.js'

export class ApiError extends Error {
  constructor(code, message, details) {
    super(message)
    this.code = code
    this.details = details
  }
}

/**
 * @param {{auth?: {uid: string}|null, data: unknown}} request
 * @param {{reserve: (uid: string) => Promise<boolean>, generate: (args: {system: string, content: string}) => Promise<unknown>, now?: () => Date}} deps
 */
export async function handlePlanRequest(request, deps) {
  if (!request.auth?.uid) throw new ApiError('unauthenticated', 'Sign in to use AI planning.')
  let payload
  try {
    payload = sanitizeRequest(request.data)
  } catch (e) {
    if (e instanceof BadRequest) throw new ApiError('invalid-argument', 'That request could not be understood.')
    throw e
  }
  if (!(await deps.reserve(request.auth.uid))) {
    throw new ApiError('resource-exhausted', 'Daily AI limit reached.', { resetAt: nextResetIso(deps.now?.()) })
  }
  let raw
  try {
    raw = await deps.generate({ system: systemPromptFor(payload.type), content: userContentFor(payload) })
  } catch (e) {
    // Log what kind of failure it was, never the request or the model's reply (both contain task text).
    const safe = e?.name === 'SyntaxError' ? 'reply was not valid JSON' : String(e?.message ?? '').slice(0, 300)
    console.error('Gemini call failed', { name: e?.name, status: e?.status ?? e?.code, message: safe })
    throw new ApiError('unavailable', 'The AI service is unavailable right now. Try again in a moment.')
  }
  const proposal = shapeProposal(raw, payload.type)
  // Counts only, never content: lets the logs show what the model returned when the app could use none of it.
  console.info('planWithAI reply', { type: payload.type, create: proposal.create.length, schedule: proposal.schedule.length, move: proposal.move.length, order: proposal.order.length })
  return { proposal }
}
