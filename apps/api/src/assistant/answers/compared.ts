import {
  addDays,
  monthEnd,
  monthOf,
  monthStart,
  shiftMonth,
  toEpochDay,
} from '#/common/calendar'
import { coverageSummary, type Executor } from '#/coverage'
import type { QuestionPeriod } from '../reading/period'
import type { Asked } from './answer'

/** Two stretches of days that can be compared, day for day. */
export interface Compared {
  readonly period: QuestionPeriod
  readonly against: QuestionPeriod
  /** The days compared, when they are not all of the period said. */
  readonly days: { readonly from: string; readonly to: string } | null
}

const earlier = (a: string, b: string) => (a < b ? a : b)

/** The month before a month, the year before a year, as many days before. */
function before(period: QuestionPeriod): QuestionPeriod {
  const { from, to, unit } = period
  if (unit === 'month') {
    const month = shiftMonth(monthOf(from), -1)
    return { from: monthStart(month), to: monthEnd(month), unit }
  }
  if (unit === 'year') {
    const year = Number(from.slice(0, 4)) - 1
    return { from: `${year}-01-01`, to: `${year}-12-31`, unit }
  }
  const days = toEpochDay(to) - toEpochDay(from) + 1
  return { from: addDays(from, -days), to: addDays(from, -1), unit }
}

/** The same day in the other period: the 20th, or 20 November. */
function sameDay(day: string, period: QuestionPeriod, other: QuestionPeriod) {
  if (period.unit === 'month' && other.unit === 'month') {
    const month = monthOf(other.from)
    if (day === monthEnd(monthOf(day))) return monthEnd(month)
    return earlier(`${month}-${day.slice(8)}`, monthEnd(month))
  }
  if (period.unit === 'year' && other.unit === 'year')
    return `${other.from.slice(0, 4)}${day.slice(4)}`
  return addDays(other.from, toEpochDay(day) - toEpochDay(period.from))
}

/**
 * What to compare: a month not all there is compared with the same days of
 * the other, never with the whole of it (« Month comparisons »). `null`
 * when the period has no statement yet.
 */
export async function comparable(
  db: Executor,
  period: QuestionPeriod,
  { against, now }: { against: QuestionPeriod | null } & Pick<Asked, 'now'>,
): Promise<Compared | null> {
  const { dataUntil: last, months } = await coverageSummary(db, now)
  const [firstMonth] = months
  if (last === null || !firstMonth) return null
  const other = against ?? before(period)
  const first = monthStart(firstMonth)
  // Nothing at all of one of them: there is nothing to compare.
  if ([period, other].some(({ from, to }) => last < from || to < first))
    return null
  const from = [cutFrom(period, period, first), cutFrom(period, other, first)]
  const to = [cutTo(period, period, last), cutTo(period, other, last)]
  const cut: QuestionPeriod = {
    ...period,
    from: from.sort().at(-1)!,
    to: to.sort().at(0)!,
  }
  const whole = cut.from === period.from && cut.to === period.to
  return {
    period: cut,
    against: whole
      ? other
      : {
          ...other,
          from: sameDay(cut.from, period, other),
          to: sameDay(cut.to, period, other),
        },
    days: whole ? null : cut,
  }
}

/** The first day of `period` that both have, the statements of `one` starting on `first`. */
const cutFrom = (period: QuestionPeriod, one: QuestionPeriod, first: string) =>
  one.from < first ? sameDay(first, one, period) : period.from
const cutTo = (period: QuestionPeriod, one: QuestionPeriod, last: string) =>
  last < one.to ? sameDay(last, one, period) : period.to

/** The same days of the months before a month, the latest first. */
export function monthsBefore(
  period: QuestionPeriod,
  count: number,
): QuestionPeriod[] {
  const month = monthOf(period.from)
  return Array.from({ length: count }, (_, at) => {
    const from = monthStart(shiftMonth(month, -1 - at))
    const one = { from, to: monthEnd(monthOf(from)), unit: 'month' } as const
    return { ...one, to: sameDay(period.to, period, one) }
  })
}
