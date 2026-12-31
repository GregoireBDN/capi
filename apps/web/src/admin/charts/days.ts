import { daysBetween, READING_DAYS } from '@capi/shared/usage-reading'

const words = (options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC', ...options })
const full = words({ weekday: 'long', day: 'numeric', month: 'long' })
const short = words({ weekday: 'short', day: 'numeric' })
const dated = words({ day: 'numeric', month: 'short' })
const plain = words({ day: 'numeric', month: 'long' })
const at = (day: string) => new Date(`${day}T00:00:00Z`)

/** « mardi 29 décembre » */
export const longDay = (day: string) => full.format(at(day))

/** « 15 janvier » */
export const dayAndMonth = (day: string) => plain.format(at(day))

/** « aujourd’hui », « hier », « mer. 16 ». */
export function dayName(today: string, day: string) {
  const ago = daysBetween(day, today)
  if (ago === 0) return 'aujourd’hui'
  return ago === 1 ? 'hier' : short.format(at(day))
}

/** The same where no title says the month: « 3 déc. » past two weeks. */
export const dayOrDate = (today: string, day: string) =>
  daysBetween(day, today) < READING_DAYS
    ? dayName(today, day)
    : dated.format(at(day))

export const HOUR = 60

/** « 45 min », « 3 h 05 » from an hour up. */
export const length = (n: number) =>
  n < HOUR
    ? `${n}\u00a0min`
    : `${Math.floor(n / HOUR)}\u00a0h\u00a0${String(n % HOUR).padStart(2, '0')}`
