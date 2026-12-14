import { and, inArray, isNotNull, or, type SQLWrapper, sql } from 'drizzle-orm'
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import type * as schema from '#/database/schema'
import {
  receivableOffsetsTable,
  receivablePaymentsTable,
  receivablesTable,
} from '#/database/schema'

type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]
type Executor = Db | Tx

/**
 * Which of `transactionIds` carry a share repaid (even partly, an offset
 * too) or let go (#438): an expected occurrence the statement lacks (#661,
 * #967) is kept rather than dropped with such a share on it.
 */
export async function withSettledShares(
  executor: Executor,
  transactionIds: string[],
): Promise<Set<string>> {
  if (transactionIds.length === 0) return new Set()
  const rows = await executor
    .selectDistinct({ id: receivablesTable.transactionId })
    .from(receivablesTable)
    .where(
      and(
        inArray(receivablesTable.transactionId, transactionIds),
        or(
          sql`${receivablesTable.forgivenCents} > 0`,
          sql`exists (select 1 from ${receivablePaymentsTable} where ${receivablePaymentsTable.receivableId} = ${receivablesTable.id})`,
        ),
      ),
    )
  return new Set(rows.map((row) => row.id))
}

/**
 * Deletes the repayments linked to the receivables on the transactions
 * `transactionIds` selects (a subquery), for
 * the deliberate wholesale deletes that remove them with their expense:
 * undoing an import (#371, counted in its warning) and deleting an account
 * (#297), with the offsets touching them, both sides (#484). Every other
 * path is refused by the database
 * (`ON DELETE RESTRICT`).
 */
export async function deletePaymentsOfShares(
  executor: Executor,
  transactionIds: SQLWrapper,
): Promise<void> {
  const shares = executor
    .select({ id: receivablesTable.id })
    .from(receivablesTable)
    .where(inArray(receivablesTable.transactionId, transactionIds))
  // An offset touching one of them is undone whole (#484): the other side
  // is owed again, as before the offset.
  await executor.delete(receivableOffsetsTable).where(
    inArray(
      receivableOffsetsTable.id,
      executor
        .select({ id: receivablePaymentsTable.offsetId })
        .from(receivablePaymentsTable)
        .where(
          and(
            isNotNull(receivablePaymentsTable.offsetId),
            inArray(receivablePaymentsTable.receivableId, shares),
          ),
        ),
    ),
  )
  await executor
    .delete(receivablePaymentsTable)
    .where(inArray(receivablePaymentsTable.receivableId, shares))
}
