---
id: recurring-items
type: feature
title: "Repeating items and habits"
status: done
depends_on: []
files: [src/data/recurrence.js, src/data/types.js]
---

# Repeating items and habits

## Why
Routines need every day's occurrence tracked on its own.

## What it does
- Repeat rules: daily, weekly (chosen weekdays), every N days, monthly; with start and end date and skipped stretches (breaks).
- Occurrences are created up to 60 days ahead and topped up as days pass.
- Each occurrence has its own progress and notes, seeded from the item.
- Editing a series regenerates future occurrences and keeps their lock and move history.

## Rules it must keep
- Top-up never brings back an occurrence you deleted or moved earlier in the window.
- Finalized (past) occurrences are never regenerated.

## Out of scope for now
Unknown.
