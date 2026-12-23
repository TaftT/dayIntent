# Progress log

- 2026-12-14: First onboarding pass. Wrote project.md, architecture/overview.md, 6 feature requirement docs and the first file summaries. Not covered: see the end of architecture/overview.md.
- 2026-12-14: Added the year view (holidays and all-day items only). See docs/features/year-view/handoff.md.
- 2026-12-21: Built the AI planner (Gemini via a signed-in-only Cloud Function): plan a day, clean the backlog, break a task down, per-task privacy. Not deployed yet. See docs/features/ai-planner/handoff.md and docs/decisions/ADR-001-ai-through-server-function.md.
- 2026-12-24: AI planner revision 2: notes are sent unless a task is private, one prompt box with prefill buttons, and the AI can create, order and schedule tasks. See docs/features/ai-planner/handoff.md.
- 2026-12-25: AI planner revision 3: date-time window, optimize/move calendar items, priority judgment from due date, notes and category, synced "what the AI should know" memory, optional task due date. See docs/features/ai-planner/handoff.md.
