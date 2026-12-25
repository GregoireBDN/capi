/**
 * The phone's own words for a calendar day (`YYYY-MM-DD`), never shifted
 * through a time zone. Moving and counting days, months and today are the
 * rules shared with the web app (`@capi/shared/days`, `/calendar`).
 */

const WEEKDAYS = [
  'dimanche',
  'lundi',
  'mardi',
  'mercredi',
  'jeudi',
  'vendredi',
  'samedi',
]
const MONTHS = [
  'janv.',
  'févr.',
  'mars',
  'avr.',
  'mai',
  'juin',
  'juil.',
  'août',
  'sept.',
  'oct.',
  'nov.',
  'déc.',
]

function utc(day: string): Date {
  const [year, month, date] = day.split('-').map(Number)
  return new Date(Date.UTC(year, month - 1, date))
}

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

export const weekday = (day: string) => capital(WEEKDAYS[utc(day).getUTCDay()])
export const weekdayLetter = (day: string) => weekday(day).charAt(0)
export const dayNumber = (day: string) => utc(day).getUTCDate()
export const shortMonth = (day: string) => MONTHS[utc(day).getUTCMonth()]
/** « 23 déc. »: the context says the year. */
export const shortDay = (day: string) => `${dayNumber(day)} ${shortMonth(day)}`
/** « Mercredi 23 déc. » */
export const longDay = (day: string) => `${weekday(day)} ${shortDay(day)}`

/** The native picker works on local dates. */
export function toLocalDate(day: string): Date {
  const [year, month, date] = day.split('-').map(Number)
  return new Date(year, month - 1, date, 12)
}

export function fromLocalDate(date: Date): string {
  const two = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`
}
