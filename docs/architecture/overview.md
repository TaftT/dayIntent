---
id: architecture-overview
type: architecture
title: "Architecture overview"
status: draft
files: [src/data/index.js, src/data/syncedRepository.js, src/data/db.js, src/sync/syncEngine.js, src/firebase/crypto.js]
---

# Architecture overview

Draft written from reading the code. Parts I only skimmed are marked.

## The big picture

```mermaid
flowchart LR
  UI[Screens in src/components] --> Stores[Zustand stores in src/store]
  Stores --> Repo[src/data/index.js]
  Repo --> Synced[syncedRepository.js]
  Synced --> Local[(IndexedDB on this device)]
  Synced -. after saving, in the background .-> Sync[syncEngine.js]
  Sync --> Crypto[crypto.js: encrypt on device]
  Crypto --> Cloud[(Firebase Realtime Database)]
```

## Your data stays on the device first

Everything the app shows comes from a database inside your browser (IndexedDB, database name `planner-app`).
Saving never waits for the internet. The screens only talk to `src/data/index.js`, which hands the call to
`syncedRepository.js`. That file saves to the local database first, then starts a background upload and ignores
any upload failure, so a bad connection can never make a local save fail.

## Items and occurrences

An **item** is the reusable definition (a title, length, notes, optional repeat rule). A **scheduled instance**
is one occurrence of it on one date, with its own progress, status and notes, so a daily habit can be tracked
day by day. The record shapes are documented in `src/data/types.js`. Other stored kinds: categories, backlog
groups, journal entries (one per date) and recorded weather days (one per date and place).

## Repeating items

`src/data/recurrence.js` turns a repeat rule (daily, weekly, every N days, monthly, with optional breaks and end
date) into dated occurrences. It only creates them up to 60 days ahead and tops the window up as time passes.
Top-ups use predictable ids so two devices creating the same day produce the same record, and a clean-up step
removes duplicates that still appear.

## End-of-day bookkeeping

`src/data/rollover.js` runs when the app starts and again as the clock moves. Past occurrences are locked in
as completed, worked on, or ghost (no progress). A non-repeating item that ended without being completed goes
back to the backlog. These writes stay on the device and keep their old timestamps so they can never beat a
newer cloud copy in a sync.

## Optional encrypted cloud sync (header comments read; body of the engine skimmed)

- Sync is per item (a switch on the item); categories, groups and journal entries sync whenever you are signed in.
- A key is derived from your password (PBKDF2, 600,000 rounds, per-user salt). Each record gets its own random
  key, which is itself locked with your key. Firebase only receives scrambled data and locked keys. Code:
  `src/firebase/crypto.js`.
- The derived key is kept as a non-extractable key in a second IndexedDB (`dayintent-keys`,
  `src/firebase/keyStore.js`) so a page refresh does not ask for the password again; if it is missing or stale
  the app asks you to unlock.
- Pushes wait until the first reconcile finishes, and every push refuses to replace a cloud record with a newer
  timestamp. Real deletes leave a marker (tombstone) so other devices delete too, while turning sync off for an
  item does not. These rules are described in the header of `src/sync/syncEngine.js`.
- `src/sync/keyRecovery.js` lets a recovery key reopen the data after a forgotten password.

## Screens and state

`src/components/AppRoutes.jsx` defines the pages: Home, Day, Week, Backlog, Journal, Stats, Profile, Privacy,
Terms. Three Zustand stores hold in-memory state: entities (a mirror of IndexedDB), app UI, and auth. The
app shell (`src/components/layout/AppShell.jsx`) loads data on start, runs rollover and top-ups, and shows
the global dialogs. Only the start of that file was read.

## Other pieces

- Weather: `src/weather/` with one provider (US National Weather Service) behind a small registry.
- Optional visitor counting (Cloudflare Web Analytics), only when a build token is set and never when Do Not
  Track is on: `src/utils/analytics.js`.
- Installable and offline-capable through `vite-plugin-pwa` (see `vite.config.js`).
- Tests: Vitest with fake IndexedDB, in `__tests__` folders next to the code.

## Differences between the docs and the code

- The README says the master key is "held only in memory", and CLAUDE.md says it is "never persisted". The
  code does save a non-extractable copy in the browser (`keyStore.js`). The password itself is never stored.
  I did not change README.md or CLAUDE.md; the owner should decide how to word it.

## Not covered in this first pass

- Bodies of `src/sync/syncEngine.js` (893 lines), `src/data/indexedDbRepository.js`,
  `src/store/useEntityStore.js`, `useAuthStore.js`, `useAppStore.js` and `useWeatherStore.js`: I read their
  header comments and function lists, not every line, so they have no file summaries yet.
- All of `src/components/` except `AppRoutes.jsx` and the top of `AppShell.jsx`; `src/hooks/` apart from the two
  undo/redo hooks; `src/utils/` apart from `analytics.js`; `src/weather/` apart from the provider registry;
  `src/styles/`; `admin/`; `public/`; `src/data/devSeed.js` (only its opening).
- Whether the tests pass: I did not run them for this pass.
