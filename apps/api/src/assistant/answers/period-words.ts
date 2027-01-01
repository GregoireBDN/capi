import { addDays, monthOf, shiftMonth } from '#/common/calendar'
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

/**
 * What a figure does not know yet: no statement after `until`. The month is
 * said once: not again when the days `about` name it.
 */
export function missingWords(
  until: string,
  about: { readonly from: string; readonly to: string },
  today: string,
): string {
  const [month, ...others] = [until, about.from, about.to].map(monthOf)
  const isSaid = others.every((one) => one === month)
  const words = dayWords(until, today)
  return `Après le ${isSaid ? words.split(' ')[0] : words}, il manque votre relevé`
}

/** « novembre », « novembre 2025 ». */
export function monthWords(month: string, today: string): string {
  const words = monthName.format(instant(`${month}-01`))
  return yearOf(month) === yearOf(today) ? words : `${words} ${yearOf(month)}`
}

/** « d’octobre », « de novembre 2025 ». */
export function ofMonthWords(month: string, today: string): string {
  const words = monthWords(month, today)
  return /^[aeiouy]/.test(words) ? `d’${words}` : `de ${words}`
}

/** « Et en octobre ? », after an answer about November. */
export const monthBefore = ({ from }: QuestionPeriod, today: string) =>
  `Et en ${monthWords(shiftMonth(monthOf(from), -1), today)} ?`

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
  const first = dayWords(from, today)
  // The month once: « du 1er au 19 décembre ».
  const isOneMonth = monthOf(from) === monthOf(to)
  return `du ${isOneMonth ? first.split(' ')[0] : first} au ${dayWords(to, today)}`
}

/** « De novembre », « d’octobre ». */
export const ofWords = (words: string) =>
  /^[aeho]/.test(words) ? `d’${words}` : `de ${words}`

/** « Qu’en novembre », « que le 12 décembre »: what is compared with. */
export function thanWords(period: QuestionPeriod, today: string): string {
  const words = periodWords(period, today)
  return /^[aeh]/.test(words) ? `qu’${words}` : `que ${words}`
}
