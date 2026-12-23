// Shared limits for the AI planner. The server function (functions/src/limits.js)
// enforces the same numbers independently; keep the two in step.
export const MAX_PLAN_TASKS = 40
export const MAX_CLEAN_TASKS = 100
export const MAX_RELATED_TASKS = 30
export const MAX_SUBTASKS = 12
export const MAX_TITLE = 120
export const MAX_REASON = 140
export const MAX_INSTRUCTION = 600
export const MAX_NOTES = 500
export const MAX_ASSIST_TASKS = 60
export const MAX_CREATE = 15
export const MAX_ASSIST_SCHEDULE = 30
export const ASSIST_DAYS = 14
export const MAX_SCHEDULED = 60
export const MAX_PROFILE = 1000
export const MAX_SCHEDULE_CHANGES = 20
export const MAX_SUGGESTIONS = 20
export const MIN_BLOCK_MINUTES = 10
export const MAX_BLOCK_MINUTES = 480
export const DEFAULT_BLOCK_MINUTES = 30
export const DEFAULT_WORK_START = '08:00'
export const DEFAULT_WORK_END = '20:00'
