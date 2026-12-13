import { ConflictException } from '@nestjs/common'
import { and, eq, inArray, or, sql } from 'drizzle-orm'
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import type * as schema from '#/database/schema'
import {
  receivablePaymentsTable,
  receivablesTable,
  sharedClaimsTable,
} from '#/database/schema'
import {
  SETTLED_SHARE_MESSAGE,
  SHARED_SHARE_MESSAGE,
} from '#/common/share-messages'

type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]
type Executor = Db | Tx

/**
 * A share with repayments, or one let go, is never removed implicitly
 * (#438): removing it would unlink its repayments, whose money would then
 * count as income (or, for `i_owe`, as spending) without a word. The owner
 * unlinks the repayments, or claims the share again, first.
 *
 * Throws 409 when one of the receivables on `transactionIds` (any
 * direction) is repaid, even partly, or let go. The database refuses the
 * repaid case too (`receivable_payments.receivable_id` `ON DELETE
 * RESTRICT`).
 */
export async function assertNoSettledShare(
  executor: Executor,
  transactionIds: string[],
): Promise<void> {
  if (transactionIds.length === 0) return
  const [settled] = await executor
    .select({ id: receivablesTable.id })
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
    .limit(1)
  if (settled) throw new ConflictException(SETTLED_SHARE_MESSAGE)
  // The side of a claim a linked person noted as owed by the owner (#561):
  // disputed, never removed (the database refuses it too).
  const [owed] = await executor
    .select({ id: receivablesTable.id })
    .from(receivablesTable)
    .innerJoin(
      sharedClaimsTable,
      and(
        eq(sharedClaimsTable.toReceivableId, receivablesTable.id),
        eq(sharedClaimsTable.notedBy, 'creditor'),
      ),
    )
    .where(inArray(receivablesTable.transactionId, transactionIds))
    .limit(1)
  if (owed) throw new ConflictException(SHARED_SHARE_MESSAGE)
}
