import { isNotNull, sql } from 'drizzle-orm'
import {
  categoriesTable,
  recurringItemsTable,
  transactionsTable,
} from '#/database/schema'
import { detectRecurring } from './detect.rules'
import {
  advanceFollowed,
  refreshPrepaid,
  removeStale,
  storeDetected,
} from './detection'
import { type Executor, seriesTransactions } from './series-transactions'

/** Rows booked on one of the owner's accounts (#359). */
const hasAccount = isNotNull(transactionsTable.accountId)

/** What a detection run did (`RecurringDetectResultDto` without the count left to review). */
export interface DetectionCounts {
  detectedCount: number
  createdCount: number
  updatedCount: number
  removedCount: number
}

/**
 * One detection run in `tx` (`RecurringService.detect`): the detector over
 * the transactions booked on an account (#359), its series stored, the
 * followed items moved on, the stale suggestions removed and the prepaid
 * items refreshed. Serialized by an advisory lock.
 */
export async function detectIn(
  tx: Executor,
  today: string,
): Promise<DetectionCounts> {
  await tx.execute(
    sql`select pg_advisory_xact_lock(hashtext('recurring_items_detect'))`,
  )
  const [transactions, existing, categories] = await Promise.all([
    seriesTransactions(tx, hasAccount),
    tx.select().from(recurringItemsTable),
    tx
      .select({ id: categoriesTable.id, slug: categoriesTable.slug })
      .from(categoriesTable),
  ])
  const slugs = new Map(categories.map((c) => [c.id, c.slug]))
  const detected = detectRecurring(transactions, today)
  const run = await storeDetected(tx, detected, { existing, slugs })
  const moved = await advanceFollowed(tx, existing, { transactions, detected })
  const removedCount = await removeStale(tx, existing, run.keep)
  await refreshPrepaid(tx, existing, today)
  return {
    detectedCount: detected.length,
    createdCount: run.createdCount,
    updatedCount: run.updatedCount + moved,
    removedCount,
  }
}
