import { and, asc, count, eq, gte, inArray, lte, sql } from 'drizzle-orm'
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import { monthEnd, shiftMonth } from '#/common/calendar'
import type * as schema from '#/database/schema'
import {
  bankAmountCents,
  bankBookingDate,
  categoriesTable,
  recurringItemsTable,
  transactionLinesView,
  transactionsTable,
} from '#/database/schema'
import { labelColumns, withShownLabel } from '#/transactions'
import { REPORT_ONE_OFFS } from './dto/month-close.dto'
import { storedContinuityGaps, type StoredRow } from './stored-continuity'

type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]
/** The database or an open transaction. */
type Executor = Db | Tx

/** Income and expense sums per category of `month` and the month before. */
export async function categoryTotals(month: string, executor: Executor) {
  // Lines: a split transaction counts in each of its categories.
  const t = transactionLinesView
  const c = categoriesTable
  const bucket = sql<string>`to_char(${t.bookingDate}, 'YYYY-MM')`
  return executor
    .select({
      month: bucket,
      categoryId: t.categoryId,
      kind: sql<'income' | 'expense'>`${t.kind}`,
      name: c.name,
      color: c.color,
      icon: c.icon,
      totalCents: sql<number>`sum(${t.amountCents})::bigint`.mapWith(Number),
    })
    .from(t)
    .leftJoin(c, eq(c.id, t.categoryId))
    .where(
      and(
        inArray(t.kind, ['income', 'expense']),
        gte(t.bookingDate, `${shiftMonth(month, -1)}-01`),
        lte(t.bookingDate, monthEnd(month)),
      ),
    )
    .groupBy(bucket, t.categoryId, t.kind, c.name, c.color, c.icon)
}

export async function oneOffsOf(month: string, executor: Executor) {
  const t = transactionsTable
  const c = categoriesTable
  const rows = await executor
    .select({
      transactionId: t.id,
      date: t.bookingDate,
      ...labelColumns,
      amountCents: t.amountCents,
      categoryName: c.name,
    })
    .from(t)
    .leftJoin(c, eq(c.id, t.categoryId))
    .where(
      and(
        eq(t.isOneOff, true),
        inArray(t.kind, ['income', 'expense']),
        gte(t.bookingDate, `${month}-01`),
        lte(t.bookingDate, monthEnd(month)),
      ),
    )
    .orderBy(sql`abs(${t.amountCents}) desc`, asc(t.bookingDate), asc(t.id))
    .limit(REPORT_ONE_OFFS)
  return rows.map(withShownLabel)
}

export async function reviewCount(
  start: string,
  end: string,
  executor: Executor,
): Promise<number> {
  const t = transactionsTable
  const [{ value }] = await executor
    .select({ value: count() })
    .from(t)
    .where(
      and(
        eq(t.needsReview, true),
        gte(t.bookingDate, start),
        lte(t.bookingDate, end),
      ),
    )
  return value
}

export async function suggestedCount(executor: Executor): Promise<number> {
  const [{ value }] = await executor
    .select({ value: count() })
    .from(recurringItemsTable)
    .where(eq(recurringItemsTable.status, 'suggested'))
  return value
}

/**
 * Running-balance gaps of the month on the cash accounts, from the stored
 * bank rows (manual expenses left out); the month before gives the opening
 * balance.
 */
export async function continuityGaps(
  accounts: { id: string; name: string }[],
  month: string,
  executor: Executor,
) {
  if (accounts.length === 0) return []
  const t = transactionsTable
  const rows = await executor
    .select({
      // Filtered on the owner's accounts: never null.
      accountId: sql<string>`${t.accountId}`.as('account_id'),
      // Bank values: a row corrected by hand (#74) keeps the bank's chain.
      bookingDate: bankBookingDate,
      amountCents: bankAmountCents,
      balanceAfterCents: t.balanceAfterCents,
    })
    .from(t)
    .where(
      and(
        inArray(
          t.accountId,
          accounts.map((account) => account.id),
        ),
        eq(t.manual, false),
        gte(bankBookingDate, `${shiftMonth(month, -1)}-01`),
        lte(bankBookingDate, monthEnd(month)),
      ),
    )
    .orderBy(asc(bankBookingDate), asc(t.id))
  const byAccount = new Map<string, StoredRow[]>()
  for (const row of rows) {
    const list = byAccount.get(row.accountId) ?? []
    list.push(row)
    byAccount.set(row.accountId, list)
  }
  return accounts.flatMap((account) =>
    storedContinuityGaps(byAccount.get(account.id) ?? [], `${month}-01`).map(
      (gap) => ({ accountId: account.id, accountName: account.name, ...gap }),
    ),
  )
}
