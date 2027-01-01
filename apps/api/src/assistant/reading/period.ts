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

export const PERIOD_UNITS = [
  'day',
  'week',
  'month',
  'year',
  'span',
  'all',
] as const
export type PeriodUnit = (typeof PERIOD_UNITS)[number]

/** The days a question is about, both included, in calendar dates. */
export interface QuestionPeriod {
  readonly from: string
  readonly to: string
  readonly unit: PeriodUnit
}

export const MONTH_NAMES = (
  'janvier fevrier mars avril mai juin juillet aout septembre octobre ' +
  'novembre decembre'
).split(' ')
const WEEKDAYS = 'lundi mardi mercredi jeudi vendredi samedi dimanche'.split(
  ' ',
)
const MONTH = `(${MONTH_NAMES.join('|')})`
const YEAR = String.raw`(20\d\d)`
const LAST = '(?:dernier|derniere|passe|passee|precedent|precedente|d avant)'

type Reader = (found: RegExpExecArray, today: string) => QuestionPeriod | null

const day = (date: string): QuestionPeriod => ({
  from: date,
  to: date,
  unit: 'day',
})
export const monthPeriod = (of: string): QuestionPeriod => ({
  from: monthStart(of),
  to: monthEnd(of),
  unit: 'month',
})
export const yearPeriod = (of: number): QuestionPeriod => ({
  from: `${of}-01-01`,
  to: `${of}-12-31`,
  unit: 'year',
})
const since = (from: string, today: string): QuestionPeriod => ({
  from,
  to: today,
  unit: 'span',
})
/** « Depuis le début »: no bank keeps older operations. */
const EVER = '2000-01-01'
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
  const number = two(MONTH_NAMES.indexOf(name) + 1)
  if (said) return `${said}-${number}`
  const thisYear = `${yearOf(today)}-${number}`
  return thisYear <= monthOf(today) ? thisYear : shiftMonth(thisYear, -12)
}

/** The last « 12 novembre », or the one of the year said. */
function namedDay(
  [number, name, said]: readonly (string | number | undefined)[],
  today: string,
) {
  const inYear = (of: number) =>
    `${of}-${two(MONTH_NAMES.indexOf(String(name)) + 1)}-${two(number ?? '')}`
  let date = inYear(said ? Number(said) : yearOf(today))
  if (!said && date > today) date = inYear(yearOf(today) - 1)
  return isCalendarDate(date) ? day(date) : null
}

/** « 6 derniers mois », « depuis un an »: whole months, this one included. */
function lastMonths(count: number, today: string): QuestionPeriod | null {
  if (count < 1 || count > 120) return null
  return since(monthStart(shiftMonth(monthOf(today), 1 - count)), today)
}

