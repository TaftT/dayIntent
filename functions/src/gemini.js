import { GoogleGenAI } from '@google/genai'
import { RESPONSE_SCHEMA } from './schema.js'

/** Calls Gemini and returns the parsed JSON reply. Throws if it is not valid JSON. */
export async function generateProposal({ apiKey, model, system, content }) {
  const ai = new GoogleGenAI({ apiKey })
  const res = await ai.models.generateContent({
    model,
    contents: content,
    config: {
      systemInstruction: system,
      responseMimeType: 'application/json',
      responseSchema: RESPONSE_SCHEMA,
      temperature: 0.3,
      maxOutputTokens: 8192,
    },
  })
  return JSON.parse(res.text)
}
