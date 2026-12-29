import { desc, eq, isNotNull } from 'drizzle-orm'
import { foldForMatch } from '#/common/fold-for-match'
import { transactionLinesView, transactionsTable } from '#/database/schema'
import type { TransactionFiltersQueryDto } from './dto/transaction.dto'
import { type Executor, filters } from './transaction-filters'

export interface MerchantTotal {
  readonly name: string
  /** Signed cents, as `TransactionsService.summary` sums them. */
  readonly amountCents: number
  readonly count: number
  /** The one of its first operation read. */
  readonly categoryId: string | null
}

/**
 * The shops the operations matching the filters were made at, in no order. A merchant is under the user's key, so Postgres cannot group by it:
 * the lines are read and added up here. Operations without a merchant are
 * left out.
 */
export async function merchantTotals(
  executor: Executor,
  query: TransactionFiltersQueryDto,
): Promise<MerchantTotal[]> {
  const lines = transactionLinesView
  const rows = await executor
    .select({
      merchant: transactionsTable.merchant,
      amountCents: lines.amountCents,
      categoryId: lines.categoryId,
    })
    .from(lines)
    .innerJoin(transactionsTable, eq(transactionsTable.id, lines.id))
    .where(await filters(query, lines, executor))
  const totals = new Map<string, MerchantTotal>()
  for (const { merchant, amountCents, categoryId } of rows) {
    if (!merchant?.trim()) continue
    const key = foldForMatch(merchant)
    const total = totals.get(key) ?? {
      name: merchant,
      amountCents: 0,
      count: 0,
      categoryId,
    }
    totals.set(key, {
      ...total,
      amountCents: total.amountCents + (amountCents ?? 0),
      count: total.count + 1,
    })
  }
  return [...totals.values()]
}

/** More rows than anyone has shops: the older ones are not worth reading. */
const RECENT_ROWS = 4000

/** Every shop of the latest operations, once each, the latest first. */
export async function recentMerchants(executor: Executor): Promise<string[]> {
  const rows = await executor
    .select({ merchant: transactionsTable.merchant })
    .from(transactionsTable)
    .where(isNotNull(transactionsTable.merchant))
    .orderBy(desc(transactionsTable.bookingDate))
    .limit(RECENT_ROWS)
  const names = new Map<string, string>()
  for (const { merchant } of rows) {
    const key = foldForMatch(merchant ?? '')
    if (key && !names.has(key)) names.set(key, merchant!)
  }
  return [...names.values()]
}
