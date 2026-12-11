import { eq } from 'drizzle-orm'
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import { dayOfMonth } from '#/common/calendar'
import * as schema from '#/database/schema'
import {
  envelopeMovementsTable,
  receivablePaymentsTable,
  receivablesTable,
  transactionSplitsTable,
  transactionsTable,
} from '#/database/schema'
import type {
  RecurringItemDto,
  UnfollowedLookAlikeDto,
} from './dto/recurring.dto'

type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

/**
 * How far from a subscription's usual day of the month a charge of its very
 * amount still looks like it (#938), in days.
 */
export const LOOK_ALIKE_DAYS = 5

/** Days between two days of the month, across the month's end (31 → 2: 2). */
export function dayDistance(a: number, b: number): number {
  const d = Math.abs(a - b)
  return Math.min(d, 31 - d)
}

/**
 * The followed monthly subscription an unfollowed charge probably is
 * (#938): same account, same price (the owner's amount when set, else its
 * latest charge), charged within `LOOK_ALIKE_DAYS` of its usual day; the
 * closest day first, then the name. Null when none.
 */
export function lookAlike(
  charge: { accountId: string; amountCents: number; bookingDate: string },
  followed: readonly RecurringItemDto[],
): UnfollowedLookAlikeDto | null {
  const day = dayOfMonth(charge.bookingDate)
  let best: (UnfollowedLookAlikeDto & { distance: number }) | null = null
  for (const item of followed) {
    if (item.accountId !== charge.accountId) continue
    if (item.status !== 'confirmed' || item.direction !== 'debit') continue
    if (item.termMonths !== null || item.ended) continue
    if (item.cadence !== 'monthly') continue
    const price = item.amountOverrideCents ?? item.latestAmountCents
    if (price !== charge.amountCents) continue
    const usual = dayOfMonth(item.nextExpectedDate ?? item.lastSeenDate)
    const distance = dayDistance(day, usual)
    if (distance > LOOK_ALIKE_DAYS) continue
    if (
      best &&
      (best.distance < distance ||
        (best.distance === distance && best.name.localeCompare(item.name) <= 0))
    ) {
      continue
    }
    best = {
      id: item.id,
      name: item.name,
      amountCents: price,
      day: usual,
      categoryColor: item.categoryColor,
      distance,
    }
  }
  if (!best) return null
  const { distance: _distance, ...found } = best
  return found
}

/**
 * Replaces an expected charge (« Prévu ») by the bank row of its
 * occurrence, as an import does (`imports.service` commit): what is owed on
 * it, its repayments and its envelope movements move to the row, its split
 * too when the amount is the same; then it is deleted.
 */
export async function moveManualOnto(
  tx: Tx,
  manual: { id: string; amountCents: number },
  row: { id: string; amountCents: number },
): Promise<void> {
  if (manual.amountCents === row.amountCents) {
    await tx
      .update(transactionSplitsTable)
      .set({ transactionId: row.id })
      .where(eq(transactionSplitsTable.transactionId, manual.id))
  }
  await tx
    .update(receivablesTable)
    .set({ transactionId: row.id })
    .where(eq(receivablesTable.transactionId, manual.id))
  await tx
    .update(receivablePaymentsTable)
    .set({ transactionId: row.id })
    .where(eq(receivablePaymentsTable.transactionId, manual.id))
  await tx
    .update(envelopeMovementsTable)
    .set({ transactionId: row.id })
    .where(eq(envelopeMovementsTable.transactionId, manual.id))
  await tx.delete(transactionsTable).where(eq(transactionsTable.id, manual.id))
}
