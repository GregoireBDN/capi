import { BadRequestException } from '@nestjs/common'
import { and, eq, inArray, isNotNull, not, type SQL, sql } from 'drizzle-orm'
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import type * as schema from '#/database/schema'
import { receivablePaymentsTable, receivablesTable } from '#/database/schema'

type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]
type Executor = Db | Tx

/**
 * A share its category made by itself (#1879) that nobody changed, repaid
 * or let go: the only ones Capi takes back and makes again when the expense
 * changes, so sharing a category never blocks an edit.
 */
export const madeByCategory = (): SQL =>
  and(
    isNotNull(receivablesTable.categoryShareId),
    eq(receivablesTable.forgivenCents, 0),
    sql`not exists (select 1 from ${receivablePaymentsTable} where ${receivablePaymentsTable.receivableId} = ${receivablesTable.id})`,
  )!

/** Every other share: set by hand, by a subscription, or already settled. */
export const notMadeByCategory = (): SQL => not(madeByCategory())

/**
 * Takes back the shares the categories made on these transactions, before a
 * write they would refuse (a split, a new amount). `AfterFilingHooks` makes
 * those of the expense as it became. With `unlessLike`, the row that takes
 * their place (a bank row for its manual entry), only when its amount or
 * its category is another: else they follow it.
 */
export async function releaseCategoryShares(
  executor: Executor,
  transactionIds: string[],
  { unlessLike }: { unlessLike?: string } = {},
): Promise<void> {
  if (transactionIds.length === 0) return
  const other =
    unlessLike === undefined
      ? undefined
      : sql`not exists (select 1 from transactions mine join transactions its on its.id = ${unlessLike} where mine.id = ${receivablesTable.transactionId} and mine.amount_cents = its.amount_cents and mine.category_id is not distinct from its.category_id)`
  await executor
    .delete(receivablesTable)
    .where(
      and(
        inArray(receivablesTable.transactionId, transactionIds),
        madeByCategory(),
        other,
      ),
    )
}

/**
 * « Juste pour moi » (#1879): what the category made goes; an expense
 * shared by hand, by its subscription or already repaid is refused, its
 * shares are removed first.
 */
export async function keepForMe(
  executor: Executor,
  transactionIds: string[],
): Promise<void> {
  await releaseCategoryShares(executor, transactionIds)
  const [shared] = await executor
    .select({ id: receivablesTable.id })
    .from(receivablesTable)
    .where(
      and(
        inArray(receivablesTable.transactionId, transactionIds),
        eq(receivablesTable.direction, 'owed_to_me'),
      ),
    )
    .limit(1)
  if (shared) {
    throw new BadRequestException(
      'The expense is shared: remove its shares first',
    )
  }
}
