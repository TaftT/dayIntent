---
id: year-view-handoff
type: handoff
title: "Year view handoff"
status: draft
feature: year-view
date: 2026-12-14
files: [src/utils/yearView.js, src/components/yearview/YearView.jsx, src/styles/year.css, src/components/dayview/DayNavControls.jsx, src/utils/__tests__/yearView.test.js]
---

# Year view handoff

## What changed
There is now a Year view at `/year/<year>`, reached from a Year button next to Day and Week. It lays the year out as a planner (a column per month, a row per day) and shows only holidays and all-day items. Nothing about stored data, sync or security changed.

## What you should understand
- [ ] The year view only reads. It builds its picture from data already in memory, so it cannot change or lose anything.
- [ ] The app only creates repeat occurrences about 60 days ahead. Beyond that the year view works the dates out from the repeat rule (dashed, italic) so a yearly-style all-day series is not missing later in the year. Clicking one opens that day, not the item, because there is no saved occurrence to edit yet.
- [ ] Only repeat rules with no time of day count as all-day. A timed repeating item never appears, by design.
- [ ] While cloud sync is locked, synced items are hidden here exactly as in the other views.
- [ ] Rows line up by day of the month, so a row grows when any month has several items that day.

## Risks
- Verified in a real browser on a 1500 px wide window in dark mode (grid, today scroll, opening an item, stepping a year). Not checked on a phone, in light mode, or in the split view.
- On a phone the Day/Year toggle now appears (Week stays hidden there), which takes a little room in the top bar.

## Files
- `src/utils/yearView.js`: builds the per-day entries (holidays, all-day items, projected series).
- `src/components/yearview/YearView.jsx`: the grid screen.
- `src/styles/year.css`: its layout and look.
- `src/components/dayview/DayNavControls.jsx`: year mode and the Year button.
- `src/utils/__tests__/yearView.test.js`: tests for the entry builder.

## How to check
1. Run `npm run dev`, open the app and press Year next to Day and Week.
2. You should see 12 month columns with holidays in amber and a birthday-style all-day item in its category colour.
3. Press ‹ and › to change year, Today to come back, and click a day to open it.
4. Run `npm test` for the new `[year-view]` tests.
