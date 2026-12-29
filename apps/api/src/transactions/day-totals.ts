import { sql } from 'drizzle-orm'
import { transactionLinesView } from '#/database/schema'
import type { TransactionFiltersQueryDto } from './dto/transaction.dto'
import { type Executor, filters } from './transaction-filters'

export interface DayTotal {
  /** `YYYY-MM-DD`. */
  readonly date: string
  readonly categoryId: string | null
  /** Left out of averages: a one-off, or a year paid at once. */
  readonly isOneOff: boolean
  /** Signed cents, as `TransactionsService.summary` sums them. */
  readonly amountCents: number
}

/**
 * What the operations matching the filters come to, day by day and category
 * by category: the same lines as `TransactionsService.summary`, so they add
 * up to its figure. A day without any has no row.
 */
export async function dayTotals(
  executor: Executor,
  query: TransactionFiltersQueryDto,
): Promise<DayTotal[]> {
  const lines = transactionLinesView
  return executor
    .select({
      date: lines.bookingDate,
      categoryId: lines.categoryId,
      isOneOff: lines.isOneOff,
      amountCents: sql<number>`sum(${lines.amountCents})::bigint`.mapWith(
        Number,
      ),
    })
    .from(lines)
    .where(await filters(query, lines, executor))
    .groupBy(lines.bookingDate, lines.categoryId, lines.isOneOff)
}
