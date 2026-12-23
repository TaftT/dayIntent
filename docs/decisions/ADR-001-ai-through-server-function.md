---
id: adr-001-ai-through-server-function
type: decision
title: "Call Gemini through a signed-in-only server function"
status: accepted
date: 2026-12-21
files: [functions/index.js, functions/src/handler.js, src/ai/aiClient.js]
---

# Call Gemini through a signed-in-only server function

## Context
The AI planner needs Google's Gemini API, which requires a secret API key. DayIntent is a browser app with no server today (Firebase Hosting and Realtime Database only). Options:

1. **Firebase Cloud Function (chosen).** The browser calls a function; the function checks the sign-in token, counts the request against a daily limit, calls Gemini with a key kept in Secret Manager, and returns a proposal. Needs the Blaze (pay-as-you-go) plan.
2. **Each user pastes their own Gemini key**, called straight from the browser. No server or cost to the owner, but the key lives in the browser, and "the user must be signed in" cannot be enforced.
3. **A proxy on another host** (for example a Cloudflare Worker). Same idea as option 1, but sign-in tokens would have to be verified by hand and it adds a second place to run and secure.

## Decision
Use a Firebase Cloud Function (`planWithAI`). The owner approved this on 2026-12-21. The function only returns suggestions; the app validates them and writes any change itself.

## Consequences
- Sign-in is enforced on the server, and the key never reaches the browser.
- Task text leaves the encrypted-sync boundary for AI requests. This is why the app sends the minimum, honours a per-task private switch, shows a first-use notice, and the privacy page says so.
- Costs money per request: the function has a daily per-account limit, a request-size cap, a timeout and a maximum number of instances. Set a budget alert on the project.
- The function and the app each enforce their own limits and checks, so a modified app cannot send more than the server allows.
- Watch: the Gemini plan's data-use terms (free and paid tiers differ). The privacy wording must match the plan actually used.
