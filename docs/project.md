---
id: project
type: project
title: "DayIntent"
status: active
---

# DayIntent

## What it is

DayIntent is a day planner that runs in the browser and keeps your data on your own device first. You lay out a
day on an hour-by-hour grid, park unscheduled tasks in a backlog, set up repeating items and habits, write a
daily journal, and look at stats. It works fully offline and can be installed as an app (PWA). Source: the
README and `package.json`.

## Who it is for

Individual people planning their own days. The code has no team or sharing features: every record belongs to
one person (or one signed-in account). Who the target users are beyond that is unknown; the README does not say.

## Optional cloud sync

Signing in is optional. When it is on, items you mark for sync, plus categories, groups, journal entries and
(if switched on) recorded weather, are copied to Firebase **encrypted on your device first**, so the cloud
only holds scrambled data. With no Firebase settings configured, no sign-in or sync screens appear at all.
See `docs/architecture/overview.md` and the `encrypted-sync` feature.

## Where things live

- `src/components/` — the screens, grouped by area (day view, week view, backlog, journal, stats,
  categories, auth, search, notifications, weather, backup, legal, profile, layout, shared).
- `src/data/` — local storage (IndexedDB), the repeating-item and end-of-day logic, backups.
- `src/store/` — the app's in-memory state (Zustand).
- `src/sync/` and `src/firebase/` — cloud sync, sign-in and the encryption code.
- `src/weather/` — weather forecast and history (one provider, the US National Weather Service).
- `admin/` — a separate local admin dashboard (`npm run admin`); it is not part of the deployed app.
- Hosting: Firebase Hosting (`firebase.json`); `npm run deploy` builds and deploys.

## Current focus

Unknown. Nothing in the repo records current priorities; the latest work visible in git history is around
ghost items returning to the backlog and undo/redo for day-view moves.

## What this onboarding pass did not cover

See the end of `docs/architecture/overview.md`.
