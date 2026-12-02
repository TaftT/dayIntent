// Built-in US federal holidays (plus a few widely observed days). Pure date
// math — no network, never stored or synced.

const pad = (n) => String(n).padStart(2, '0')
const ymd = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`

// nth (1-based) given weekday (0=Sun) of a month (1-12).
function nthWeekday(year, month, weekday, n) {
  const first = new Date(year, month - 1, 1).getDay()
  return 1 + ((weekday - first + 7) % 7) + (n - 1) * 7
}

function lastWeekday(year, month, weekday) {
  const last = new Date(year, month, 0)
  return last.getDate() - ((last.getDay() - weekday + 7) % 7)
}

// Easter Sunday (anonymous Gregorian algorithm).
function easter(year) {
  const a = year % 19
  const b = Math.floor(year / 100)
  const c = year % 100
  const d = Math.floor(b / 4)
  const e = b % 4
  const f = Math.floor((b + 8) / 25)
  const g = Math.floor((b - f + 1) / 3)
  const h = (19 * a + b - d - g + 15) % 30
  const i = Math.floor(c / 4)
  const k = c % 4
  const l = (32 + 2 * e + 2 * i - h - k) % 7
  const m = Math.floor((a + 11 * h + 22 * l) / 451)
  const month = Math.floor((h + l - 7 * m + 114) / 31)
  const day = ((h + l - 7 * m + 114) % 31) + 1
  return { month, day }
}

const cache = new Map()

/** @returns {Map<string,string>} 'YYYY-MM-DD' -> holiday name for a year */
export function holidaysForYear(year) {
  if (cache.has(year)) return cache.get(year)
  const map = new Map()
  const add = (m, d, name) => map.set(ymd(year, m, d), name)
  const e = easter(year)

  add(1, 1, "New Year's Day")
  add(1, nthWeekday(year, 1, 1, 3), 'Martin Luther King Jr. Day')
  add(2, 14, "Valentine's Day")
  add(2, nthWeekday(year, 2, 1, 3), "Presidents' Day")
  add(e.month, e.day, 'Easter Sunday')
  add(5, nthWeekday(year, 5, 0, 2), "Mother's Day")
  add(5, lastWeekday(year, 5, 1), 'Memorial Day')
  add(6, nthWeekday(year, 6, 0, 3), "Father's Day")
  if (year >= 2021) add(6, 19, 'Juneteenth')
  add(7, 4, 'Independence Day')
  add(9, nthWeekday(year, 9, 1, 1), 'Labor Day')
  add(10, nthWeekday(year, 10, 1, 2), 'Columbus Day')
  add(10, 31, 'Halloween')
  add(11, 11, 'Veterans Day')
  const thanksgiving = nthWeekday(year, 11, 4, 4)
  add(11, thanksgiving, 'Thanksgiving')
  add(12, 24, 'Christmas Eve')
  add(12, 25, 'Christmas Day')
  add(12, 31, "New Year's Eve")

  cache.set(year, map)
  return map
}

/** @param {string} dateStr 'YYYY-MM-DD' @returns {string|null} holiday name, if any */
export function getHoliday(dateStr) {
  const year = Number(dateStr.slice(0, 4))
  return holidaysForYear(year).get(dateStr) ?? null
}
