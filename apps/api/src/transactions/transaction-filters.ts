import { BadRequestException } from '@nestjs/common'
import {
  and,
  eq,
  gte,
  inArray,
  isNotNull,
  isNull,
  lt,
  lte,
  or,
  type SQL,
  sql,
} from 'drizzle-orm'
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import { currentTextKeys, TextLockedError } from '#/common/encryption/user-text'
import {
  categoriesTable,
  receivableAdvancesTable,
  receivablePaymentsTable,
  transactionLinesView,
  transactionSplitsTable,
  transactionsTable,
} from '#/database/schema'
import { type TransactionFiltersQueryDto } from './dto/transaction.dto'
import * as schema from '#/database/schema'

type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]
/** The database or an open transaction. */
export type Executor = Db | Tx

/**
 * First day of a `YYYY-MM` month and first day of the next one, as calendar
 * date strings: plain arithmetic, no `Date`, so no time zone can shift them.
 */
export function monthBounds(month: string): { start: string; next: string } {
  const [year, monthNumber] = month.split('-').map(Number)
  const nextYear = monthNumber === 12 ? year + 1 : year
  const nextMonth = monthNumber === 12 ? 1 : monthNumber + 1
  const pad = (value: number, length: number) =>
    String(value).padStart(length, '0')
  return {
    start: `${month}-01`,
    next: `${pad(nextYear, 4)}-${pad(nextMonth, 2)}-01`,
  }
}

/** Case and accents out, so « superette » finds « Supérette » (#1640). */
const folded = (text: string) =>
  text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

/**
 * Whether a label or merchant contains the searched text, already folded:
 * `%` and `_` are plain characters.
 */
function labelContains(text: string | null, needle: string): boolean {
  return text !== null && folded(text).includes(needle)
}

/** The rows filtered: the transactions, or their lines. */
export type FilterSource =
  | typeof schema.transactionsTable
  | typeof transactionLinesView

/** Refuses contradictory combinations of filters. */
function assertCombinable(query: TransactionFiltersQueryDto) {
  if (query.categoryId !== undefined && query.uncategorized !== undefined) {
    throw new BadRequestException(
      'categoryId and uncategorized cannot be combined',
    )
  }
  if (
    query.month !== undefined &&
    (query.from !== undefined || query.to !== undefined)
  ) {
    throw new BadRequestException('month cannot be combined with from or to')
  }
}

/** On the transactions, its own category or one of its split parts'. */
function categoryCondition(source: FilterSource, categoryId: string) {
  const ownCategory = eq(source.categoryId, categoryId)
  return source === transactionLinesView
    ? ownCategory
    : or(
        ownCategory,
        sql`exists (select 1 from ${transactionSplitsTable} where ${transactionSplitsTable.transactionId} = ${source.id} and ${transactionSplitsTable.categoryId} = ${categoryId})`,
      )
}

/** The lines view has no counterpart: the transaction table does. */
function counterpartCondition(source: FilterSource, accountId: string) {
  const table = transactionsTable
  const linked = eq(table.counterpartAccountId, accountId)
  return source === transactionLinesView
    ? sql`${source.id} in (select ${table.id} from ${table} where ${linked})`
    : linked
}

/**
 * The refunds (#1834): money in whose line counts in an expense category,
 * or that a person paid back (#359), or that an older account keeps in its
 * category « Remboursements ». A split one matches by any of its parts; a
 * plain income never does.
 */
function refundCondition(source: FilterSource, wanted: boolean) {
  const line = transactionLinesView
  const linked = (table: LinkedTable) =>
    sql`exists (select 1 from ${table} where ${table.transactionId} = ${line.id} and ${table.splitId} is not distinct from ${line.splitId})`
  const filed = sql`${line.categoryId} in (select ${categoriesTable.id} from ${categoriesTable} where ${categoriesTable.slug} = 'refunds')`
  const refund = sql`(${line.grossAmountCents} > 0 and (${line.kind} = 'expense' or ${filed} or ${linked(receivablePaymentsTable)} or ${linked(receivableAdvancesTable)}))`
  const matches =
    source === line
      ? refund
      : sql`${source.id} in (select ${line.id} from ${line} where ${refund})`
  return wanted ? matches : sql`not (${matches})`
}
type LinkedTable =
  | typeof receivablePaymentsTable
  | typeof receivableAdvancesTable

