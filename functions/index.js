// Cloud Function behind the app's AI planner. It checks the caller is signed in,
// counts the request against a daily limit, asks Gemini for a proposal, and
// returns it. It never reads or writes the user's tasks: the app sends only the
// minimal request and applies the result itself.
import { initializeApp } from 'firebase-admin/app'
import { getDatabase } from 'firebase-admin/database'
import { onCall, HttpsError } from 'firebase-functions/v2/https'
import { defineSecret, defineString } from 'firebase-functions/params'
import { handlePlanRequest, ApiError } from './src/handler.js'
import { generateProposal } from './src/gemini.js'
import { dayKey, reserveRequest } from './src/usage.js'
import { DEFAULT_DAILY_LIMIT } from './src/limits.js'

initializeApp()

const geminiKey = defineSecret('GEMINI_API_KEY')
const geminiModel = defineString('GEMINI_MODEL', { default: 'gemini-3.5-flash-lite' })
const dailyLimit = defineString('AI_DAILY_LIMIT', { default: String(DEFAULT_DAILY_LIMIT) })

export const planWithAI = onCall(
  { secrets: [geminiKey], maxInstances: 5, timeoutSeconds: 60, memory: '256MiB' },
  async (request) => {
    try {
      return await handlePlanRequest(request, {
        reserve: (uid) =>
          reserveRequest(getDatabase().ref(`aiUsage/${uid}/${dayKey()}`), Number(dailyLimit.value()) || DEFAULT_DAILY_LIMIT),
        generate: ({ system, content }) =>
          generateProposal({ apiKey: geminiKey.value(), model: geminiModel.value(), system, content }),
      })
    } catch (e) {
      if (e instanceof ApiError) throw new HttpsError(e.code, e.message, e.details)
      // Log the kind of failure only, never the request (it contains task text).
      console.error('planWithAI failed', e?.name)
      throw new HttpsError('internal', 'Something went wrong.')
    }
  },
)
