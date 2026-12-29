import { addDays, monthOf } from '#/common/calendar'
import type { QuestionPeriod } from '../reading/period'

const dayAndMonth = new Intl.DateTimeFormat('fr-FR', {
  day: 'numeric',
  month: 'long',
  timeZone: 'UTC',
})
const monthName = new Intl.DateTimeFormat('fr-FR', {
  month: 'long',
  timeZone: 'UTC',
})
const yearOf = (date: string) => date.slice(0, 4)
const instant = (date: string) => new Date(`${date}T00:00:00Z`)

/** « 12 novembre », « 1er novembre », with its year when not this one. */
export function dayWords(date: string, today: string): string {
  const words = dayAndMonth.format(instant(date)).replace(/^1 /, '1er ')
  return yearOf(date) === yearOf(today) ? words : `${words} ${yearOf(date)}`
}

/** « novembre », « novembre 2025 ». */
export function monthWords(month: string, today: string): string {
  const words = monthName.format(instant(`${month}-01`))
  return yearOf(month) === yearOf(today) ? words : `${words} ${yearOf(month)}`
}

/** The days a figure covers, after it: « en novembre », « hier ». */
export function periodWords(period: QuestionPeriod, today: string): string {
  const { from, to, unit } = period
  if (unit === 'all') return 'depuis le début'
  if (unit === 'month') return `en ${monthWords(monthOf(from), today)}`
  if (unit === 'year') return `en ${yearOf(from)}`
  if (unit === 'day') {
    if (from === today) return 'aujourd’hui'
    if (from === addDays(today, -1)) return 'hier'
    return `le ${dayWords(from, today)}`
  }
  if (to >= today) return `depuis le ${dayWords(from, today)}`
  return `du ${dayWords(from, today)} au ${dayWords(to, today)}`
}

/** « De novembre », « d’octobre ». */
export const ofWords = (words: string) =>
  /^[aeho]/.test(words) ? `d’${words}` : `de ${words}`

/** « Qu’en novembre », « que le 12 décembre »: what is compared with. */
export function thanWords(period: QuestionPeriod, today: string): string {
  const words = periodWords(period, today)
  return /^[aeh]/.test(words) ? `qu’${words}` : `que ${words}`
}