/** The conditions on plain columns: flags, account, kind, dates. */
function columnConditions(
  query: TransactionFiltersQueryDto,
  source: FilterSource,
): (SQL | undefined)[] {
  const t = source
  const when = <T>(value: T | undefined, condition: (v: T) => SQL) =>
    value === undefined ? undefined : condition(value)
  const month = query.month === undefined ? undefined : monthBounds(query.month)
  return [
    when(query.ids, (ids) => inArray(t.id, ids)),
    when(query.needsReview, (v) => eq(t.needsReview, v)),
    when(query.isOneOff, (v) => eq(t.isOneOff, v)),
    when(query.accountId, (v) => eq(t.accountId, v)),
    when(query.categoryId, (v) => categoryCondition(source, v)!),
    when(query.counterpartAccountId, (v) => counterpartCondition(source, v)),
    when(query.uncategorized, (v) =>
      v ? isNull(t.categoryId) : isNotNull(t.categoryId),
    ),
    when(query.kind, (v) => eq(t.kind, v)),
    when(query.refund, (v) => refundCondition(source, v)),
    when(query.from, (v) => gte(t.bookingDate, v)),
    when(query.to, (v) => lte(t.bookingDate, v)),
    when(query.minAmountCents, (v) => sql`abs(${t.amountCents}) >= ${v}`),
    when(query.maxAmountCents, (v) => sql`abs(${t.amountCents}) <= ${v}`),
    when(month, (m) => gte(t.bookingDate, m.start)),
    when(month, (m) => lt(t.bookingDate, m.next)),
  ]
}

/**
 * WHERE clause of the filters; rejects contradictory combinations. On the
 * transactions, a category matches the transaction's own or one of its
 * split parts; on the lines (`transactionLinesView`), the line's.
 */
export async function filters(
  query: TransactionFiltersQueryDto,
  source: FilterSource,
  executor: Executor,
): Promise<SQL | undefined> {
  assertCombinable(query)
  const conditions = columnConditions(query, source).filter(
    (condition): condition is SQL =>
      condition !== undefined && condition !== null,
  )
  if (query.q) {
    const ids = await searchLabels(query, executor)
    conditions.push(
      ids.length === 0
        ? sql`false`
        : sql`${source.id} = any(${`{${ids.join(',')}}`}::uuid[])`,
    )
  }
  return conditions.length > 0 ? and(...conditions) : undefined
}

/**
 * Ids of the transactions whose label or merchant contains `query.q`
 * (#747): the labels are under the user's key, so Postgres cannot search
 * them. The other filters narrow the rows read; each is decrypted in the
 * API and searched there. A request of a moved user without the key
 * cannot search (423), rather than find nothing.
 */
async function searchLabels(
  query: TransactionFiltersQueryDto,
  executor: Executor,
): Promise<string[]> {
  const keys = currentTextKeys()
  if (keys?.encrypted && !keys.textKey) throw new TextLockedError()
  const needle = folded(query.q!)
  const rows = await executor
    .select({
      id: transactionsTable.id,
      rawLabel: transactionsTable.rawLabel,
      merchant: transactionsTable.merchant,
    })
    .from(transactionsTable)
    .where(
      await filters({ ...query, q: undefined }, transactionsTable, executor),
    )
  return rows
    .filter(
      (row) =>
        labelContains(row.rawLabel, needle) ||
        labelContains(row.merchant, needle),
    )
    .map((row) => row.id)
}
