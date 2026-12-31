import {
  monthEnd,
  monthOf,
  monthsBetween,
  monthStart,
  shiftMonth,
} from '#/common/calendar'
import { foldForMatch } from '#/common/fold-for-match'
import { dataUntil, type Executor, monthPeriod } from '#/coverage'
import type { DashboardService } from '#/dashboard'
import type { AssistantChartDto } from '../dto/reply.dto'
import type { IntentId } from '../intents'
import { GRAPH } from '../reading/graph'
import type { QuestionPeriod } from '../reading/period'
import type { Asked, Reply } from './answer'
import { monthWords } from './period-words'

/** The requests with a figure every month. */
const BY_MONTH: ReadonlySet<IntentId> = new Set<IntentId>([
  'spending',
  'income',
  'refunds',
  'savings',
  'balances',
  'net_worth',
  'investments',
  'crypto',
  'payslips',
  'cars',
])

/** Drawn from this many months, up to what a phone shows. */
const LEAST = 3
const MOST = 24
/** « En graphe », without a word on the months. */
const USUAL = 6
const YEAR = 12

const earlier = (a: string, b: string) => (a < b ? a : b)
const later = (a: string, b: string) => (a > b ? a : b)

function monthsOf({ from, to }: QuestionPeriod, today: string): string[] {
  return monthsBetween(monthOf(from), monthOf(earlier(to, today)))
}

/**
 * The months to draw, null for a figure alone: several months are drawn
 * without being asked, one month only when a graph is, with the ones before.
 */
export function drawnPeriod(
  intent: IntentId,
  question: string,
  { period, today }: { period: QuestionPeriod | null; today: string },
): QuestionPeriod | null {
  if (!BY_MONTH.has(intent)) return null
  const count = period ? monthsOf(period, today).length : 0
  if (count > MOST) return null
  if (period && count >= LEAST) return period
  if (!GRAPH.test(foldForMatch(question))) return null
  return monthsUpTo(monthOf(earlier(period?.to ?? today, today)), today)
}

/** A month and the ones before it, as many as are usually drawn. */
export const monthsUpTo = (last: string, today: string): QuestionPeriod => ({
  from: monthStart(shiftMonth(last, 1 - USUAL)),
  to: earlier(monthEnd(last), today),
  unit: 'span',
})

/** More than the usual ones. */
export const MORE_MONTHS = `Et sur ${YEAR} mois ?`

/** What to ask next: the months, then more of them. */
export function nextMonths({ drawn, details, today }: Asked): string[] {
  if (!drawn) return [`Et sur ${USUAL} mois ?`]
  const shown = details.period ? monthsOf(details.period, today).length : 0
  return shown < YEAR ? [MORE_MONTHS] : []
}

/** What came in, went out or was kept, a bar a month. */
export async function barsOf(
  db: Executor,
  { details: { period }, drawn, today, now }: Asked,
  amountOf: (days: { from: string; to: string }) => Promise<number>,
): Promise<AssistantChartDto | null> {
  if (!drawn || !period) return null
  const until = await dataUntil(db, { now })
  const months = await Promise.all(
    monthsOf(period, today).map(async (month) => {
      const { status } = monthPeriod(month, until, today)
      const amountCents = await amountOf({
        from: later(monthStart(month), period.from),
        to: earlier(monthEnd(month), period.to),
      })
      return {
        month,
        amountCents: status === 'empty' && !amountCents ? null : amountCents,
        partial: status === 'partial',
      }
    }),
  )
  return months.some(({ amountCents }) => amountCents)
    ? { shape: 'bars', months }
    : null
}

/** What accounts were worth at the end of each month, today for this one. */
export async function curveOf(
  dashboard: DashboardService,
  { details: { period }, drawn, today, now }: Asked,
  has: (accountId: string) => boolean,
): Promise<AssistantChartDto | null> {
  if (!drawn || !period) return null
  const wanted = monthsOf(period, today)
  const back = monthsBetween(wanted[0], monthOf(today)).length
  const history = await dashboard.history(back, { now })
  const months = history.months.flatMap(({ month, accounts }) => {
    const known = accounts.filter(({ accountId }) => has(accountId))
    if (known.length === 0 || !wanted.includes(month)) return []
    return [
      {
        month,
        amountCents: known.reduce((sum, one) => sum + one.balanceCents, 0),
        partial: false,
      },
    ]
  })
  return months.length > 1 ? { shape: 'curve', months } : null
}

/**
 * An answer about what is there now, with its curve; one that stops earlier
 * gives what was there then.
 */
export function onCurve(
  now: Reply,
  chart: AssistantChartDto | null,
  today: string,
): Reply {
  const last = chart?.months.at(-1)
  if (!last || last.month === monthOf(today)) return { ...now, chart }
  return {
    ...now,
    chart,
    amountCents: last.amountCents,
    caption: `fin ${monthWords(last.month, today)}`,
  }
}
