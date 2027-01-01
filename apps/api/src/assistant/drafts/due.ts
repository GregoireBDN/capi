import {
  addDays,
  isCalendarDate,
  monthEnd,
  monthOf,
  shiftMonth,
} from '#/common/calendar'
import { MONTH_NAMES } from '../reading/period'
import { readNumber } from '../reading/number-words'
import type { Said } from './said'

/**
 * A day to come. What is asked of operations is always past (« en juin » is
 * the last one): what is planned is always ahead, so it is read apart.
 */
type Reader = (found: RegExpExecArray, today: string) => string | null

const MONTH = `(${MONTH_NAMES.join('|')})`
const YEAR = String.raw`(20\d\d)`
const LEAD =
  '(?:\\b(?:d ici|avant|pour|en|a|au|le|la|l|les|vers|des|jusqu a|jusqu en|jusqu au|dans|debut|mi|fin|de|du|partir|partant|des|mois|courant|cet|cette|prochaine?) )*'
const NEXT = '(?: prochaine?)?'

const two = (value: number | string) => String(value).padStart(2, '0')
const yearOf = (date: string) => Number(date.slice(0, 4))
const MONTHS_A_YEAR = 12

/** The month of that name to come: this one counts. */
function monthAhead(name: string, year: string | undefined, today: string) {
  const number = two(MONTH_NAMES.indexOf(name) + 1)
  if (year) return `${year}-${number}`
  const thisYear = `${yearOf(today)}-${number}`
  return thisYear >= monthOf(today)
    ? thisYear
    : shiftMonth(thisYear, MONTHS_A_YEAR)
}

function dayAhead(
  { day, month, year }: { day: string; month: string; year?: string },
  today: string,
): string | null {
  const [first, next] = [0, 1].map(
    (more) => `${Number(year ?? yearOf(today)) + more}-${month}-${two(day)}`,
  )
  const date = !year && first <= today ? next : first
  return isCalendarDate(date) ? date : null
}

/** The same day so many months later, or the last of that month. */
function monthsLater(today: string, count: number): string {
  const last = monthEnd(shiftMonth(monthOf(today), count))
  const same = `${monthOf(last)}-${today.slice(8)}`
  return same < last ? same : last
}

const countOf = (said: string) =>
  /^\d+$/.test(said) ? Number(said) : (readNumber([said]) ?? 0)

/** The month each season starts: it lasts three. */
const SEASONS: Readonly<Record<string, number>> = {
  printemps: 3,
  ete: 6,
  automne: 9,
  hiver: 12,
}

/** Its last day, this year's while it is not over. */
function seasonEnd(name: string, year: string | undefined, today: string) {
  const end = (of: number) =>
    monthEnd(shiftMonth(`${of}-${two(SEASONS[name])}`, 2))
  const first = year ? Number(year) : yearOf(today) - 1
  const ends = [first, first + 1, first + 2].map(end)
  return year ? ends[0] : (ends.find((day) => day > today) ?? null)
}

const MOST_MONTHS = 600

