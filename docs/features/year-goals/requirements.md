---
id: year-goals
type: feature
title: "Year goals"
status: planned
depends_on: [encrypted-sync, recurring-items]
files: [src/components/itemdetail/ItemDetailModal.jsx, src/components/journal/JournalPanel.jsx, src/components/layout/BottomNav.jsx, src/components/AppRoutes.jsx, src/components/backlog/BacklogPage.jsx, src/data/db.js, src/data/types.js, src/sync/syncEngine.js, database.rules.json]
---

# Year goals

## Why
Plan the year, its quarters and its months in one place. Today the app plans days and tasks, but nothing sits above them: there is no place to say what you want from the year, turn that into goals you can actually measure, and see how far along they are.

The idea file (`idea.md`) held only the title when this was written; everything below comes from the owner's answers in conversation.

## What it does
- The bottom tabs stay at four but are renamed: **Schedule** (was Day), **Plan** (was Backlog), **Journal**, **Stats**.
- **Plan** holds three sections side by side: **Backlog** (everything the old Backlog tab did, unchanged), **Wants** and **Goals**.
- **Wants** is a brainstorm list. Add a want in one line ("Be healthier", "Learn piano"), optionally with a note. A want can be marked dropped. It shows which goals it has led to, and none yet if it has not led to any.
- **Goals** belong to one calendar year. A goal covers the year, one quarter (Jan–Mar, Apr–Jun, Jul–Sep, Oct–Dec) or one month. Goals at any level stand alone; there is no parent/child nesting.
- A year selector shows one list per calendar year. Earlier years stay readable as history.
- A goal links to one or more wants ("this goal helps me get that"). From a want, **Make a goal** starts a new goal already linked to it.
- Writing a goal is guided, with no AI and no network. The form asks one prompt per SMART letter:
  - **Specific**: what exactly will be different?
  - **Measurable**: how will you know? (an optional number target, see below)
  - **Achievable**: why is this realistic for you?
  - **Relevant**: which want does it serve? (the linked wants)
  - **Time-bound**: filled in from the period you pick (year, quarter or month), shown as its end date.
- A checklist beside the form ticks each letter as it is filled in and says what is still missing. It never blocks saving.
- Each goal has a **Plan** part, so the goal becomes something you can act on:
  - **Tasks and habits**: add existing items from the Backlog or the calendar, repeating habits included, to the goal. **Add task** creates a new item in the usual item form and links it. Each linked item shows its title, its next date (or "In the backlog"), whether it is done, and opens the usual item form when tapped. Removing a link never deletes the item.
  - **Plan notes**: a free-form write-up in the same editor the journal uses, for the plan in your own words (steps, reasons, a timeline).
- **Progress** is a percentage from 0 to 100. By default you set it yourself with a slider. If the goal has a measurable target (a start number, a target number and a unit, such as 0 → 24 books), you update the current number and the percentage is worked out from it and cannot be typed over.
- Each goal has a **Sync to cloud** switch, like items. Wants have the same switch.

## Rules it must keep
- Works fully offline with no Firebase configured, and shows no cloud controls then.
- Goals and wants marked for sync stay hidden while cloud sync is locked, the same as items and the backlog.
- A goal with a measurable target always shows a percentage between 0 and 100, even if the current number is past the target or the target equals the start.
- Deleting a want does not delete the goals linked to it, and deleting a goal does not delete its wants or its linked items.
- An item can belong to more than one goal, and a goal can link items of any kind (one-off tasks, repeating items, habits).
- A goal that syncs may link an item that does not. On another device that item is not there, so the link shows as "Not on this device" instead of vanishing, and is kept.
- Linked items are hidden while cloud sync is locked if they are synced, like everywhere else.
- Sign-out removes synced goals and wants from the device and keeps local-only ones, like items.
- Renaming the tabs must not break existing bookmarks or the installed app: `/backlog` keeps working.

## Out of scope for now
- AI help writing goals.
- Parent and child goals, and rolling monthly goals up into quarterly and yearly percentages.
- Working out a goal's percentage from its linked items (progress stays a slider or the measurable numbers).
- Linking goals to backlog groups, and showing a goal's name on an item in the Schedule.
- Showing goals on the Schedule view, the year view, Stats or reminders.
- Goal tabs for custom periods, and fiscal years.

## Open
- Wants get the same Sync switch as goals. The owner only said "per goal", so confirm this.
- Whether editing a goal in a past year should be allowed (the plan allows it).
- Plan notes use the journal's rich-text editor, which stores formatted text, not raw Markdown. If you want to type real Markdown, say so; it would need a different editor.
