import { and, eq, ne, or, type SQL } from 'drizzle-orm'
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import type * as schema from '#/database/schema'
import { textIndexFor } from '#/common/encryption/user-text'
import { expectedNameCopies } from '#/database/name-copies'
import { encryptedColumnName } from '#/database/schema/encrypted'
import { seriesMerchantKey } from './detect.rules'
import { recurringItemsTable } from './recurring.schema'
import { transactionsTable } from '#/database/schema'

type PgDatabaseLike = PostgresJsDatabase<typeof schema>

/**
 * A subscription's merchant and name under the user's key (#839). The
 * merchant is found through its keyed hash (`merchant_key_index`), never
 * compared in SQL; the name carries copies for the expected charges (#661),
 * whose job runs without the key.
 */

const MERCHANT_KEY_COLUMN = encryptedColumnName(
  'recurring_items',
  'merchant_key',
)

/** The merchant key and its keyed hash, to write together. */
export function merchantKeyColumns(merchantKey: string) {
  return {
    merchantKey,
    merchantKeyIndex: textIndexFor(MERCHANT_KEY_COLUMN, merchantKey),
  }
}

/** Items of this merchant key: by its keyed hash, or the clear key. */
export function merchantKeyIs(merchantKey: string): SQL {
  const clear = eq(recurringItemsTable.merchantKey, merchantKey)
  const index = textIndexFor(MERCHANT_KEY_COLUMN, merchantKey)
  return index
    ? or(eq(recurringItemsTable.merchantKeyIndex, index), clear)!
    : clear
}

/** A name to write, with its copies. */
export function nameColumns(name: string) {
  return { name, ...expectedNameCopies(name) }
}

/** Sorts by name then id, as the screens list items (names are encrypted). */
export function byName<T extends { name: string; id: string }>(
  a: T,
  b: T,
): number {
  return a.name.localeCompare(b.name, 'fr') || a.id.localeCompare(b.id)
}

/**
 * A subscription added by hand (#914) takes the merchant of its first bank
 * row: the row's series key, so its next rows belong to it. Left awaiting
 * (still matched by amount) when the label has no merchant, or when another
 * item of the account already holds that key. Returns whether it took it.
 */
export async function adoptBankRowKey(
  executor: {
    select: PgDatabaseLike['select']
    update: PgDatabaseLike['update']
  },
  itemId: string,
  rawLabel: string,
  amountCents: number,
): Promise<boolean> {
  const key = seriesMerchantKey(rawLabel, amountCents)?.slice(0, 255)
  if (!key) return false
  const [item] = await executor
    .select({ accountId: recurringItemsTable.accountId })
    .from(recurringItemsTable)
    .where(
      and(
        eq(recurringItemsTable.id, itemId),
        eq(recurringItemsTable.awaitingBankRow, true),
      ),
    )
  if (!item) return false
  const [clash] = await executor
    .select({ id: recurringItemsTable.id })
    .from(recurringItemsTable)
    .where(
      and(
        eq(recurringItemsTable.accountId, item.accountId),
        merchantKeyIs(key),
        eq(recurringItemsTable.direction, 'debit'),
        ne(recurringItemsTable.id, itemId),
      ),
    )
  if (clash) return false
  await executor
    .update(recurringItemsTable)
    .set({ ...merchantKeyColumns(key), awaitingBankRow: false })
    .where(eq(recurringItemsTable.id, itemId))
  return true
}

/**
 * The bank row that replaced an expected charge is an occurrence of its
 * subscription, however the bank worded it (#1522): a row whose series key
 * is not the item's joins its series (`series_item_id`, as a row joined by
 * hand, #938), so the item's dates, amounts and shares count it.
 */
export async function joinExpectedSeries(
  executor: {
    select: PgDatabaseLike['select']
    update: PgDatabaseLike['update']
  },
  itemId: string,
  row: { id: string; rawLabel: string; amountCents: number },
): Promise<void> {
  const [item] = await executor
    .select({
      accountId: recurringItemsTable.accountId,
      merchantKey: recurringItemsTable.merchantKey,
    })
    .from(recurringItemsTable)
    .where(eq(recurringItemsTable.id, itemId))
  const key = seriesMerchantKey(row.rawLabel, row.amountCents)?.slice(0, 255)
  if (!item || key === item.merchantKey) return
  await executor
    .update(transactionsTable)
    .set({ seriesItemId: itemId })
    .where(
      and(
        eq(transactionsTable.id, row.id),
        eq(transactionsTable.accountId, item.accountId),
        eq(transactionsTable.manual, false),
      ),
    )
}