/** In order: the first that reads something wins, the precise ones first. */
const READERS: readonly [RegExp, Reader][] = [
  [
    new RegExp(`${LEAD}\\b(\\d{1,2})(?:er)? ${MONTH}(?: ${YEAR})?\\b`),
    ([, day, name, year], today) =>
      dayAhead({ day, month: two(MONTH_NAMES.indexOf(name) + 1), year }, today),
  ],
  [
    new RegExp(`${LEAD}\\b(\\d{1,2})/(0?[1-9]|1[0-2])(?:/${YEAR})?\\b`),
    ([, day, month, year], today) =>
      dayAhead({ day, month: two(month), year }, today),
  ],
  [
    new RegExp(`${LEAD}\\bdebut ${MONTH}(?: ${YEAR})?\\b`),
    ([, name, year], today) => {
      const first = `${monthAhead(name, year, today)}-01`
      return first > today ? first : null
    },
  ],
  [
    new RegExp(`${LEAD}\\b${MONTH}${NEXT}(?: ${YEAR})?\\b`),
    ([, name, year], today) => monthEnd(monthAhead(name, year, today)),
  ],
  [
    /\b(?:d ici|dans) (\w+) (jours?|semaines?|mois|ans?|annees?)\b/,
    ([, said, unit], today) => {
      const count = countOf(said)
      if (count < 1) return null
      if (/^(?:jour|semaine)/.test(unit))
        return count > MOST_MONTHS
          ? null
          : addDays(today, count * (unit.startsWith('jour') ? 1 : 7))
      const months = count * (unit === 'mois' ? 1 : MONTHS_A_YEAR)
      return months > MOST_MONTHS ? null : monthsLater(today, months)
    },
  ],
  [
    new RegExp(
      `${LEAD}\\b(printemps|ete|automne|hiver)${NEXT}(?: ${YEAR})?\\b`,
    ),
    ([, name, year], today) => seasonEnd(name, year, today),
  ],
  [
    new RegExp(`${LEAD}\\brentree(?: prochaine)?\\b`),
    (_, today) => monthEnd(monthAhead('aout', undefined, today)),
  ],
  [
    new RegExp(`${LEAD}\\b(?:mois prochain)\\b`),
    (_, today) => monthEnd(shiftMonth(monthOf(today), 1)),
  ],
  [
    new RegExp(
      `${LEAD}\\b(?:an prochain|annee prochaine)\\b|${LEAD}\\bprochaine annee\\b`,
    ),
    (_, today) => `${yearOf(today) + 1}-12-31`,
  ],
  [
    /\b(?:(?:pour|avant|d ici|a|la) )*fin (?:d|de l|de cette) ?annee\b/,
    (_, today) => `${yearOf(today)}-12-31`,
  ],
  [
    new RegExp(`${LEAD}\\b(?:en|pour|d ici|avant) ${YEAR}\\b|^${YEAR}$`),
    ([, before, alone]) => `${before ?? alone}-12-31`,
  ],
]

/** « Noël » is what the money is for as often as when: read when asked. */
const CHRISTMAS = new RegExp(`${LEAD}\\bnoel\\b`)

const NO_DUE =
  /\b(?:(?:pas de|sans|aucune) (?:date|limite|echeance)|pas d echeance|peu importe|n importe quand)\b/
/** Only in answer to « Pour quand ? ». */
const DO_NOT_KNOW =
  /\b(?:sais pas|aucune idee|pas encore|on verra|non|pas de)\b/

export interface SaidDue {
  /** A day after today; null when it was said that there is none. */
  readonly date: string | null
  readonly rest: Said
}

/** The day something is planned for; null when nothing says one. */
export function takeDue(
  said: Said,
  today: string,
  isAsked = false,
): SaidDue | null {
  if (said.says(NO_DUE) || (isAsked && said.says(DO_NOT_KNOW)))
    return { date: null, rest: said.without(isAsked ? /.*/ : NO_DUE) }
  const readers: typeof READERS = isAsked
    ? [
        ...READERS,
        [CHRISTMAS, (_, day) => dayAhead({ day: '1', month: '12' }, day)],
      ]
    : READERS
  for (const [pattern, read] of readers) {
    const found = pattern.exec(said.plain)
    const date = found && read(found, today)
    if (date && date > today && isCalendarDate(date))
      return { date, rest: said.without(pattern) }
  }
  return null
}

/** The month a budget starts: « dès mars », « le mois prochain ». */
export function takeStart(
  said: Said,
  today: string,
): { month: string; rest: Said } | null {
  const named = new RegExp(`${LEAD}\\b${MONTH}(?: ${YEAR})?\\b`)
  const found = named.exec(said.plain)
  if (found) {
    const month = monthAhead(found[1], found[2], today)
    const isAhead = month >= monthOf(today)
    return isAhead ? { month, rest: said.without(named) } : null
  }
  const next = new RegExp(`${LEAD}\\bmois prochain\\b`)
  if (said.says(next))
    return { month: shiftMonth(monthOf(today), 1), rest: said.without(next) }
  const now = new RegExp(`${LEAD}\\bce mois(?: ci)?\\b`)
  return said.says(now)
    ? { month: monthOf(today), rest: said.without(now) }
    : null
}
