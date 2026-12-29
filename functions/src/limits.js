// Server-side limits. The app (src/ai/limits.js) applies the same numbers on the
// device; the server enforces them independently so a modified client cannot
// send more than this.
export const MAX_PLAN_TASKS = 40
export const MAX_CLEAN_TASKS = 100
export const MAX_RELATED = 30
export const MAX_GROUPS = 50
export const MAX_BUSY = 60
export const MAX_TITLE = 120
export const MAX_NAME = 60
export const MAX_INSTRUCTION = 600
export const MAX_NOTES = 500
export const MAX_ASSIST_TASKS = 60
export const MAX_CREATE = 15
export const MAX_ASSIST_SCHEDULE = 30
export const ASSIST_DAYS = 14
export const MAX_SCHEDULED = 60
export const MAX_PROFILE = 1000
export const MAX_CATEGORIES = 40
export const MAX_REASON = 140
export const DEFAULT_DAILY_LIMIT = 20
export const REQUEST_TYPES = ['plan_day', 'clean_backlog', 'breakdown', 'assist', 'day_summary']
export const MAX_SUMMARY = 1500
