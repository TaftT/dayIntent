---
id: year-view
type: feature
title: "Year view"
status: done
depends_on: [recurring-items]
files: [src/utils/yearView.js, src/components/yearview/YearView.jsx, src/styles/year.css, src/components/dayview/DayNavControls.jsx]
---

# Year view

## Why
See holidays and all-day items (birthdays, trips, days off) for the whole year at a glance, without the hour-by-hour detail of the day and week views.

## What it does
- A **Year** button beside Day and Week opens the year; `‹ 2026 ›` steps a year at a time and Today returns to this year.
- The year is a planner grid: a column per month, a row per day of the month, so 12 columns by up to 31 rows. On a desktop most of it fits on screen and the rest scrolls; on a narrow screen it scrolls sideways too.
- Only holidays (amber) and all-day items (in their category colour) appear. Timed items never do.
- A multi-day all-day item shows on every day it covers, labelled "day 2/4" and so on.
- Repeating all-day series keep appearing past the 60-day window the app has generated, drawn with a dashed edge and italic text to show they come from the repeat rule.
- The current year opens scrolled to today, with today outlined and weekends shaded.
- Clicking a day opens that day; clicking an item opens it for editing (a repeat-rule item with no saved occurrence yet opens the day instead).

## Rules it must keep
- Items marked for sync stay hidden while cloud sync is locked, the same as in the day view.
- Completed all-day items are struck through.
- Viewing the year never writes anything.

## Out of scope for now
Dragging items between days, adding items from the year view, and showing timed items.
