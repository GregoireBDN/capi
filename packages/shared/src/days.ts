import { DAY_MS } from './durations'

/**
 * Calendar days (`YYYY-MM-DD`): moving and counting them, always in UTC so no
 * time zone or clock change can shift one. Today is `currentDay()` and the
 * names shown are in `calendar.ts`.
 */

/** `YYYY-MM-DD` naming a day that exists, or null. */
function calendarDate(year: number, month: number, day: number): string | null {
  const utc = new Date(Date.UTC(year, month - 1, day))
  if (
    year < 1000 ||
    utc.getUTCFullYear() !== year ||
    utc.getUTCMonth() !== month - 1 ||
    utc.getUTCDate() !== day
  ) {
    return null
  }
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${year}-${pad(month)}-${pad(day)}`
}

/** `jj/mm/aaaa` (or `j/m/aaaa`) → `YYYY-MM-DD`, or null. */
export function parseFrenchDate(text: string): string | null {
  const match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text.trim())
  if (!match) return null
  return calendarDate(Number(match[3]), Number(match[2]), Number(match[1]))
}

/** The instant a calendar day is formatted at (`timeZone: 'UTC'`). */
export function utcMidnight(date: string): number {
  const [year, month, day] = date.split('-').map(Number)
  return Date.UTC(year, month - 1, day)
}

/** `date` moved by `days` calendar days. */
export function addDays(date: string, days: number): string {
  return new Date(utcMidnight(date) + days * DAY_MS).toISOString().slice(0, 10)
}

/** `date` + `months`, the day clamped to the month length (Jan 31 → Feb 28). */
export function addMonths(date: string, months: number): string {
  const [year, month, day] = date.split('-').map(Number)
  const index = year * 12 + (month - 1) + months
  const nextYear = Math.floor(index / 12)
  const nextMonth = index % 12
  const length = new Date(Date.UTC(nextYear, nextMonth + 1, 0)).getUTCDate()
  return new Date(Date.UTC(nextYear, nextMonth, Math.min(day, length)))
    .toISOString()
    .slice(0, 10)
}

/** Whole days from `from` to `to`. */
export function daysBetween(from: string, to: string): number {
  return Math.round((utcMidnight(to) - utcMidnight(from)) / DAY_MS)
}

/** Last day of the month before `today`'s (`2026-11-19` → `2026-10-31`). */
function previousMonthEnd(today: string): string {
  const [year, month] = today.split('-').map(Number)
  return new Date(Date.UTC(year, month - 1, 0)).toISOString().slice(0, 10)
}

/**
 * Whether the bank data stops before the end of the previous month, as the
 * dashboard review flags an account to update (#262).
 */
export function isOutOfDate(dataUntil: string | null, today: string): boolean {
  return dataUntil === null || dataUntil < previousMonthEnd(today)
}

/** The calendar day before `day`. */
export function previousDay(day: string): string {
  return addDays(day, -1)
}
