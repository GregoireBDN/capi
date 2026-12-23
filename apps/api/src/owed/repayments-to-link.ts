import { and, count, eq, gte, notInArray, sql, type SQL } from 'drizzle-orm'
import { parisToday } from '#/common/calendar'
import { currentTextKeys } from '#/common/encryption/user-text'
import {
  receivableAdvancesTable,
  receivablePaymentsTable,
  receivablesTable,
  repaymentsToLinkTable,
  transactionSplitsTable,
  transactionsTable,
} from '#/database/schema'
import type { Executor } from './owed-store'

/** Days back the review queue looks for repayment transfers. */
export const SUGGESTION_DAYS = 60

/**
 * A bank row linked to nothing yet: no repayment, no share paid ahead, no
 * share or debt of its own, not split. Only such a row can be suggested as a
 * repayment.
 */
export function linkedToNothing(): SQL {
  const t = transactionsTable
  return and(
    sql`not exists (select 1 from ${receivablePaymentsTable} where ${receivablePaymentsTable.transactionId} = ${t.id})`,
    sql`not exists (select 1 from ${receivableAdvancesTable} where ${receivableAdvancesTable.transactionId} = ${t.id})`,
    sql`not exists (select 1 from ${receivablesTable} where ${receivablesTable.transactionId} = ${t.id})`,
    sql`not exists (select 1 from ${transactionSplitsTable} where ${transactionSplitsTable.transactionId} = ${t.id})`,
  )!
}

/** Rows of the last {@link SUGGESTION_DAYS} days, as the suggestions read them. */
export function recentEnough(today: string, days = SUGGESTION_DAYS): SQL {
  return gte(
    transactionsTable.bookingDate,
    sql`(${today}::date - ${days}::int)`,
  )
}

/**
 * Keeps the transfers « À faire » just listed as repayments to link (#1374),
 * in place of the ones kept before, for the reminder's job, which reads no
 * label (#749). Nothing changes when the request cannot read the user's text
 * (a locked session lists none, which says nothing about them).
 */
export async function keepRepaymentsToLink(
  db: Executor,
  transactionIds: string[],
): Promise<void> {
  const keys = currentTextKeys()
  if (keys?.job || (keys?.encrypted && !keys.textKey)) return
  const ids = [...new Set(transactionIds)]
  await db
    .delete(repaymentsToLinkTable)
    .where(
      ids.length > 0
        ? notInArray(repaymentsToLinkTable.transactionId, ids)
        : undefined,
    )
  if (ids.length === 0) return
  await db
    .insert(repaymentsToLinkTable)
    .values(ids.map((transactionId) => ({ transactionId })))
    .onConflictDoNothing()
}

/**
 * How many of the kept transfers are still to link: ids and dates only, so
 * a job may count them for a user whose text is encrypted (#1374). One
 * linked, split or older than the suggestions look since is not counted.
 */
export async function repaymentsToLinkCount(
  db: Executor,
  now: Date = new Date(),
): Promise<number> {
  const [{ value }] = await db
    .select({ value: count() })
    .from(repaymentsToLinkTable)
    .innerJoin(
      transactionsTable,
      eq(transactionsTable.id, repaymentsToLinkTable.transactionId),
    )
    .where(and(linkedToNothing(), recentEnough(parisToday(now))))
  return value
}
