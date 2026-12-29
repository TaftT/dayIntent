---
id: ai-planner-handoff
type: handoff
title: "AI planner handoff"
status: draft
feature: ai-planner
date: 2026-12-21
files: [functions/index.js, functions/src/handler.js, functions/src/sanitize.js, src/ai/buildAiContext.js, src/ai/validateProposal.js, src/ai/applyProposal.js, src/store/useAiStore.js, src/components/ai/AiProposalBar.jsx, firebase.json]
---

# AI planner handoff

## What changed
Signed-in users get a **✨ AI** button on the backlog page and the day view. It offers **Plan today**, **Plan tomorrow** and **Clean backlog**, a one-line instruction box, and work hours. An item's form also has **Keep private from AI** and **Break down with AI**. The AI returns a proposal, which shows as dashed blocks on the day grid, a re-ordered backlog list with small ✨ chips, and a card of proposed sub-tasks and tidy-ups. A bar at the bottom offers **Apply**, **Edit** and **Discard**; after Apply it offers **Undo**. The request goes to a new Firebase Cloud Function (`functions/`) that holds the Gemini key, checks sign-in and applies a daily limit.

**Not yet done:** the function has not been deployed and has never talked to the real Gemini API. It needs the Blaze plan, the key secret and a deploy (see `functions/README.md`). The screens were checked in a browser with a fake proposal; every test uses a fake AI.

## What you should understand
- [ ] The AI never writes data. The function returns suggestions; `validateProposal` treats them as untrusted, and only `applyProposal` writes, through the normal store, after Apply.
- [ ] What leaves the device is decided in one place, `buildAiContext`: temporary ids, task notes as plain text (clipped to 500 characters), no private tasks at all, busy times without titles. The server also rebuilds the request from a whitelist (`sanitize.js`), so a changed app cannot send more.
- [ ] This is the one feature where task text is readable outside the encrypted sync. The privacy page, terms and the first-use notice say so; the wording must match the Gemini plan you actually use (free and paid tiers treat submitted data differently).
- [ ] Backlog order (`item.order`) is the priority. Reordering only reassigns the slots the proposed tasks already hold, so other tasks keep their place.
- [ ] Undo is the AI's own: each apply step records how to reverse itself. It is separate from the day-view move history.
- [ ] Cost control is layered: per-account daily count in `aiUsage/<uid>/<day>` (admin-only path), size caps, timeout, max 5 instances. Set a budget alert on the project.

## Risks
- Real Gemini behaviour is untested: schema support (`responseSchema` with uppercase types), model name, and answer quality may need tuning in `prompt.js` and `schema.js`.
- `functions/package.json` versions are unverified until `npm install` runs; Node 22 is assumed.
- The reminder toast can overlap the AI bar briefly on desktop.
- Edit changes a block's time but does not re-check overlaps; Apply skips blocks whose time has passed but will not stop two blocks overlapping.
- Break down is only offered for non-recurring saved tasks; unsaved form edits are not sent.
- `database.rules.json` was not changed; it already rejects unlisted paths, which keeps `aiUsage` server-only. Confirm with `database.rules.check.mjs` if you change the rules.

## Files
- `functions/index.js`: the callable function `planWithAI`.
- `functions/src/handler.js`: request flow (sign-in, limit, sanitize, Gemini, shape).
- `functions/src/sanitize.js`: whitelist of request fields.
- `functions/src/prompt.js`, `schema.js`: what Gemini is told and the only reply shape it may use.
- `src/ai/buildAiContext.js`: what is sent. `validateProposal.js`: what is accepted. `applyProposal.js`: what is written, plus undo. `aiClient.js`: the call.
- `src/store/useAiStore.js`: proposal state, keep/edit, apply, undo.
- `src/components/ai/`: button, launcher modal with first-use notice, proposal bar, edit modal, day and backlog previews.
- `src/components/itemdetail/ItemDetailModal.jsx`: private switch and break-down button.
- `firebase.json`: functions section and CSP host.

