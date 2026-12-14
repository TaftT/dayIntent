---
id: year-view-plan
type: plan
title: "Year view plan"
status: done
feature: year-view
---

# Year view plan

## Approach
One pure function builds a date-to-entries map; one component draws it. Navigation reuses the existing day and week controls.

## Steps
1. `src/utils/yearView.js`: `buildYearEntries` combines holidays, all-day occurrences (spread over their days) and projected occurrences of all-day repeat series beyond the generated window.
2. `src/components/yearview/YearView.jsx` and `src/styles/year.css`: a 12-column by 31-row CSS grid with a sticky month header, opening on today.
3. Route `/year/:year` in `AppRoutes.jsx`; the Day tab in `BottomNav.jsx` stays highlighted on it.
4. `DayNavControls.jsx` gets a `year` mode (previous and next year, Today) and a Year button in the Day/Week toggle. The Weather menu entry is hidden in year mode (`TopBar.jsx`).
5. Tests in `src/utils/__tests__/yearView.test.js`.

## Data
No new stored data and no change to sync, security rules or permissions.
