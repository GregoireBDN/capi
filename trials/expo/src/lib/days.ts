/** Calendar days as `YYYY-MM-DD`, never shifted through a time zone. */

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

export function addDays(day: string, days: number): string {
  const date = utc(day)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

export const weekday = (day: string) => capital(WEEKDAYS[utc(day).getUTCDay()])
export const weekdayLetter = (day: string) => weekday(day).charAt(0)
export const dayNumber = (day: string) => utc(day).getUTCDate()
export const shortMonth = (day: string) => MONTHS[utc(day).getUTCMonth()]
/** « Mercredi 23 déc. » */
export const longDay = (day: string) =>
  `${weekday(day)} ${dayNumber(day)} ${shortMonth(day)}`
/** « Fin oct. 2026 » of a `YYYY-MM`. */
export const monthEnd = (month: string) =>
  `Fin ${shortMonth(`${month}-01`)} ${month.slice(0, 4)}`

/** Today in Europe/Paris. */
export function today(): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Europe/Paris',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date())
  const part = (type: string) => parts.find((p) => p.type === type)?.value
  return `${part('year')}-${part('month')}-${part('day')}`
}

/** The native picker works on local dates. */
export function toLocalDate(day: string): Date {
  const [year, month, date] = day.split('-').map(Number)
  return new Date(year, month - 1, date, 12)
}

export function fromLocalDate(date: Date): string {
  const two = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`
}