## How to check
1. `npm test` (all pass, including `src/ai`, `functions/src/__tests__`, `src/store/__tests__/aiStore.test.js`) and `npm run build`.
2. Deploy per `functions/README.md`, sign in, add a few backlog tasks, tap ✨ AI > Plan tomorrow: dashed blocks and the bar appear; Apply schedules them; Undo removes them.
3. Mark a task private, run Clean backlog, and check in the function logs or the browser's network tab that its title is absent from the request.
4. Open a task, Break down with AI: sub-tasks and a group are previewed; Apply creates them linked under the task.

## Revision 2 (2026-12-24)
- **Notes are sent** unless the task is marked Keep private from AI. Privacy, Terms, the first-use notice and the home page say so. Consent is versioned (`2`), so everyone sees the new notice once.
- **One prompt box.** ✨ AI now opens a text box. Plan today, Plan tomorrow, Plan my week, Clean up backlog and Add tasks only fill the box; Send runs it as a single `assist` request. Break down from a task still uses its own request.
- **The AI can create, order and schedule** in one reply: `create[]` with refs (`n1`...), `order[]` and `schedule[]` (with a date inside the next 7 days) may point at either a backlog task or a created one. Apply creates first, then orders, then schedules; Undo removes the created tasks too.
- The older `plan_day` and `clean_backlog` request types are still supported by the server and client but no screen uses them now.
- **Risk:** the model may return times that clash; the validator drops those and the bar's count shows what was kept. Real-Gemini quality of the new prompt is untested. Deploy the function and the app together.

## Revision 3 (2026-12-25)
- **Needs a database rules deploy** (`firebase deploy --only database`) before the memory text can sync: `database.rules.json` gained an `aiProfile` record. The rules check script (`database.rules.check.mjs`) has two new cases but I could not run it here (it needs the emulator setup described at its top); the JSON itself parses.
- From/To date-time pickers replace the daily hours. Chips: Plan today, tomorrow, my week, Optimize my day, Clean up backlog, Add tasks.
- The AI can now **move** calendar items (not pinned, finished, private or past). Moves are applied directly and are not charged to the planner score. Calendar titles and notes inside the window are sent for this, which Privacy, Terms and the first-use notice now say.
- "What the AI should know" is stored locally and synced encrypted; it is saved when the box loses focus and on Send, and hidden while sync is locked.
- New optional `dueDate` on tasks (More options > Due date).
- **Risks:** real-Gemini behaviour of the longer prompt is untested; two devices editing the memory text at the same moment resolve by last write; the backlog page now has the AI button floating above the + button like the day page.

## Revision 3a (2026-12-25): the day you are looking at
- The AI window opens on the day being viewed (backlog: today). Chips and the From/To window are built around that day, and the request carries `focusDate` so a request with no day or time works on it.
- A schedule or move entry with no date now means that day (the reply schema also requires a date). A missing date was the likeliest reason a created task did not get scheduled.
- When nothing in a reply can be used, the bar says how many suggestions were dropped and why they usually are; the function logs counts of what Gemini returned (never content).

## Revision 4 (2026-12-28): weather
- With weather on, an `assist` request also carries the forecast for the dates in the window: date, high, low, and hourly (06:00-21:00) temperature, chance of rain or snow and condition. **No location.** Home location only; events elsewhere are not reflected.
- `src/ai/weatherForAi.js` builds it, `sanitize.js` filters it again (fixed condition words, no free text), and `prompt.js` says when to use it.
- Consent version is now `4`, so everyone sees the first-use notice again. Privacy and Terms mention the forecast.
- **Risk:** not tried against real Gemini. Deploy the function and the app together.

## Revision 5 (2026-12-28): day summary, saved prompts, history
- **Summarize my day** at the top of the AI popup sends the viewed day (today, if a future day is open) as a `day_summary` request. `src/ai/daySummaryContext.js` builds it and appends the reply under the journal; existing text is never changed. Notes kept out of the journal are not sent.
- **Saved prompts and history** (`src/ai/promptLibrary.js`) stay on the device, per account. They do not sync.
- **Send** is in the popup's fixed footer.
- Consent version is now `5`. The function must be deployed with the app.
- **Risk:** not tried against real Gemini, and the signed-in popup was not checked in a browser.
