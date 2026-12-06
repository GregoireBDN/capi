/**
 * The API's one calendar (#813): "today" and "this month" in the app time
 * zone, and arithmetic on calendar days (`YYYY-MM-DD`) and months
 * (`YYYY-MM`).
 *
 * Dates are calendar values, never instants (CLAUDE.md › Money and dates).
 * Day arithmetic goes through day numbers at UTC midnight, which have no
 * daylight saving shift, so no time zone can move a date; month arithmetic is
 * plain string and integer work. Only "now" is an instant, read in
 * Europe/Paris.
 */

export const APP_TIME_ZONE = 'Europe/Paris'

/**
 * The years a date or a month sent to the API may name (#861), one rule for
 * every route: Postgres has no year 0 (a 500 before), and nothing Capi
 * follows predates 1900 or outlives 2100.
 */
export const FIRST_YEAR = 1900
export const LAST_YEAR = 2100
const YEAR = '(?:19\\d{2}|20\\d{2}|2100)'

/** `YYYY-MM` with a real month, in FIRST_YEAR–LAST_YEAR. */
export const MONTH_PATTERN = new RegExp(`^${YEAR}-(0[1-9]|1[0-2])$`)

/**
 * `YYYY-MM-DD` in FIRST_YEAR–LAST_YEAR with a month 01–12 and a day 01–31;
 * {@link isCalendarDate} also checks that the day exists.
 */
export const DAY_PATTERN = new RegExp(
  `^${YEAR}-(0[1-9]|1[0-2])-(0[1-9]|[12]\\d|3[01])$`,
)

const CALENDAR_DATE = /^(\d{4})-(\d{2})-(\d{2})$/
const DAY_MS = 86_400_000

const parisDate = new Intl.DateTimeFormat('en-CA', {
  timeZone: APP_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

const pad = (value: number, length: number) =>
  String(value).padStart(length, '0')

function parisParts(now: Date): { year: string; month: string; day: string } {
  const parts = parisDate.formatToParts(now)
  const get = (type: string) => parts.find((part) => part.type === type)!.value
  return { year: get('year'), month: get('month'), day: get('day') }
}

// ---------------------------------------------------------------- now

/** The calendar day `now` falls on in Europe/Paris, e.g. `2026-11-06`. */
export function parisToday(now: Date = new Date()): string {
  const { year, month, day } = parisParts(now)
  return `${year}-${month}-${day}`
}

/** The month `now` falls in, in Europe/Paris, e.g. `2026-11`. */
export function parisMonth(now: Date = new Date()): string {
  const { year, month } = parisParts(now)
  return `${year}-${month}`
}

// ---------------------------------------------------------------- days

/**
 * Days since 1970-01-01 (calendar arithmetic only). Throws a `RangeError` on
 * anything but a valid `YYYY-MM-DD` date.
 */
export function toEpochDay(date: string): number {
  const match = CALENDAR_DATE.exec(date)
  if (!match) throw new RangeError('Expected a YYYY-MM-DD calendar date')
  const [year, month, day] = [
    Number(match[1]),
    Number(match[2]),
    Number(match[3]),
  ]
  if (month < 1 || month > 12 || day < 1 || day > daysInMonth(year, month)) {
    throw new RangeError('Expected a YYYY-MM-DD calendar date')
  }
  return Date.UTC(year, month - 1, day) / DAY_MS
}

/** The calendar date of a day number (inverse of `toEpochDay`). */
export function fromEpochDay(epochDay: number): string {
  const date = new Date(epochDay * DAY_MS)
  return `${pad(date.getUTCFullYear(), 4)}-${pad(date.getUTCMonth() + 1, 2)}-${pad(date.getUTCDate(), 2)}`
}

export function addDays(date: string, days: number): string {
  return fromEpochDay(toEpochDay(date) + days)
}

/** Signed number of days from `from` to `to` (negative when `to` is earlier). */
export function daysBetween(from: string, to: string): number {
  return toEpochDay(to) - toEpochDay(from)
}

/** Number of days between two dates, whichever comes first. */
export function absoluteDaysBetween(a: string, b: string): number {
  return Math.abs(daysBetween(a, b))
}

/**
 * A `YYYY-MM-DD` string naming a day that exists (no `2026-02-30`), in
 * FIRST_YEAR–LAST_YEAR: what every date the API takes in must be (#861).
 */
export function isCalendarDate(value: string): boolean {
  if (!DAY_PATTERN.test(value)) return false
  const [year, month, day] = value.split('-').map(Number)
  return day <= daysInMonth(year, month)
}

/** Days in a month (`month` 1–12): 29 in a leap February. */
export function daysInMonth(year: number, month: number): number {
  if (month === 2) {
    const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0
    return leap ? 29 : 28
  }
  return [4, 6, 9, 11].includes(month) ? 30 : 31
}

export function dayOfMonth(date: string): number {
  return Number(date.slice(8, 10))
}

export function isLastDayOfMonth(date: string): boolean {
  const [year, month, day] = date.split('-').map(Number)
  return day === daysInMonth(year, month)
}

/**
 * The date `months` months after `date`, on `day` (default: the day of
 * `date`) clamped to the length of the target month: Jan 31 + 1 → Feb 28
 * (29 in leap years).
 */
export function addMonths(date: string, months: number, day?: number): string {
  const [year, month, startDay] = date.split('-').map(Number)
  const index = year * 12 + (month - 1) + months
  const nextYear = Math.floor(index / 12)
  const nextMonth = (index % 12) + 1
  const nextDay = Math.min(day ?? startDay, daysInMonth(nextYear, nextMonth))
  return `${pad(nextYear, 4)}-${pad(nextMonth, 2)}-${pad(nextDay, 2)}`
}

/** The same day one year earlier; 29 February becomes 28 February. */
export function oneYearBefore(date: string): string {
  const [year, month, day] = date.split('-')
  const previous = pad(Number(year) - 1, 4)
  if (month === '02' && day === '29') return `${previous}-02-28`
  return `${previous}-${month}-${day}`
}

/** The later of two `YYYY-MM-DD` dates. */
export function maxDate(a: string, b: string): string {
  return a >= b ? a : b
}

/** The earlier of two `YYYY-MM-DD` dates. */
export function minDate(a: string, b: string): string {
  return a <= b ? a : b
}

// ---------------------------------------------------------------- months

/** `month` moved by `delta` months (`2026-01`, -1 → `2025-12`). */
export function shiftMonth(month: string, delta: number): string {
  const [year, monthNumber] = month.split('-').map(Number)
  const index = year * 12 + (monthNumber - 1) + delta
  return `${pad(Math.floor(index / 12), 4)}-${pad((index % 12) + 1, 2)}`
}

/** First calendar day of `month` (`2026-11` → `2026-11-01`). */
export function monthStart(month: string): string {
  return `${month}-01`
}

/** Last calendar day of `month` (`2024-02` → `2024-02-29`). */
export function monthEnd(month: string): string {
  const [year, monthNumber] = month.split('-').map(Number)
  return `${month}-${pad(daysInMonth(year, monthNumber), 2)}`
}

/** Every month from `from` to `to`, both included, oldest first. */
export function monthsBetween(from: string, to: string): string[] {
  const months: string[] = []
  for (let month = from; month <= to; month = shiftMonth(month, 1)) {
    months.push(month)
  }
  return months
}

/** The `count` months ending with `last`, oldest first. */
export function monthsUntil(last: string, count: number): string[] {
  return Array.from({ length: count }, (_, i) =>
    shiftMonth(last, i - count + 1),
  )
}
