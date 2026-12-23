/**
 * @typedef {Object} RecurrenceRule
 * @property {'daily'|'weekly'|'everyN'|'monthly'} freq
 * @property {number} interval - every N days/weeks/months (default 1)
 * @property {number[]|null} byWeekday - 0=Sun..6=Sat, used when freq='weekly'
 * @property {string} startDate - 'YYYY-MM-DD'
 * @property {string|null} endDate - 'YYYY-MM-DD' or null for no end
 * @property {string|null} time - 'HH:mm' or null for all-day occurrences
 * @property {{from: string, resumeOn: string}[]} [breaks] - stretches to skip: occurrences from `from` up to
 *   (not including) `resumeOn` are dropped. Ended breaks are pruned on save. (Older rules may carry a single
 *   skipFrom/resumeOn pair instead; getBreaks reads both.)
 */

/**
 * @typedef {Object} Item
 * @property {string} id
 * @property {string} title
 * @property {number|null} durationMinutes - multiple of 10, or null = reminder
 * @property {string} notes
 * @property {string|null} categoryId
 * @property {number} percentComplete - 0-100
 * @property {string|null} groupId - id of the backlog Group this item belongs to (one group per item)
 * @property {string|null} googleSharedAt - ISO time it was last sent to Google Calendar via the add-event link, or null
 * @property {string[]} parentIds
 * @property {string[]} childIds
 * @property {RecurrenceRule|null} recurrence
 * @property {boolean} isUnscheduled
 * @property {boolean} isAllDay
 * @property {boolean} isHabit - recurring items only; tracked on the Stats page
 * @property {boolean} archived
 * @property {number} order - manual backlog sort position, lower sorts first
 * @property {boolean} syncEnabled - whether this item (and its instances) sync to the encrypted cloud store
 * @property {string|null} [dueDate] - optional deadline, 'YYYY-MM-DD'; shown to the AI planner so it can judge priority
 * @property {boolean} [aiExcluded] - true = private from the AI planner: never sent to the AI (a scheduled one still counts as busy time, by times only)
 * @property {string} createdAt
 * @property {string} updatedAt
 */

/**
 * @typedef {Object} ScheduledInstance
 * @property {string} id
 * @property {string} itemId
 * @property {string} date - 'YYYY-MM-DD'
 * @property {string|null} time - 'HH:mm' or null for all-day
 * @property {number|null} durationMinutes
 * @property {boolean} isAllDay
 * @property {string} notes - independent per occurrence, seeded from the item's notes when created
 * @property {boolean} [locked] - pinned: no dragging; changing/deleting needs confirmation and moves cost more
 * @property {{at: string, minutes: number, locked: boolean}[]} [moves] - every move, for the planner score
 * @property {boolean} [journalExcluded] - true to leave this occurrence's notes out of the journal
 * @property {number} percentComplete - 0-100, independent per occurrence
 * @property {number|null} startPercent
 * @property {'pending'|'completed'|'worked_on'|'ghost'} status
 * @property {boolean} finalized
 * @property {number|null} finalPercent
 * @property {string} createdAt
 * @property {string} updatedAt
 */

/**
 * @typedef {Object} Category
 * @property {string} id
 * @property {string} name
 * @property {string} color
 * @property {string} createdAt
 * @property {string} updatedAt
 */

/**
 * @typedef {Object} Group
 * @property {string} id
 * @property {string} name
 * @property {string} color
 * @property {number} order - user-chosen position among groups, lower first
 * @property {string} createdAt
 * @property {string} updatedAt
 */

/**
 * @typedef {Object} DayJournal
 * @property {string} date - primary key, 'YYYY-MM-DD'
 * @property {string} content - HTML string
 * @property {string|null} mood - legacy: an emoji (no longer set; still shown if present)
 * @property {string|null} spouseMood - legacy: spouse's mood emoji (no longer set; still shown if present)
 * @property {{me: {pos: number, neg: number}, others: {pos: number, neg: number}}} [moodTally] - +1/-1 taps through the day; score = pos - neg
 * @property {number|null} screenTimeMinutes - total screen time for the day in minutes, or null if not logged
 * @property {boolean} [hiddenFromView] - true to leave the day out of the Journal page (unless 'Show hidden' is on)
 * @property {string} updatedAt
 */

export {}

/**
 * What the weather actually was at one place on one day. One record per
 * (day, place) so it syncs like a journal entry; hours from different devices
 * are merged as a union.
 * @typedef {Object} WeatherDay
 * @property {string} id - see dayId() in weather/historyDays.js
 * @property {string} date - 'YYYY-MM-DD'
 * @property {number} lat
 * @property {number} lon
 * @property {string} label
 * @property {Object<string, [string, number, number|null]>} hours - 'HH' -> [condition, isDaytime 1/0, tempF]
 * @property {string} updatedAt
 */
