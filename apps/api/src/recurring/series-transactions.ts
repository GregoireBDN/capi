import { inArray, type SQL, sql } from 'drizzle-orm'
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import * as schema from '#/database/schema'
import { recurringItemsTable, transactionsTable } from '#/database/schema'
import type { RecurringTransaction } from './detect.rules'

type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]
/** The database or an open transaction. */
export type Executor = Db | Tx

const transactionColumns = {
  id: transactionsTable.id,
  // Read with `hasAccount`: an expense paid by a contact (#359) has none and
  // is never part of a series.
  accountId: sql<string>`${transactionsTable.accountId}`.as('account_id'),
  bookingDate: transactionsTable.bookingDate,
  amountCents: transactionsTable.amountCents,
  rawLabel: transactionsTable.rawLabel,
  merchant: transactionsTable.merchant,
  kind: transactionsTable.kind,
  categoryId: transactionsTable.categoryId,
  isOneOff: transactionsTable.isOneOff,
  // An expected charge (#661) is an occurrence of its subscription's series:
  // its merchant key is read with the item (`seriesTransactions`), under
  // the user's key (#839), never in SQL.
  expectedRecurringItemId: transactionsTable.expectedRecurringItemId,
  // So is a bank row joined to its series by hand (#938).
  seriesItemId: transactionsTable.seriesItemId,
}

/**
 * The transactions matching `where`, each expected charge (#661) carrying
 * its subscription's merchant key, read through Drizzle so a key under the
 * user's key (#839) is compared in clear, never as stored.
 */
export async function seriesTransactions(
  executor: Executor,
  where: SQL | undefined,
): Promise<RecurringTransaction[]> {
  const rows = await executor
    .select(transactionColumns)
    .from(transactionsTable)
    .where(where)
  const ids = [
    ...new Set(
      rows.flatMap((row) => {
        const id = row.expectedRecurringItemId ?? row.seriesItemId
        return id ? [id] : []
      }),
    ),
  ]
  const keys = new Map(
    ids.length === 0
      ? []
      : (
          await executor
            .select({
              id: recurringItemsTable.id,
              merchantKey: recurringItemsTable.merchantKey,
            })
            .from(recurringItemsTable)
            .where(inArray(recurringItemsTable.id, ids))
        ).map((item) => [item.id, item.merchantKey]),
  )
  return rows.map(({ expectedRecurringItemId, seriesItemId, ...row }) => {
    const id = expectedRecurringItemId ?? seriesItemId
    return { ...row, expectedMerchantKey: id ? (keys.get(id) ?? null) : null }
  })
}
