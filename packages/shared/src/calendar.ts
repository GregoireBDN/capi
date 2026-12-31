/**
 * Calendar months (`YYYY-MM`) and days (`YYYY-MM-DD`) as the app shows them.
 * Dates are calendar values, never instants: they are only turned into a
 * `Date` at UTC midnight for `Intl` formatting, so no time zone can shift them.
 * "Now" is read in the app time zone, Europe/Paris.
 */

export const APP_TIME_ZONE = 'Europe/Paris'

const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/

export function isMonth(value: string): boolean {
  return MONTH_PATTERN.test(value)
}

const parisYearMonth = new Intl.DateTimeFormat('en-CA', {
  timeZone: APP_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
})

/** The current month in Europe/Paris, e.g. `2026-11`. */
export function currentMonth(now: Date = new Date()): string {
  const parts = parisYearMonth.formatToParts(now)
  const year = parts.find((part) => part.type === 'year')!.value
  const month = parts.find((part) => part.type === 'month')!.value
  return `${year}-${month}`
}

const parisDay = new Intl.DateTimeFormat('en-CA', {
  timeZone: APP_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

/** Today in Europe/Paris, e.g. `2026-11-13`. */
export function currentDay(now: Date = new Date()): string {
  const parts = parisDay.formatToParts(now)
  const part = (type: string) => parts.find((p) => p.type === type)!.value
  return `${part('year')}-${part('month')}-${part('day')}`
}

/** `month` moved by `delta` months (`2026-01`, -1 → `2025-12`). */
export function shiftMonth(month: string, delta: number): string {
  const [year, monthNumber] = month.split('-').map(Number)
  const index = year * 12 + (monthNumber - 1) + delta
  const nextYear = Math.floor(index / 12)
  const nextMonth = (index % 12) + 1
  return `${String(nextYear).padStart(4, '0')}-${String(nextMonth).padStart(2, '0')}`
}

const monthLabel = new Intl.DateTimeFormat('fr-FR', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
})

/** `2026-11` → "Novembre 2026". */
export function formatMonth(month: string): string {
  // Not a month: written as it is, never an exception in a page (#1758).
  if (!isMonth(month)) return month
  const [year, monthNumber] = month.split('-').map(Number)
  const text = monthLabel.format(new Date(Date.UTC(year, monthNumber - 1, 1)))
  return text.charAt(0).toUpperCase() + text.slice(1)
}

const shortMonthLabel = new Intl.DateTimeFormat('fr-FR', {
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
})

/** `2026-10` → "oct. 2026" (narrow places: the month navigator under 20rem). */
export function formatShortMonth(month: string): string {
  if (!isMonth(month)) return month
  const [year, monthNumber] = month.split('-').map(Number)
  return shortMonthLabel.format(new Date(Date.UTC(year, monthNumber - 1, 1)))
}

const dayLabel = new Intl.DateTimeFormat('fr-FR', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
})

/** `2026-11-03` → "Mardi 3 novembre 2026". */
export function formatDay(date: string): string {
  const [year, month, day] = date.split('-').map(Number)
  const text = dayLabel.format(new Date(Date.UTC(year, month - 1, day)))
  return text.charAt(0).toUpperCase() + text.slice(1)
}

const weekdayDay = new Intl.DateTimeFormat('fr-FR', {
  weekday: 'long',
  day: 'numeric',
  timeZone: 'UTC',
})
const weekdayDayMonth = new Intl.DateTimeFormat('fr-FR', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  timeZone: 'UTC',
})

/**
 * A day heading of a list (Opérations in E, 2026-12-15): `2026-12-05` →
 * "Samedi 5" inside one month, "Samedi 5 décembre" over several months,
 * with the year only outside the current one.
 */
export function formatListDay(date: string, withMonth: boolean): string {
  const [year, month, day] = date.split('-').map(Number)
  const at = new Date(Date.UTC(year, month - 1, day))
  const text =
    withMonth && String(year) !== currentMonth().slice(0, 4)
      ? dayLabel.format(at)
      : (withMonth ? weekdayDayMonth : weekdayDay).format(at)
  return text.charAt(0).toUpperCase() + text.slice(1)
}

const shortDay = new Intl.DateTimeFormat('fr-FR', {
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
})
const shortDayYear = new Intl.DateTimeFormat('fr-FR', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
})
const weekdayName = new Intl.DateTimeFormat('fr-FR', {
  weekday: 'long',
  timeZone: 'UTC',
})

/**
 * The day being read, in a phone's folded header: `2026-12-28` →
 * "Lundi 28 déc.", and "28 déc. 2025" outside the current year.
 */
export function formatHeadDay(date: string): string {
  const [year, month, day] = date.split('-').map(Number)
  const at = new Date(Date.UTC(year, month - 1, day))
  if (String(year) !== currentMonth().slice(0, 4))
    return shortDayYear.format(at)
  const text = `${weekdayName.format(at)} ${shortDay.format(at)}`
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/** "d’octobre", "de novembre" (lower case, no year). */
export function ofMonth(month: string): string {
  const word = formatMonth(month)
    .toLowerCase()
    .replace(/\s\d{4}$/, '')
  return /^[aeiouy]/.test(word) ? `d’${word}` : `de ${word}`
}

/** Characters of a `YYYY-MM` month at the start of a date. */
const MONTH_LENGTH = 7

/** `2026-03-02` → `2026-03`, the month of a calendar date. */
export function monthOf(date: string): string {
  return date.slice(0, MONTH_LENGTH)
}

const WEEK = 7

/**
 * A month as its calendar draws it, weeks from Monday: `null` for each
 * weekday before the 1st, then its days (`2026-12` opens on a Tuesday).
 */
export function monthCells(month: string): (string | null)[] {
  const [year, monthNumber] = month.split('-').map(Number)
  const blanks =
    (new Date(Date.UTC(year, monthNumber - 1, 1)).getUTCDay() + WEEK - 1) % WEEK
  const days = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate()
  return [
    ...Array.from({ length: blanks }, () => null),
    ...Array.from(
      { length: days },
      (_, index) => `${month}-${String(index + 1).padStart(2, '0')}`,
    ),
  ]
}

const shortDayLabel = new Intl.DateTimeFormat('fr-FR', {
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
})

/** « décembre » for `2026-12`. */
export function monthWord(month: string): string {
  return formatMonth(month)
    .toLowerCase()
    .replace(/\s\d{4}$/, '')
}

/** « Avant décembre » for a month's first day, else « Avant le 8 déc. ». */
export function beforeTitle(from: string): string {
  if (from.endsWith('-01')) return `Avant ${monthWord(monthOf(from))}`
  const [year, month, day] = from.split('-').map(Number)
  return `Avant le ${shortDayLabel.format(new Date(Date.UTC(year, month - 1, day)))}`
}
