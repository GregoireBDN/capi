import { and, inArray, isNotNull, sql } from 'drizzle-orm'
import {
  recurringItemsTable,
  seriesRowsTable,
  transactionsTable,
} from '#/database/schema'
import type { RecurringDirection } from '#/database/schema/domain-enums'
import { isEligible } from './eligible'
import {
  type Occurrence,
  type RecurringTransaction,
  seriesKey,
  seriesMerchantKey,
} from './detect.rules'
import { type Executor, seriesTransactions } from './series-transactions'

/**
 * The item each transaction's label names, kept for the jobs (#1376). A job
 * reads no bank label of a user whose texts are under their key (#749), so
 * it cannot tell a subscription's rows from the day-to-day spending, nor a
 * series' price history. Every write that makes or moves a series (a
 * detection run, so every import; a follow or a plan by hand) keeps the
 * answer in `series_rows`, ids only. Never logs labels or amounts.
 */

const INSERT_BATCH = 1_000

/** The fields of a transaction its label's item is told from. */
type LabelledRow = Pick<
  RecurringTransaction,
  'id' | 'accountId' | 'amountCents' | 'rawLabel'
>

/** What a series is keyed by. */
interface KeyedItem {
  id: string
  accountId: string
  merchantKey: string
  direction: RecurringDirection
}

/**
 * The item each row's own label names, by row id: its account, its label's
 * merchant key and its direction (`seriesKey`), as the forecast matches
 * them. A link by hand (#938) or an expected charge's (#661) is not a
 * label's: those are columns of the row, read beside.
 */
export function labelItems(
  rows: readonly LabelledRow[],
  items: readonly KeyedItem[],
): Map<string, string> {
  const byKey = new Map(
    items.map((item) => [
      seriesKey(item.accountId, item.merchantKey, item.direction),
      item.id,
    ]),
  )
  const named = new Map<string, string>()
  for (const row of rows) {
    if (row.amountCents === 0) continue
    const merchantKey = seriesMerchantKey(row.rawLabel, row.amountCents)
    if (!merchantKey) continue
    const itemId = byKey.get(
      seriesKey(
        row.accountId,
        merchantKey,
        row.amountCents < 0 ? 'debit' : 'credit',
      ),
    )
    if (itemId) named.set(row.id, itemId)
  }
  return named
}

/**
 * Keeps `series_rows` to what the labels say now, in a request that holds
 * the user's key: the rows no longer named are dropped, the new ones added.
 * `transactions` are those booked on an account, when the caller read them
 * already. Returns how many rows changed.
 */
export async function keepSeriesRows(
  tx: Executor,
  transactions?: readonly LabelledRow[],
): Promise<number> {
  const s = seriesRowsTable
  const [rows, items, kept] = await Promise.all([
    transactions ??
      seriesTransactions(tx, isNotNull(transactionsTable.accountId)),
    tx
      .select({
        id: recurringItemsTable.id,
        accountId: recurringItemsTable.accountId,
        merchantKey: recurringItemsTable.merchantKey,
        direction: recurringItemsTable.direction,
      })
      .from(recurringItemsTable),
    tx
      .select({ id: s.id, transactionId: s.transactionId, itemId: s.itemId })
      .from(s),
  ])
  const named = labelItems(rows, items)
  const gone = kept
    .filter((row) => named.get(row.transactionId) !== row.itemId)
    .map((row) => row.id)
  const same = new Set(
    kept
      .filter((row) => named.get(row.transactionId) === row.itemId)
      .map((row) => row.transactionId),
  )
  const added = [...named]
    .filter(([transactionId]) => !same.has(transactionId))
    .map(([transactionId, itemId]) => ({ transactionId, itemId }))
  for (let i = 0; i < gone.length; i += INSERT_BATCH) {
    await tx.delete(s).where(inArray(s.id, gone.slice(i, i + INSERT_BATCH)))
  }
  for (let i = 0; i < added.length; i += INSERT_BATCH) {
    await addRows(tx, added.slice(i, i + INSERT_BATCH))
  }
  return gone.length + added.length
}

