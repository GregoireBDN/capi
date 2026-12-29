import {
  addDays,
  isCalendarDate,
  monthEnd,
  monthOf,
  monthStart,
  shiftMonth,
  toEpochDay,
} from '#/common/calendar'
import { foldForMatch } from '#/common/fold-for-match'
import { readNumber } from './number-words'

export const PERIOD_UNITS = ['day', 'week', 'month', 'year', 'span'] as const
export type PeriodUnit = (typeof PERIOD_UNITS)[number]

/** The days a question is about, both included, in calendar dates. */
export interface QuestionPeriod {
  readonly from: string
  readonly to: string
  readonly unit: PeriodUnit
}

const MONTHS = (
  'janvier fevrier mars avril mai juin juillet aout septembre octobre ' +
  'novembre decembre'
).split(' ')
const WEEKDAYS = 'lundi mardi mercredi jeudi vendredi samedi dimanche'.split(
  ' ',
)
const MONTH = `(${MONTHS.join('|')})`
const YEAR = String.raw`(20\d\d)`
const LAST = '(?:dernier|derniere|passe|passee|precedent|precedente|d avant)'

type Reader = (found: RegExpExecArray, today: string) => QuestionPeriod | null

const day = (date: string): QuestionPeriod => ({
  from: date,
  to: date,
  unit: 'day',
})
const month = (of: string): QuestionPeriod => ({
  from: monthStart(of),
  to: monthEnd(of),
  unit: 'month',
})
const year = (of: number): QuestionPeriod => ({
  from: `${of}-01-01`,
  to: `${of}-12-31`,
  unit: 'year',
})
const since = (from: string, today: string): QuestionPeriod => ({
  from,
  to: today,
  unit: 'span',
})
const two = (value: number | string) => String(value).padStart(2, '0')
const yearOf = (date: string) => Number(date.slice(0, 4))

/** 0 for a Monday (day 0 of the epoch was a Thursday). */
function weekdayOf(date: string): number {
  return (((toEpochDay(date) + 3) % 7) + 7) % 7
}

function week(monday: string): QuestionPeriod {
  return { from: monday, to: addDays(monday, 6), unit: 'week' }
}

/** The last month of that name: in January, « novembre » is last year's. */
function namedMonth(name: string, said: string | undefined, today: string) {
  const number = two(MONTHS.indexOf(name) + 1)
  if (said) return `${said}-${number}`
  const thisYear = `${yearOf(today)}-${number}`
  return thisYear <= monthOf(today) ? thisYear : shiftMonth(thisYear, -12)
}

/** The last « 12 novembre », or the one of the year said. */
function namedDay(found: RegExpExecArray, today: string) {
  const [, number, name, said] = found
  const inYear = (of: number) =>
    `${of}-${two(MONTHS.indexOf(name) + 1)}-${two(number)}`
  let date = inYear(said ? Number(said) : yearOf(today))
  if (!said && date > today) date = inYear(yearOf(today) - 1)
  return isCalendarDate(date) ? day(date) : null
}

/** « 6 derniers mois », « depuis un an »: whole months, this one included. */
function lastMonths(count: number, today: string): QuestionPeriod | null {
  if (count < 1 || count > 120) return null
  return since(monthStart(shiftMonth(monthOf(today), 1 - count)), today)
}

function countOf(said: string): number {
  return /^\d+$/.test(said) ? Number(said) : (readNumber([said]) ?? 0)
}

function quarter(today: string, delta: number): QuestionPeriod {
  const monthNumber = Number(today.slice(5, 7))
  const first = shiftMonth(monthOf(today), -((monthNumber - 1) % 3) + delta * 3)
  return {
    from: monthStart(first),
    to: monthEnd(shiftMonth(first, 2)),
    unit: 'span',
  }
}

/** The last weekend begun: a Wednesday, « ce week-end » is the last one. */
function weekend(today: string, back: number): QuestionPeriod {
  const saturday = addDays(today, -((weekdayOf(today) + 2) % 7) - back * 7)
  return { from: saturday, to: addDays(saturday, 1), unit: 'span' }
}

const monday = (today: string) => addDays(today, -weekdayOf(today))

