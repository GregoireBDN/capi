import {
  monthEnd,
  monthOf,
  monthsBetween,
  monthStart,
  shiftMonth,
  toEpochDay,
} from '#/common/calendar'
import { coverageSummary, type Executor, monthPeriod } from '#/coverage'
import type { QuestionPeriod } from '../reading/period'
import type { Asked } from './answer'

/** Whole months the statements cover, and the days between them. */
export interface KnownMonths {
  readonly from: string
  readonly to: string
  readonly months: readonly string[]
  readonly days: number
}

const span = (months: readonly string[]): KnownMonths | null => {
  const [first] = months
  const last = months.at(-1)
  if (!first || !last) return null
  const from = monthStart(first)
  const to = monthEnd(last)
  return { from, to, months, days: toEpochDay(to) - toEpochDay(from) + 1 }
}

/**
 * The whole months an average is made on: those of the period said, else
 * the `usual` last ones. A month without its statements, or not over yet,
 * would bring the average down: it is left out.
 */
export async function wholeMonths(
  db: Executor,
  { today, now }: Pick<Asked, 'today' | 'now'>,
  { period, usual }: { period: QuestionPeriod | null; usual: number },
): Promise<KnownMonths | null> {
  const { dataUntil, months } = await coverageSummary(db, now)
  const [first] = months
  if (!first) return null
  const whole = monthsBetween(first, monthOf(today)).filter(
    (month) => monthPeriod(month, dataUntil, today).status === 'complete',
  )
  if (!period || period.unit === 'all') return span(whole.slice(-usual))
  return span(
    whole.filter(
      (month) => month >= monthOf(period.from) && month <= monthOf(period.to),
    ),
  )
}

/** The month a page opens on: the last one with statements. */
export async function usualMonth(
  db: Executor,
  now: Date,
): Promise<QuestionPeriod> {
  const { defaultMonth } = await coverageSummary(db, now)
  return {
    from: monthStart(defaultMonth),
    to: monthEnd(defaultMonth),
    unit: 'month',
  }
}

/** The last year, day for day: what « ma plus grosse dépense » looks at. */
export const lastYear = (today: string): QuestionPeriod => ({
  from: `${shiftMonth(monthOf(today), -12)}-01`,
  to: today,
  unit: 'span',
})
