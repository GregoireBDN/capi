import { and, eq, inArray, isNotNull } from 'drizzle-orm'
import { receivablesTable, transactionsTable } from '#/database/schema'
import { madeByCategory } from '#/database/category-share-release'
import type { Tx } from './owed-store'

/**
 * The owner says himself who pays an expense (#1879): from then on its
 * category's sharing leaves it alone. What the category made on it becomes
 * his (as if set by hand), except the shares of `replacing`, taken back for
 * the ones about to be written.
 */
export async function takeOver(
  tx: Tx,
  transactionId: string,
  { replacing = [] }: { replacing?: readonly string[] } = {},
): Promise<void> {
  const mine = eq(receivablesTable.transactionId, transactionId)
  if (replacing.length > 0) {
    await tx
      .delete(receivablesTable)
      .where(
        and(
          mine,
          inArray(receivablesTable.contactId, [...replacing]),
          madeByCategory(),
        ),
      )
  }
  await tx
    .update(receivablesTable)
    .set({ categoryShareId: null, origin: 'manual' })
    .where(and(mine, isNotNull(receivablesTable.categoryShareId)))
  await tx
    .update(transactionsTable)
    .set({ sharingByHand: true })
    .where(eq(transactionsTable.id, transactionId))
}
