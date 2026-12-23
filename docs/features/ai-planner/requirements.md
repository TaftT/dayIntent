---
id: ai-planner
type: feature
title: "AI planner"
status: in-progress
depends_on: [encrypted-sync, daily-rollover, move-undo-redo]
files: [src/components/backlog/BacklogPage.jsx, src/components/dayview/DayView.jsx, src/components/itemdetail/ItemDetailModal.jsx, src/hooks/useBacklogItems.js, src/store/useEntityStore.js, src/store/useAuthStore.js, src/data/types.js, firebase.json, src/components/legal/TermsPage.jsx]
---

# AI planner

## Why
The backlog grows faster than it gets planned. The owner wants an assistant, available only to signed-in users, that keeps the backlog tidy, treats the order of the backlog as the user's priority, and places tasks into free time on the calendar strategically. The AI is Google Gemini, called through a small server function so the API key is never in the browser.

## What it does
Behaviors a person could check:

1. **Sign-in required.** The AI buttons only appear when cloud sign-in is configured. Signed out, they show "Sign in to use AI planning" instead of working. With no Firebase settings, no AI UI is shown at all (same rule as sync). Offline, the buttons are disabled with a short reason.
2. **Preset buttons plus a free instruction.** The backlog page and the day view offer three one-tap actions, **Plan today**, **Plan tomorrow** and **Clean backlog**, and an optional one-line box ("I only have 2 hours tonight, focus on work").
   - *Plan today / Plan tomorrow*: proposes times for backlog items in the free time of that day.
   - *Clean backlog*: proposes a better backlog order and tidy-ups (items that look like duplicates, stale items worth archiving, items with no duration).
   - *Break this down*: on a task's detail form, a **Break down with AI** button (with an optional hint such as "it's a kitchen remodel, I have two weekends") proposes sub-tasks for that one task. Each has a title, a duration, an order, and a suggested group (an existing group or a new one). Related tasks already in the backlog can be suggested for grouping with it. Applying creates the sub-tasks, linked to the original as its children, and any new group.
3. **Backlog order is priority.** The user's manual backlog order is the priority signal. When planning a day, higher items are placed first; the AI only places a lower item ahead of a higher one when the higher one cannot fit, and says why. *Clean backlog* may propose a new order, always with a reason for each move.
4. **Proposal shown in the normal screens, nothing applied yet.** The proposed changes appear in the existing UI: new time blocks on the day view drawn as dashed previews, a re-ordered, highlighted list on the backlog page, and proposed sub-tasks listed under the task in the backlog (dashed rows, grouped under the proposed group) and in its form. A bar at the bottom shows **Apply**, **Edit** and **Discard**.
   - *Apply* makes every remaining change at once. The bar then offers **Undo**, which reverses exactly what was applied.
   - *Edit* opens a list of every change where the person can untick any of them, change a block's time or length, rename or retime a proposed sub-task, rename a new group, or reorder the proposed backlog order, then Apply.
   - *Discard* throws the proposal away with no change.
5. **Each change has a reason.** Tapping a previewed block or moved row shows the AI's one-line reason.
6. **Per-task privacy.** Each task has a **Keep private from AI** switch. A private task is never sent to Gemini in any request, and its **Break down with AI** button is disabled with that reason. It also counts as a fixed busy block when it is scheduled (only its start and end time are sent, never its title), so the AI does not double-book that time.
7. **Only what is needed is sent.** Each request sends only the fields that request needs (see the plan's table), never the whole database. Notes, journal entries, checklists, weather and account details are never sent. Names are replaced by short temporary ids for the request.
8. **First-use notice.** Before the first request on a device, a dialog explains what is sent, that it goes to Google's Gemini service, and that private tasks are never sent. The person must accept to continue. The Terms and Privacy text say the same.
9. **Limits are visible.** There is a per-account daily request limit. When it is reached, the buttons say when they will work again.
10. **Safe failures.** If the AI service is down, slow, over limit or returns something unusable, the person sees a plain message, and nothing in their data changes.

## Rules it must keep
- **The AI never writes data.** (It may *propose* new sub-tasks and groups; they exist only after Apply.) The server function returns a proposal only. All changes happen on the device, after the person taps Apply, through the normal repository, so they sync, undo and back up like any other edit.
- **The API key stays on the server** (a Firebase secret). It is never in the app bundle, the repo, the browser or the logs.
- **Sign-in is checked on the server**, not just hidden in the UI. A request without a valid signed-in session is refused.
- **Private tasks are filtered on the device** before anything is sent. The server rebuilds every request from a short whitelist of fields, so nothing else the app sent can reach the model.
- **Validate everything the AI returns.** Unknown ids are ignored; times snap to 10 minutes; dates must be inside the requested range; blocks may not overlap locked items or other busy time; the number of changes is capped. Task titles are untrusted text sent to a language model, so the AI's output may only be ids and values in a fixed shape, never actions.
- **Local-first holds.** The app works fully without the AI. A failed or slow AI call never blocks or delays a local write.
- **Locked sync hides tasks.** Tasks hidden while sync is locked are not sent.
- **Break-down limits:** at most 12 proposed sub-tasks per request; sub-tasks inherit the parent's category and sync setting and are never marked private unless the parent is (a private parent cannot be broken down).
- **Respect existing invariants:** rollover and sync rules in `CLAUDE.md` still apply; applying a proposal is an ordinary write, so it keeps `updatedAt` rules.
- **Cost is bounded:** per-account daily limit, request size cap, short timeout, and a maximum number of server instances.

## Out of scope for now
- A free-form chat assistant (a later phase).
- Plans longer than one day, and planning around recurring items' future dates.
- Learning from the user's history, or using journal text.
- Voice input, automatic daily runs, or notifications that the AI has a suggestion.
- Letting the AI edit titles or notes of existing tasks, or create tasks other than break-down sub-tasks.
- Breaking down more than one task per request, or sub-tasks nested more than one level deep.
- Other AI providers.
