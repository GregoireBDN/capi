import { and, between, eq, inArray, isNull, ne, or, sql } from 'drizzle-orm'
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import { absoluteDaysBetween, addDays } from '#/common/calendar'
import { MerchantFit, merchantFit } from '#/common/labels/expected-match'
import { MANUAL_MATCH_TOLERANCE_DAYS } from '#/common/match-tolerance'
import type * as schema from '#/database/schema'
import {
  categoriesTable,
  recurringItemsTable,
  transactionsTable,
} from '#/database/schema'
import { labelItems, seriesMerchantKey } from '#/recurring'
import type {
  MergeCandidateDto,
  MergeCandidatesDto,
  MergeOperationDto,
} from './transaction-merge.dto'

/**
 * The bank rows an expected charge (« Prévu ») left by an import may be:
 * proposed to the owner, never merged alone. Never logs labels or amounts.
 */

type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]
export type Executor = Db | Tx

const t = transactionsTable

const OPERATION = {
  id: t.id,
  accountId: sql<string>`${t.accountId}`.as('account_id'),
  rawLabel: t.rawLabel,
  merchant: t.merchant,
  bookingDate: t.bookingDate,
  amountCents: t.amountCents,
  categoryId: t.categoryId,
  categoryName: categoriesTable.name,
  categoryColor: categoriesTable.color,
  categoryIcon: categoriesTable.icon,
}

type Operation = Omit<MergeOperationDto, 'name'> & {
  accountId: string
  merchant: string | null
}

/** An expected charge with its subscription. */
interface Expected extends Operation {
  on: string
  item: { id: string; merchantKey: string; name: string; byAmount: boolean }
}

interface BankRow extends Operation {
  seriesItemId: string | null
}

const toDto = (row: Operation, name: string): MergeOperationDto => ({
  id: row.id,
  name,
  rawLabel: row.rawLabel,
  bookingDate: row.bookingDate,
  amountCents: row.amountCents,
  categoryId: row.categoryId,
  categoryName: row.categoryName,
  categoryColor: row.categoryColor,
  categoryIcon: row.categoryIcon,
})

/** The expected charges among `ids`, each with its subscription. */
export async function expectedRows(
  executor: Executor,
  ids: readonly string[],
): Promise<Expected[]> {
  const rows = await executor
    .select({
      ...OPERATION,
      on: sql<string>`${t.expectedOn}`.as('on_day'),
      item: {
        id: recurringItemsTable.id,
        merchantKey: recurringItemsTable.merchantKey,
        name: recurringItemsTable.name,
        byAmount: recurringItemsTable.awaitingBankRow,
      },
    })
    .from(t)
    .innerJoin(
      recurringItemsTable,
      eq(recurringItemsTable.id, t.expectedRecurringItemId),
    )
    .leftJoin(categoriesTable, eq(categoriesTable.id, t.categoryId))
    .where(and(inArray(t.id, [...ids]), eq(t.manual, true)))
  return rows
}

/** Bank rows of one of the charges' account and amount, near its day. */
function bankRows(
  executor: Executor,
  expected: readonly Expected[],
): Promise<BankRow[]> {
  return executor
    .select({ ...OPERATION, seriesItemId: t.seriesItemId })
    .from(t)
    .leftJoin(categoriesTable, eq(categoriesTable.id, t.categoryId))
    .where(
      and(
        eq(t.manual, false),
        ne(t.kind, 'transfer'),
        isNull(t.prepaidItemId),
        // It already replaced a hand entry.
        isNull(t.absorbedManual),
        or(
          ...expected.map((e) =>
            and(
              eq(t.accountId, e.accountId),
              eq(t.amountCents, e.amountCents),
              between(
                t.bookingDate,
                addDays(e.on, -MANUAL_MATCH_TOLERANCE_DAYS),
                addDays(e.on, MANUAL_MATCH_TOLERANCE_DAYS),
              ),
            ),
          ),
        ),
      ),
    )
}

/** Each row's own subscription: joined to it, or named by its label. */
async function ownItems(
  executor: Executor,
  rows: readonly BankRow[],
): Promise<Map<string, string>> {
  const r = recurringItemsTable
  const items = await executor
    .select({
      id: r.id,
      accountId: r.accountId,
      merchantKey: r.merchantKey,
      direction: r.direction,
    })
    .from(r)
    .where(
      and(
        eq(r.status, 'confirmed'),
        inArray(r.accountId, [...new Set(rows.map((row) => row.accountId))]),
      ),
    )
  const own = labelItems(rows, items)
  for (const row of rows)
    if (row.seriesItemId) own.set(row.id, row.seriesItemId)
  return own
}

/** The rows `e` may be, the likeliest first: its merchant, then its day. */
function rank(
  e: Expected,
  rows: readonly BankRow[],
  own: ReadonlyMap<string, string>,
): MergeCandidateDto[] {
  return rows
    .filter((row) => {
      const item = own.get(row.id)
      return (
        row.accountId === e.accountId &&
        row.amountCents === e.amountCents &&
        absoluteDaysBetween(e.on, row.bookingDate) <=
          MANUAL_MATCH_TOLERANCE_DAYS &&
        // Another subscription's charge is not this one's.
        (item === undefined || item === e.item.id)
      )
    })
    .map((row) => {
      const merchantKey = seriesMerchantKey(row.rawLabel, row.amountCents)
      const fit =
        own.get(row.id) === e.item.id
          ? MerchantFit.SAME
          : merchantFit(
              {
                recurringItemId: e.item.id,
                on: e.on,
                merchantKey: e.item.merchantKey,
                name: e.item.name,
              },
              { ...row, merchantKey },
              true,
            )
      return { row, fit: fit ?? MerchantFit.NOBODY }
    })
    .sort(
      (a, b) =>
        a.fit - b.fit ||
        absoluteDaysBetween(e.on, a.row.bookingDate) -
          absoluteDaysBetween(e.on, b.row.bookingDate) ||
        a.row.id.localeCompare(b.row.id),
    )
    .map(({ row, fit }) => ({
      ...toDto(row, row.merchant ?? row.rawLabel),
      sameMerchant: fit !== MerchantFit.NOBODY,
    }))
}

/**
 * For each expected charge among `ids`, itself and the bank rows it may be:
 * same account, same amount, at most 5 days from its day, replacing nothing
 * yet, no transfer, no other subscription's. Other ids are left out.
 */
export async function candidatesOf(
  executor: Executor,
  ids: readonly string[],
): Promise<Map<string, MergeCandidatesDto>> {
  if (ids.length === 0) return new Map()
  const expected = await expectedRows(executor, ids)
  if (expected.length === 0) return new Map()
  const rows = await bankRows(executor, expected)
  const own = rows.length > 0 ? await ownItems(executor, rows) : new Map()
  return new Map(
    expected.map((e) => [
      e.id,
      { expected: toDto(e, e.item.name), candidates: rank(e, rows, own) },
    ]),
  )
}
