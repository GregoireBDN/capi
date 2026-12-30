import { monthEnd, monthOf, monthStart, shiftMonth } from '#/common/calendar'
import type { Executor } from '#/coverage'
import type { QuestionPeriod } from '../reading/period'
import type { Asked } from './answer'
import { lastYear, usualMonth } from './known-months'
import { monthWords, periodWords } from './period-words'
import type { Scope } from './scope'

export const monthPeriodOf = (month: string): QuestionPeriod => ({
  from: monthStart(month),
  to: monthEnd(month),
  unit: 'month',
})

/** The days an answer is about. */
export interface Found {
  readonly period: QuestionPeriod
  /** No month was said, and this one, tried first, has nothing. */
  readonly empty: QuestionPeriod | null
}

/** What is counted: whether a month has some, and which one had before it. */
export interface Counted {
  has(period: QuestionPeriod): Promise<boolean>
  /** The month (`YYYY-MM`) of the last one within these days. */
  lastWithin(period: QuestionPeriod): Promise<string | null>
}

/**
 * The days said; without any, the month a page opens on, or the last one
 * before it that has something: « Rien en décembre » helps nobody. Null when
 * a whole year has nothing.
 */
export async function lastKnown(
  db: Executor,
  { details, now, today }: Pick<Asked, 'details' | 'now' | 'today'>,
  counted: Counted,
): Promise<Found | null> {
  if (details.period) return { period: details.period, empty: null }
  const usual = await usualMonth(db, now)
  if (await counted.has(usual)) return { period: usual, empty: null }
  const before = monthEnd(shiftMonth(monthOf(usual.from), -1))
  const month = await counted.lastWithin({ ...lastYear(today), to: before })
  return month ? { period: monthPeriodOf(month), empty: usual } : null
}

/** The days said, else the month a page opens on, whatever it has. */
export const monthOrSaid = async (
  db: Executor,
  { details, now }: Pick<Asked, 'details' | 'now'>,
): Promise<Found> => ({
  period: details.period ?? (await usualMonth(db, now)),
  empty: null,
})

/** Counted among operations. */
export const countedIn = (scope: Scope): Counted => ({
  has: async (days) => (await scope.total(days)).count > 0,
  lastWithin: async (days) => {
    const { items } = await scope.list(days, { limit: 1, there: true })
    return items.length > 0 ? monthOf(items[0].bookingDate) : null
  },
})

/** « En novembre, rien encore en décembre ». */
export function foundWords({ period, empty }: Found, today: string): string {
  const words = periodWords(period, today)
  if (!empty) return words
  const month = monthOf(empty.from)
  const yet = month === monthOf(today) ? 'rien encore' : 'rien'
  return `${words}, ${yet} en ${monthWords(month, today)}`
}