/**
 * Adds `rows`, but those whose transaction was deleted since it was read, or
 * that another request just kept (#1748).
 */
async function addRows(
  tx: Executor,
  rows: readonly { transactionId: string; itemId: string }[],
): Promise<void> {
  const t = transactionsTable
  const found = await tx
    .select({ id: t.id })
    .from(t)
    .where(
      inArray(
        t.id,
        rows.map((row) => row.transactionId),
      ),
    )
    .for('key share')
  const there = new Set(found.map((row) => row.id))
  const kept = rows.filter((row) => there.has(row.transactionId))
  if (kept.length === 0) return
  await tx.insert(seriesRowsTable).values(kept).onConflictDoNothing()
}

/**
 * The item a row's label names, as last kept, for a select a job runs
 * over `relation` (the transactions or their lines): null when none, or
 * when the row left its item's account since.
 */
export function keptItemId(relation: 'transactions' | 'transaction_lines') {
  const row = sql.raw(`"${relation}"`)
  return sql<string | null>`(
    select kept.item_id from series_rows kept
      join recurring_items item on item.id = kept.item_id
    where kept.transaction_id = ${row}.id
      and item.account_id = ${row}.account_id)`
}

/**
 * Each item's occurrences without a label read, oldest first, for a job:
 * an expected charge's item (#661), else the one joined by hand (#938),
 * else the one its label was last kept to name; of the item's account and
 * direction, never a transfer nor a one-off (`groupTransactions`). Only the
 * items with a row kept or joined by hand: for the others nothing was kept
 * yet, and their stored snapshot stands.
 */
export async function keptOccurrences(
  executor: Executor,
  items: readonly Pick<KeyedItem, 'id' | 'accountId' | 'direction'>[],
): Promise<Map<string, Occurrence[]>> {
  const groups = new Map<string, Occurrence[]>()
  if (items.length === 0) return groups
  const t = transactionsTable
  const rows = await executor
    .select({
      id: t.id,
      accountId: sql<string>`${t.accountId}`,
      bookingDate: t.bookingDate,
      amountCents: t.amountCents,
      kind: t.kind,
      categoryId: t.categoryId,
      isOneOff: t.isOneOff,
      expectedItemId: t.expectedRecurringItemId,
      seriesItemId: t.seriesItemId,
      keptItemId: keptItemId('transactions'),
    })
    .from(t)
    .where(
      and(
        inArray(t.accountId, [...new Set(items.map((item) => item.accountId))]),
        sql`(${t.expectedRecurringItemId} is not null or ${t.seriesItemId} is not null or exists (
          select 1 from series_rows kept where kept.transaction_id = ${t.id}))`,
      ),
    )
  const byId = new Map(items.map((item) => [item.id, item]))
  const known = new Set<string>()
  for (const row of rows) {
    const itemId = row.expectedItemId ?? row.seriesItemId ?? row.keptItemId
    const item = itemId ? byId.get(itemId) : undefined
    if (!item || item.accountId !== row.accountId) continue
    if (row.expectedItemId === null) known.add(item.id)
    const direction = row.amountCents < 0 ? 'debit' : 'credit'
    if (direction !== item.direction || !isEligible(row)) continue
    const occurrences = groups.get(item.id) ?? []
    occurrences.push({
      transactionId: row.id,
      date: row.bookingDate,
      amountCents: Math.abs(row.amountCents),
      merchant: null,
      categoryId: row.categoryId,
    })
    groups.set(item.id, occurrences)
  }
  for (const [id, occurrences] of groups) {
    if (!known.has(id)) {
      groups.delete(id)
      continue
    }
    occurrences.sort(
      (a, b) =>
        a.date.localeCompare(b.date) ||
        a.transactionId.localeCompare(b.transactionId),
    )
  }
  return groups
}
