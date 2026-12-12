import { APP_TIME_ZONE } from '#/lib/calendar'

const parisDay = new Intl.DateTimeFormat('en-CA', {
  timeZone: APP_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

/** Today's calendar day in Europe/Paris (`YYYY-MM-DD`). */
export function todayInParis(now: Date = new Date()): string {
  const parts = parisDay.formatToParts(now)
  const part = (type: string) => parts.find((p) => p.type === type)!.value
  return `${part('year')}-${part('month')}-${part('day')}`
}

/** `YYYY-MM-DD` naming a day that exists, or null. */
export function calendarDate(
  year: number,
  month: number,
  day: number,
): string | null {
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

/** `YYYY-MM-DD` → `jj/mm/aaaa`. */
export function toFrenchDate(date: string): string {
  const [year, month, day] = date.split('-')
  return `${day}/${month}/${year}`
}

const DAY_MS = 86_400_000
const utcMidnight = (date: string) => {
  const [year, month, day] = date.split('-').map(Number)
  return Date.UTC(year, month - 1, day)
}

/** Whole days from `from` to `to`. */
export function daysBetween(from: string, to: string): number {
  return Math.round((utcMidnight(to) - utcMidnight(from)) / DAY_MS)
}

/** Last day of the month before `today`'s (`2026-11-19` → `2026-10-31`). */
export function previousMonthEnd(today: string): string {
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

/** `YYYY-MM-DD` one calendar day before `day`, without time zones. */
export function previousDay(day: string): string {
  const [year, month, date] = day.split('-').map(Number)
  return new Date(Date.UTC(year, month - 1, date - 1))
    .toISOString()
    .slice(0, 10)
}
