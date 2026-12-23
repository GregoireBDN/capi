import type { RecurringTransaction } from './detect-types'

/** Transfers between own accounts and one-offs never make a series. */
export function isEligible(
  transaction: Pick<RecurringTransaction, 'kind' | 'isOneOff' | 'amountCents'>,
): boolean {
  return (
    transaction.kind !== 'transfer' &&
    !transaction.isOneOff &&
    transaction.amountCents !== 0
  )
}
