import type { RecurringCadence } from '#/database/schema/domain-enums'
import { addDays } from '#/common/calendar'
import { CADENCE_SPECS } from './detect'

/**
 * A subscription's plan (#914): added by hand before its first charge, or
 * changed from a day (`starts_on`), with a credit left with the provider
 * (`credit_cents`) that lowers the next charges. Pure functions only: no
 * I/O, no logging (amounts are private).
 */

/**
 * Whether the plan's first charge is still to come: a first charge
 * (`startsOn`) set and no charge booked from it on (within the cadence's
 * tolerance, a bank books a day or two early). Then the next charge is
 * `startsOn`, whatever the series before it says.
 */
export function planPending(
  startsOn: string | null,
  cadence: RecurringCadence,
  lastChargeOn: string | null,
): boolean {
  if (startsOn === null) return false
  if (lastChargeOn === null) return true
  return lastChargeOn < addDays(startsOn, -CADENCE_SPECS[cadence].toleranceDays)
}

/**
 * One charge of `amountCents` lowered by the credit left: what is charged
 * and what is left of the credit (both non-negative integer cents).
 */
export function applyCredit(
  amountCents: number,
  creditCents: number,
): { chargedCents: number; creditLeftCents: number } {
  const used = Math.min(Math.max(creditCents, 0), Math.max(amountCents, 0))
  return {
    chargedCents: amountCents - used,
    creditLeftCents: Math.max(creditCents, 0) - used,
  }
}
