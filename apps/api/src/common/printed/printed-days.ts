import { addDays, isCalendarDate, toEpochDay } from '#/common/calendar'

/**
 * Days as a bank app or a receipt writes them (#1020), read against today
 * (Europe/Paris, `YYYY-MM-DD`): « Aujourd'hui », « Hier », « Mardi », « Mardi
 * 15 décembre », « 15 déc. 2026 », `15/12`, `15/12/26`, `15.12.2026`. A day
 * without its year is the latest one not after today; a day after today is
 * not a day of a payment (null).
 */

const WEEKDAYS = [
  'lundi',
  'mardi',
  'mercredi',
  'jeudi',
  'vendredi',
  'samedi',
  'dimanche',
]

/** Month names and the short forms apps print, by month number. */
const MONTHS: [RegExp, number][] = [
  [/^janv?(?:ier)?$/, 1],
  [/^f[ée]vr?(?:ier)?$/, 2],
  [/^mars$/, 3],
  [/^avr(?:il)?$/, 4],
  [/^mai$/, 5],
  [/^juin$/, 6],
  [/^juil(?:let)?$/, 7],
  [/^ao[uû]t?$/, 8],
  [/^sept?(?:embre)?$/, 9],
  [/^oct(?:obre)?$/, 10],
  [/^nov(?:embre)?$/, 11],
  [/^d[ée]c(?:embre)?$/, 12],
]

const WEEKDAY = String.raw`(?:lun|mar|mer|jeu|ven|sam|dim)[a-z]*\.?`
const MONTH_WORD = String.raw`[a-zéû]{3,9}\.?`

/** A whole line naming a day: the section header of a bank app. */
const NAMED_DAY = new RegExp(
  String.raw`^(?:${WEEKDAY}\s+)?(?<day>\d{1,2})(?:er)?\s+(?<month>${MONTH_WORD})(?:\s+(?<year>\d{4}))?$`,
  'iu',
)
const NUMERIC_DAY = String.raw`(?<day>\d{1,2})[/.-](?<month>\d{1,2})(?:[/.-](?<year>\d{4}|\d{2}))?`
const NUMERIC_LINE = new RegExp(String.raw`^${NUMERIC_DAY}$`, 'u')
/** A day at the start of a line, before its label (`15/12 CARREFOUR`). */
export const LEADING_DAY = new RegExp(
  String.raw`^(?<date>\d{1,2}[/.]\d{1,2}(?:[/.](?:\d{4}|\d{2}))?)\s+(?<rest>.+)$`,
  'u',
)
/** A full day anywhere on a receipt (`le 15/12/2026 à 12:04`). */
const FULL_DAY =
  /(?<![\d/.-])(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})(?![\d/.-])/u

/** The same with its month in letters (`14 octobre 2026`), on an invoice. */
const FULL_NAMED_DAY = new RegExp(
  String.raw`(?<![\d/.-])(\d{1,2})(?:er)?\s+(${MONTH_WORD})\s+(\d{4})(?!\d)`,
  'giu',
)

const pad = (n: number) => String(n).padStart(2, '0')

/** The day from its parts, its year guessed when missing; null if invalid. */
interface DayParts {
  day: number
  month: number
  year: number | null
}

function dayOf({ day, month, year }: DayParts, today: string): string | null {
  const thisYear = Number(today.slice(0, 4))
  const full = year === null ? null : year < 100 ? 2000 + year : year
  const candidates = full === null ? [thisYear, thisYear - 1] : [full]
  for (const y of candidates) {
    const date = `${y}-${pad(month)}-${pad(day)}`
    if (!isCalendarDate(date)) continue
    if (date <= today) return date
  }
  return null
}

const monthNumber = (word: string): number | null => {
  const key = word.toLowerCase().replace(/\.$/, '')
  return MONTHS.find(([pattern]) => pattern.test(key))?.[1] ?? null
}

/** The latest such weekday, today included. */
function lastWeekday(index: number, today: string): string {
  // 1970-01-01 was a Thursday (index 3, Monday first).
  const todayIndex = (((toEpochDay(today) + 3) % 7) + 7) % 7
  return addDays(today, -((todayIndex - index + 7) % 7))
}

const yearOf = (text: string | undefined): number | null =>
  text ? Number(text) : null

/** A numeric day (`15/12`, `15/12/26`), or null. */
export function readNumericDay(text: string, today: string): string | null {
  const match = NUMERIC_LINE.exec(text.trim())
  if (!match?.groups) return null
  const { day, month, year } = match.groups
  return dayOf(
    { day: Number(day), month: Number(month), year: yearOf(year) },
    today,
  )
}

/**
 * A line that is a day header (« Aujourd'hui », « Mardi 15 décembre »,
 * `15/12/2026`): its day, or null when the line is something else.
 * `undefined` for a header that names a day which cannot be one (in the
 * future, 31 février): the caller lists it as unreadable.
 */
export function readDayHeader(
  line: string,
  today: string,
): string | null | undefined {
  const text = line.trim().toLowerCase().replace(/[’`]/g, "'")
  if (text === "aujourd'hui") return today
  if (text === 'hier') return addDays(today, -1)
  if (text === 'avant-hier') return addDays(today, -2)
  const weekday = WEEKDAYS.indexOf(text)
  if (weekday >= 0) return lastWeekday(weekday, today)
  const named = NAMED_DAY.exec(text)
  if (named?.groups) {
    const month = monthNumber(named.groups.month)
    if (month === null) return null
    const { day, year } = named.groups
    return (
      dayOf({ day: Number(day), month, year: yearOf(year) }, today) ?? undefined
    )
  }
  if (NUMERIC_LINE.test(text)) return readNumericDay(text, today) ?? undefined
  return null
}

/** The first full day printed on a receipt not after today, or null. */
export function findReceiptDay(text: string, today: string): string | null {
  const printed = [
    ...text.matchAll(new RegExp(FULL_DAY, 'gu')),
    ...text.matchAll(FULL_NAMED_DAY),
  ].sort((a, b) => a.index - b.index)
  for (const [, day, month, year] of printed) {
    const number = /^\d+$/.test(month) ? Number(month) : monthNumber(month)
    if (number === null) continue
    const found = dayOf(
      { day: Number(day), month: number, year: Number(year) },
      today,
    )
    if (found) return found
  }
  return null
}
