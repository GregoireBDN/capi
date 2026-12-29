import { READING_DAYS } from '@capi/shared/usage-reading'

const DAY_MS = 86_400_000
const LAST = READING_DAYS - 1
const words = (options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC', ...options })
const full = words({ weekday: 'long', day: 'numeric', month: 'long' })
/** Two weeks at most: the month would say nothing. */
const short = words({ weekday: 'short', day: 'numeric' })

/** The day at a place of a chart, `today` being the last one. */
const dayAt = (today: string, i: number) =>
  new Date(Date.parse(`${today}T00:00:00Z`) - (LAST - i) * DAY_MS)

/** « mardi 29 décembre » */
export const longDay = (day: string) => full.format(dayAt(day, LAST))

/** « aujourd’hui », « hier », « mer. 16 ». */
export function dayName(today: string, i: number) {
  if (i === LAST) return 'aujourd’hui'
  return i === LAST - 1 ? 'hier' : short.format(dayAt(today, i))
}

/** « 45 min », « 3 h 05 » from an hour up. */
export const length = (n: number) =>
  n < 60
    ? `${n}\u00a0min`
    : `${Math.floor(n / 60)}\u00a0h\u00a0${String(n % 60).padStart(2, '0')}`
