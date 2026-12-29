import { READING_DAYS } from '@capi/shared/usage-reading'

const DAY_MS = 86_400_000
const LAST = READING_DAYS - 1
const words = (options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC', ...options })
const short = words({ day: 'numeric', month: 'short' })
const number = words({ day: 'numeric' })
const full = words({ weekday: 'long', day: 'numeric', month: 'long' })
const long = words({ weekday: 'short', day: 'numeric', month: 'short' })

/** The day at a place of a chart, `today` being the last one. */
const dayAt = (today: string, i: number) =>
  new Date(Date.parse(`${today}T00:00:00Z`) - (LAST - i) * DAY_MS)

/** « 16 déc. » */
export const shortDay = (today: string, i: number) =>
  short.format(dayAt(today, i))

/** « 16 » */
export const dayNumber = (today: string, i: number) =>
  number.format(dayAt(today, i))

/** « mardi 29 décembre » */
export const longDay = (day: string) => full.format(dayAt(day, LAST))

/** « aujourd’hui », « hier », « mer. 16 déc. ». */
export function dayName(today: string, i: number) {
  if (i === LAST) return 'aujourd’hui'
  return i === LAST - 1 ? 'hier' : long.format(dayAt(today, i))
}

/** « 45 min », « 3 h 05 » from an hour up. */
export const length = (n: number) =>
  n < 60
    ? `${n}\u00a0min`
    : `${Math.floor(n / 60)}\u00a0h\u00a0${String(n % 60).padStart(2, '0')}`