/** In order: the first that reads something wins, the precise ones first. */
const READERS: readonly [RegExp, Reader][] = [
  [
    new RegExp(String.raw`\bdepuis le (\d{1,2})(?:er)? ${MONTH}(?: ${YEAR})?`),
    (found, today) => {
      const start = namedDay(found, today)
      return start && since(start.from, today)
    },
  ],
  [
    new RegExp(
      String.raw`\bdepuis (?:debut |le mois de )?${MONTH}(?: ${YEAR})?`,
    ),
    ([, name, said], today) =>
      since(monthStart(namedMonth(name, said, today)), today),
  ],
  [
    new RegExp(String.raw`\b(\d{1,2})(?:er)? ${MONTH}(?: ${YEAR})?\b`),
    namedDay,
  ],
  [
    /\b(\d{1,2}) (0\d|1[0-2])(?: (20\d\d))?\b/,
    ([, number, inMonth, said], today) => {
      const date = `${said ?? yearOf(today)}-${inMonth}-${two(number)}`
      return isCalendarDate(date) ? day(date) : null
    },
  ],
  [
    new RegExp(String.raw`\b${MONTH}(?: ${YEAR})?\b`),
    ([, name, said], today) => month(namedMonth(name, said, today)),
  ],
  [/\bavant hier\b/, (_, today) => day(addDays(today, -2))],
  [/\bhier\b/, (_, today) => day(addDays(today, -1))],
  [
    /\b(?:aujourd hui|ce matin|ce midi|cet apres midi|ce soir)\b/,
    (_, today) => day(today),
  ],
  [
    /\bweek ?end (?:dernier|passe|d avant)\b/,
    (_, today) => weekend(today, weekdayOf(today) >= 5 ? 1 : 0),
  ],
  [/\b(?:ce|le|du) week ?end\b/, (_, today) => weekend(today, 0)],
  [
    new RegExp(String.raw`\b(${WEEKDAYS.join('|')})\b`),
    ([, name], today) => {
      const back = (weekdayOf(today) - WEEKDAYS.indexOf(name) + 7) % 7
      return day(addDays(today, -back))
    },
  ],
  [
    /\b(?:sur|depuis|les|des|ces)(?: les)? (\w+) (?:derniers? )?mois\b/,
    ([, said], today) => lastMonths(countOf(said), today),
  ],
  [
    /\b(?:sur|depuis|les|des|ces)(?: les)? (\w+) (?:dernieres? )?(?:ans?|annees?)\b/,
    ([, said], today) => lastMonths(countOf(said) * 12, today),
  ],
  [
    new RegExp(String.raw`\bsemaine ${LAST}\b`),
    (_, today) => week(addDays(monday(today), -7)),
  ],
  [/\b(?:cette|la|de la) semaine\b/, (_, today) => week(monday(today))],
  [new RegExp(String.raw`\btrimestre ${LAST}\b`), (_, t) => quarter(t, -1)],
  [/\b(?:ce|du|le) trimestre\b/, (_, today) => quarter(today, 0)],
  [
    new RegExp(String.raw`\b(?:mois ${LAST}|dernier mois)\b`),
    (_, today) => month(shiftMonth(monthOf(today), -1)),
  ],
  [/\b(?:ce|du) mois\b/, (_, today) => month(monthOf(today))],
  [
    new RegExp(String.raw`\b(?:an|annee) ${LAST}\b`),
    (_, today) => year(yearOf(today) - 1),
  ],
  [
    /\b(?:cette annee|de l annee|mon annee)\b/,
    (_, today) => year(yearOf(today)),
  ],
  [new RegExp(String.raw`\b${YEAR}\b`), ([, said]) => year(Number(said))],
]

/**
 * The days a sentence is about, counted from `today` (`YYYY-MM-DD`, in
 * Europe/Paris); `null` when it says none, or says a rhythm (« par mois »).
 */
export function readPeriod(
  question: string,
  today: string,
): QuestionPeriod | null {
  const text = foldForMatch(question)
    // Not a period: the end of the month is the forecast's, « par mois »
    // and « chaque mois » are a rhythm.
    .replace(/\bfin (?:du|de|de ce) mois\b/g, ' ')
    .replace(/\b(?:par|chaque|tous les) (?:mois|semaine|an|jour)\b/g, ' ')
  for (const [pattern, read] of READERS) {
    const found = pattern.exec(text)
    const period = found && read(found, today)
    if (period) return period
  }
  return null
}
