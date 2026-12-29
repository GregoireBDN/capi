import { desc, eq, sql } from 'drizzle-orm'
import { categoriesTable, transactionLinesView } from '#/database/schema'
import type { TransactionFiltersQueryDto } from './dto/transaction.dto'
import { type Executor, filters } from './transaction-filters'

export interface CategoryTotal {
  readonly categoryId: string
  readonly name: string
  /** Signed cents, as `TransactionsService.summary` sums them. */
  readonly amountCents: number
}

/**
 * The categories the operations matching the filters are filed in, the
 * largest first: the same lines as `TransactionsService.summary`, so they
 * add up to its figure (operations without a category aside).
 */
export async function categoryTotals(
  executor: Executor,
  query: TransactionFiltersQueryDto,
  limit: number,
): Promise<CategoryTotal[]> {
  const lines = transactionLinesView
  const total =
    sql<number>`coalesce(sum(${lines.amountCents}), 0)::bigint`.mapWith(Number)
  return executor
    .select({
      categoryId: categoriesTable.id,
      name: categoriesTable.name,
      amountCents: total,
    })
    .from(lines)
    .innerJoin(categoriesTable, eq(categoriesTable.id, lines.categoryId))
    .where(await filters(query, lines, executor))
    .groupBy(categoriesTable.id, categoriesTable.name)
    .orderBy(desc(sql`abs(${total})`))
    .limit(limit)
}
