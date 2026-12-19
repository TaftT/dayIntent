---
id: year-goals-plan
type: plan
title: "Year goals plan"
status: planned
feature: year-goals
---

# Year goals plan

## Approach
Two new kinds of record, **Want** and **Goal**, stored in IndexedDB and synced the same way categories and groups are. A pure helper works out goal progress and the SMART checklist so both can be tested without a screen. The UI is a new **Plan** page that wraps the existing backlog page and adds Wants and Goals next to it.

## Needs approval
This changes a data shape, the sync engine and the Firebase security rules. Do not build until the owner approves:
- **New stored data**: two new IndexedDB stores (`wants`, `goals`) and a database version bump in `src/data/db.js`.
- **New synced data**: new cloud paths `users/<uid>/wants` and `users/<uid>/goals`, encrypted like items. Deletions need tombstones because the sync switch is per record (see the comment block at the top of `src/sync/syncEngine.js`).
- **Security rules**: `database.rules.json` rejects unknown paths, so it must gain `wants` and `goals` entries shaped like `items`. These rules are deployed separately from the app with `firebase deploy --only database`.
- **Sign-out and locked-sync behaviour** change: synced goals and wants join the set that is purged on sign-out and hidden while locked.

## Data

| Record | Fields |
| --- | --- |
| Want | `id`, `text`, `note`, `status` (`open` or `dropped`), `syncEnabled`, `createdAt`, `updatedAt` |
| Goal | `id`, `year`, `period` (`year`, `quarter` or `month`), `quarter` (1–4) or `month` (1–12) when needed, `title`, `specific`, `achievable`, `wantIds`, `itemIds` (linked tasks and habits), `planNotes` (rich text, like a journal entry), `percentComplete` (0–100), `measure` (`null`, or `start`, `target`, `current`, `unit`), `archived`, `syncEnabled`, `createdAt`, `updatedAt` |

- Relevant is not a field: it is the goal's `wantIds`.
- Time-bound is not a field: it comes from `year`, `period` and `quarter` or `month`.
- Links are stored on the goal only, as ids. Items are not changed, so linking never touches item sync or the item records.
- `planNotes` is stored the same way as a journal entry's `content`, and is encrypted with the goal when it syncs.
- With a `measure`, `percentComplete` is recomputed from it on every save.

## Steps
1. **Docs and approval**: owner approves this plan, in particular the sync and rules changes above.
2. **Types and storage**: add `Want` and `Goal` to `src/data/types.js`; new stores and a version bump in `src/data/db.js`; CRUD in `indexedDbRepository.js`, wrapped with sync side effects in `syncedRepository.js`. Backup export and import (`backup.js`) include both.
3. **Progress and checklist helper**: `src/utils/goals.js` with `measureProgress(measure)`, `periodRange(goal)` (start and end date) and `smartChecklist(goal)`. Tests in `src/utils/__tests__/goals.test.js` for the clamp cases and each period.
4. **Store**: wants and goals in `useEntityStore` (load, create, update, delete, link), with the locked-sync hiding applied.
5. **Sync**: `syncEngine.js` pushes, pulls, reconciles and tombstones wants and goals; the sign-out purge in `useAuthStore.js` covers them. Tests alongside `syncGuards.test.js` and `purgeSyncedOnSignOut.test.js`.
6. **Security rules**: add `wants` and `goals` to `database.rules.json`; deploy them before the app.
7. **Nav and route**: rename the tabs in `BottomNav.jsx` (Schedule, Plan); add `/plan` with Backlog, Wants and Goals sections; `/backlog` redirects to `/plan`. Plan highlights for both routes.
8. **Wants section**: add, edit, drop, list with linked goals, and **Make a goal**.
9. **Goals section and form**: year selector, period groups (Year, then each quarter, then each month), the guided SMART form with the checklist, the progress slider or the measurable fields.
10. **Goal plan**: an item picker (search the backlog, calendar items and habits, many per goal), **Add task** that opens the existing item form and links the result, the linked-items list with title, next date and done state (a missing or hidden item shows as "Not on this device"), and the plan-notes editor reusing the journal's `RichTextEditor` with a debounced save like `JournalPanel.jsx`. Helper `goalItemStatus(item, instances)` in `src/utils/goals.js` with tests.
11. **Check**: run the tests and the build, try it offline and signed in on two devices, then write the handoff and file summaries.

## Files
Expected to touch: `ItemDetailModal.jsx` (so a task made from a goal can be linked), `BottomNav.jsx`, `AppRoutes.jsx`, `BacklogPage.jsx`, `db.js`, `types.js`, `indexedDbRepository.js`, `syncedRepository.js`, `backup.js`, `useEntityStore.js`, `useAuthStore.js`, `syncEngine.js`, `database.rules.json`. New: `src/utils/goals.js`, `src/components/plan/` (page, wants, goals, form) and its styles. New files are added to `docs/files.json` when they exist.
