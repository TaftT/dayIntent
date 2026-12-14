---
id: daily-rollover
type: feature
title: "End-of-day rollover"
status: done
depends_on: [recurring-items]
files: [src/data/rollover.js]
---

# End-of-day rollover

## Why
Past days need a settled result, and unfinished work should not vanish from view.

## What it does
- Past occurrences become completed (100%), worked on (progress since the day began) or ghost (none).
- A non-repeating item that is not completed returns to the top of the backlog, at midnight rollover or as soon as today's occurrence ends with no progress.
- A live status shows a ghost the moment an occurrence's end time passes.

## Rules it must keep
- Safe to run repeatedly; only moves forward.
- Writes stay local and keep their timestamps so rollover never wins a sync.

## Out of scope for now
Unknown.
