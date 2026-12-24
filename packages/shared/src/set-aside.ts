import { addMonths } from './days'
import { formatWholeEuros } from './money'
import type { YearAhead } from './year-ahead'

/** The envelope « Mettre de côté » creates, then finds again by its name. */
export const YEAR_ENVELOPE = {
  name: 'Grosses échéances',
  icon: 'piggy-bank',
  color: '#eb6834',
} as const

export function yearEnvelope<T extends { name: string; archived: boolean }>(
  envelopes: readonly T[],
): T | null {
  const wanted = YEAR_ENVELOPE.name.toLocaleLowerCase('fr')
  return (
    envelopes.find(
      (e) => !e.archived && e.name.trim().toLocaleLowerCase('fr') === wanted,
    ) ?? null
  )
}

const roundUpToEuro = (cents: number) => Math.ceil(cents / 100) * 100

export interface SetAsidePlan {
  /** The year's charges over its months, in whole euros, rounded up. */
  monthlyCents: number
  /**
   * What to add now: a month's share, or more when a big charge comes
   * before enough months have passed to save for it.
   */
  nowCents: number
}

/**
 * How much to set aside (#1250). `heldCents` is what the envelope holds;
 * what is still due this month comes out of it first. Now and then once a
 * month, every charge must be covered when it falls: the charges up to the
 * month `k` have `k` savings before them, today's included.
 */
export function setAsidePlan(
  year: Pick<YearAhead, 'months' | 'totalCents' | 'restOfMonthCents'>,
  heldCents: number,
): SetAsidePlan {
  const held = Math.max(0, heldCents - year.restOfMonthCents)
  const monthlyCents = roundUpToEuro(year.totalCents / year.months.length)
  let dueCents = 0
  let catchUpCents = 0
  year.months.forEach((month, index) => {
    dueCents += month.totalCents
    catchUpCents = Math.max(
      catchUpCents,
      dueCents - held - index * monthlyCents,
    )
  })
  const missingCents = Math.max(0, year.totalCents - held)
  return {
    monthlyCents,
    nowCents: Math.min(
      roundUpToEuro(missingCents),
      roundUpToEuro(Math.max(monthlyCents, catchUpCents)),
    ),
  }
}

/** The envelope's due date: the last day of the year's last month. */
export function yearDueDate(year: Pick<YearAhead, 'months'>): string {
  const { month } = year.months[year.months.length - 1]
  return addMonths(`${month.slice(0, 4)}-01-31`, Number(month.slice(5)) - 1)
}

/** What the panel says under its title. */
export function setAsideNote(plan: SetAsidePlan): string {
  return plan.nowCents > plan.monthlyCents
    ? `${formatWholeEuros(plan.nowCents)} maintenant, puis ${formatWholeEuros(plan.monthlyCents)} par mois.`
    : 'Pris sur le « libre ». Le solde ne change pas.'
}
