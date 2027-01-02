import { absoluteDaysBetween, addDays } from '#/common/calendar'
import { valueInCents } from '#/common/decimal'
import { type Statement, statementOn } from './valuation'

/**
 * The dividends proposed on an account (#1658), pure: what a security paid
 * per share × the quantity held the day before its ex-dividend day.
 */

/** One typed this close to the payment day is the same dividend. */
export const SAME_DIVIDEND_DAYS = 14

export interface Announced {
  id: string
  securityId: string
  exDay: string
  paidOn: string
  /** Before tax, exact decimal string. */
  amountPerShare: string
  currency: string
}

export interface Received {
  securityId: string | null
  paidOn: string
  announcedId: string | null
}

export interface Proposal extends Announced {
  /** Exact decimal string. */
  quantity: string
  /** Before tax; null in another currency than the euro. */
  amountCents: number | null
}

export function proposalsOf({
  announced,
  statements,
  received,
  refused,
  since,
  today,
}: {
  announced: readonly Announced[]
  /** The account's, oldest first. */
  statements: readonly Statement[]
  /** The account's dividends, typed or confirmed. */
  received: readonly Received[]
  /** Said « Pas reçu » on this account. */
  refused: ReadonlySet<string>
  /** Paid after this day, and not later than `today`. */
  since: string
  today: string
}): Proposal[] {
  return announced.flatMap((one) => {
    if (one.paidOn > today || one.paidOn <= since) return []
    if (refused.has(one.id) || received.some((row) => isSame(row, one)))
      return []
    const held = statementOn(statements, addDays(one.exDay, -1))?.lines.find(
      ({ securityId }) => securityId === one.securityId,
    )
    if (!held) return []
    return [{ ...one, quantity: held.quantity, amountCents: cents(held, one) }]
  })
}

const isSame = (row: Received, one: Announced) =>
  row.announcedId === null
    ? row.securityId === one.securityId &&
      absoluteDaysBetween(row.paidOn, one.paidOn) <= SAME_DIVIDEND_DAYS
    : row.announcedId === one.id

function cents(
  { quantity }: { quantity: string },
  { amountPerShare, currency }: Announced,
): number | null {
  if (currency !== 'EUR') return null
  // Under half a cent there is no amount to write.
  return Number(valueInCents(quantity, amountPerShare)) || null
}
