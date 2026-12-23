# AI planner function

`planWithAI` is the only function. It is called by the app through Firebase's callable-function client and
refuses anyone who is not signed in. Design: `docs/features/ai-planner/plan.md`.

## One-time setup (owner)
1. Move the Firebase project to the **Blaze** plan and set a budget alert.
2. `firebase functions:secrets:set GEMINI_API_KEY` and paste the Gemini key. It is never put in the repo.
3. Optional settings (defaults in `index.js`): `GEMINI_MODEL` (default `gemini-3.5-flash-lite`) and
   `AI_DAILY_LIMIT` (default 20 requests per account per day). Set them in `functions/.env.dayintent`
   or when prompted by `firebase deploy`.
4. `cd functions && npm install`.

## Deploy
`firebase deploy --only functions`, then deploy the app as usual (`npm run deploy`). The app's
Content-Security-Policy in `firebase.json` already allows `*.cloudfunctions.net`.

## Tests
The pure parts (`src/`) are covered by the root test suite: `npm test` from the repo root.
No test calls the real Gemini API.