/** « (depuis) le vingt-trois décembre », as dictation writes it. */
function spokenDay(
  [, from, words, ...rest]: RegExpExecArray,
  today: string,
): QuestionPeriod | null {
  const number = words === 'premier' ? 1 : readNumber(words.split(' '))
  const found = number === null ? null : namedDay([number, ...rest], today)
  return found && from ? since(found.from, today) : found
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

const SEASONS: Readonly<Record<string, number>> = {
  printemps: 3,
  ete: 6,
  automne: 9,
  hiver: 12,
}

/** « Cet été »: the last one begun, its three whole months. */
function season(name: string, today: string): QuestionPeriod {
  const start = `${yearOf(today)}-${two(SEASONS[name])}`
  const first = start <= monthOf(today) ? start : shiftMonth(start, -12)
  return {
    from: monthStart(first),
    to: monthEnd(shiftMonth(first, 2)),
    unit: 'span',
  }
}

/** « Entre le 5 et le 12 décembre », « du 1er au 15 », « d’avril à juin ». */
function between(
  [, fromDay, fromMonth, toDay, toMonth, said]: (string | undefined)[],
  today: string,
): QuestionPeriod | null {
  const month = toMonth ?? fromMonth
  const last = month ? namedMonth(month, said, today) : monthOf(today)
  const first = fromMonth && toMonth ? monthBefore(fromMonth, last) : last
  const from = `${first}-${two(fromDay ?? 1)}`
  const to = toDay ? `${last}-${two(toDay)}` : monthEnd(last)
  return isCalendarDate(from) && isCalendarDate(to) && from <= to
    ? { from, to, unit: 'span' }
    : null
}

/** The month of that name, no later than `last`. */
function monthBefore(name: string, last: string): string {
  const same = `${last.slice(0, 4)}-${two(MONTH_NAMES.indexOf(name) + 1)}`
  return same <= last ? same : shiftMonth(same, -12)
}

const monday = (today: string) => addDays(today, -weekdayOf(today))

const YEAR_MONTHS = 12

/** In order: the first that reads something wins, the precise ones first. */
const READERS: readonly [RegExp, Reader][] = [
  // « Depuis le début du mois » is this month, not since ever.
  [
    /\bdepuis (?:le )?debut (?:du|de ce) mois\b/,
    (_, today) => monthPeriod(monthOf(today)),
  ],
  [
    /\bdepuis (?:le )?debut (?:de )?(?:l|cette) ?annee\b/,
    (_, today) => yearPeriod(yearOf(today)),
  ],
  [
    /\bdepuis (?:le )?debut de (?:la|cette) semaine\b/,
    (_, today) => week(monday(today)),
  ],
  [
    /\b(?:depuis (?:le debut|toujours)|de tout temps|au total depuis)\b/,
    (_, today) => ({ from: EVER, to: today, unit: 'all' }),
  ],
  [
    new RegExp(
      String.raw`\b(?:entre|du) (?:le )?(\d{1,2})(?:er)?(?: ${MONTH})? (?:et|au)(?: le)? (\d{1,2})(?:er)?(?: ${MONTH})?(?: ${YEAR})?\b`,
    ),
    between,
  ],
  [
    new RegExp(
      String.raw`\b(?:entre|(?:de|d)(?= \w+ a )) ${MONTH} (?:et|a) ${MONTH}(?: ${YEAR})?\b`,
    ),
    ([, from, to, said], today) =>
      between([undefined, undefined, from, undefined, to, said], today),
  ],
  [
    new RegExp(String.raw`\bdepuis le (\d{1,2})(?:er)? ${MONTH}(?: ${YEAR})?`),
    (found, today) => {
      const start = namedDay(found.slice(1), today)
      return start && since(start.from, today)
    },
  ],
  [
    /\bdepuis la rentree\b/,
    (_, today) =>
      since(monthStart(namedMonth('septembre', undefined, today)), today),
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
    (found, today) => namedDay(found.slice(1), today),
  ],
  [
    new RegExp(
      String.raw`\b(depuis )?le (premier|[a-z]+(?: et [a-z]+| [a-z]+)?) ${MONTH}(?: ${YEAR})?\b`,
    ),
    spokenDay,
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
    ([, name, said], today) => monthPeriod(namedMonth(name, said, today)),
  ],
  [
    // The presents are bought before the day.
    /\b(?:a|de|pour) noel\b/,
    (_, today) => monthPeriod(namedMonth('decembre', undefined, today)),
  ],
  [
    /\b(?:cet|cette|l|en|au) (ete|hiver|automne|printemps)\b/,
    ([, name], today) => season(name, today),
  ],
  [
    /\bil y a (\w+) (mois|ans?)\b/,
    ([, said, of], today) => {
      const count = countOf(said) * (of === 'mois' ? 1 : YEAR_MONTHS)
      return count ? monthPeriod(shiftMonth(monthOf(today), -count)) : null
    },
  ],
  [/\bavant hier\b/, (_, today) => day(addDays(today, -2))],
  [/\bhier\b/, (_, today) => day(addDays(today, -1))],
  [
    /\b(?:aujourd hui|ce matin|ce midi|cet apres midi|ce soir|du jour)\b/,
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
    /\b(?:sur|depuis|les|des|ces)(?: les)? (\w+) (?:derniers? |dernieres? )?(jours?|semaines?)\b/,
    ([, said, of], today) => {
      const days = countOf(said) * (of.startsWith('jour') ? 1 : 7)
      return days ? since(addDays(today, 1 - days), today) : null
    },
  ],
  [
    new RegExp(String.raw`\b(?:semaine ${LAST}|derniere semaine)\b`),
    (_, today) => week(addDays(monday(today), -7)),
  ],
  [/\b(?:cette|la|de la) semaine\b/, (_, today) => week(monday(today))],
  [new RegExp(String.raw`\btrimestre ${LAST}\b`), (_, t) => quarter(t, -1)],
  [/\b(?:ce|du|le) trimestre\b/, (_, today) => quarter(today, 0)],
  [
    new RegExp(String.raw`\b(?:mois ${LAST}|dernier mois)\b`),
    (_, today) => monthPeriod(shiftMonth(monthOf(today), -1)),
  ],
  [/\b(?:ce|du|mon) mois\b/, (_, today) => monthPeriod(monthOf(today))],
  [
    new RegExp(String.raw`\b(?:(?:an|annee) ${LAST}|derniere annee)\b`),
    (_, today) => yearPeriod(yearOf(today) - 1),
  ],
  [
    /\b(?:cette annee|de l annee|mon annee)\b/,
    (_, today) => yearPeriod(yearOf(today)),
  ],
  [new RegExp(String.raw`\b${YEAR}\b`), ([, said]) => yearPeriod(Number(said))],
]

/** This month for a month, this year for a year; `null` for other days. */
export function currentLike(
  { unit }: QuestionPeriod,
  today: string,
): QuestionPeriod | null {
  if (unit === 'month') return monthPeriod(monthOf(today))
  if (unit === 'year') return yearPeriod(yearOf(today))
  if (unit === 'week') return week(monday(today))
  return unit === 'day' ? day(today) : null
}

/** What sounds like a period and is none, in the order it is hidden. */
const NOT_PERIODS: readonly RegExp[] = [
  // The end of the month is the forecast's, « par mois » is a rhythm.
  /\bfin (?:du|de|de ce) mois\b/g,
  /\b(?:par|chaque|tous les|toutes les) (?:mois|semaines?|ans?|annees?|jours?)\b/g,
  /\bjours? de la semaine\b/g,
  // « Je dépense plus le week-end ? »: a habit, not the last one.
  /\bplus les? week ?ends?\b/g,
]

/** What stands for a period once read (see `Sentence`). */
export type PeriodFound = QuestionPeriod & {
  /** The words that say it, in folded words. */
  readonly said: string
}

/**
 * The days a sentence is about, counted from `today` (`YYYY-MM-DD`, in
 * Europe/Paris); `null` when it says none, or says a rhythm (« par mois »).
 */
export function findPeriod(
  question: string,
  today: string,
): PeriodFound | null {
  const text = NOT_PERIODS.reduce(
    (left, pattern) => left.replace(pattern, ' '),
    foldForMatch(question),
  )
  for (const [pattern, read] of READERS) {
    const found = pattern.exec(text)
    const period = found && read(found, today)
    if (period) return { ...period, said: found[0] }
  }
  return null
}

export function readPeriod(
  question: string,
  today: string,
): QuestionPeriod | null {
  const found = findPeriod(question, today)
  return found && { from: found.from, to: found.to, unit: found.unit }
}

/**
 * Several periods as one: days that follow each other (« septembre et
 * octobre ») are one run, « novembre de cette année » is November. Null when
 * they are apart: no figure is of both.
 */
export function joined(
  periods: readonly QuestionPeriod[],
): QuestionPeriod | null {
  const [first, ...others] = [...periods].sort((a, b) =>
    a.from === b.from ? a.to.localeCompare(b.to) : a.from.localeCompare(b.from),
  )
  if (!first) return null
  return others.reduce<QuestionPeriod | null>((run, next) => {
    if (!run) return null
    if (next.to <= run.to) return next
    if (next.from === run.from) return run
    if (next.from !== addDays(run.to, 1)) return null
    return { from: run.from, to: next.to, unit: 'span' }
  }, first)
}
