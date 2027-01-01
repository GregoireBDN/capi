import { and, desc, eq, isNull, notExists, notInArray } from 'drizzle-orm'
import {
  envelopeMovementsTable,
  receivablesTable,
  recurringItemsTable,
  type SelectRecurringItem,
  transactionsTable,
} from '#/database/schema'
import { normalizeLabel } from '#/common/labels/label'
import {
  INTERMEDIARY_MERCHANT_KEYS,
  intermediaryKey,
} from '#/common/labels/series-key'
import { intermediaryName, seriesKey } from './detect.rules'
import { isEligible } from './eligible'
import { merchantKeyColumns, nameColumns } from './recurring-text'
import { type Executor, seriesTransactions } from './series-transactions'
import { followedPrices } from './split-merged.rules'
import { lockRecurring } from './write-lock'

/**
 * Items made before their merchant was a payment intermediary (#1832:
 * Apple): one item held every charge of the name, whatever was bought. Each
 * keeps the price it follows and leaves the others to series of their own.
 * Runs in a request that holds the user's key: a merchant key is not read
 * in SQL (#839). Never logs labels or amounts.
 */

/** Items whose key is an intermediary's name alone, without a price. */
function mergedItems(
  items: readonly SelectRecurringItem[],
): SelectRecurringItem[] {
  return items.filter(
    (item) =>
      // Added by hand, no bank row yet: its key is its name (#914).
      !item.awaitingBankRow && INTERMEDIARY_MERCHANT_KEYS.has(item.merchantKey),
  )
}

/** The prices an item may keep, the likeliest first. */
async function pricesOf(
  tx: Executor,
  item: SelectRecurringItem,
): Promise<number[]> {
  const t = transactionsTable
  if (item.termMonths !== null) {
    const payments = await tx
      .select({ amountCents: t.amountCents })
      .from(t)
      .where(eq(t.prepaidItemId, item.id))
      .orderBy(desc(t.bookingDate), desc(t.id))
      .limit(1)
    return [
      ...payments.map((payment) => Math.abs(payment.amountCents)),
      item.typicalAmountCents,
    ]
  }
  const rows = await seriesTransactions(
    tx,
    and(
      eq(t.accountId, item.accountId),
      isNull(t.prepaidItemId),
      isNull(t.expectedRecurringItemId),
      isNull(t.seriesItemId),
    ),
  )
  const charges = rows.filter(
    (row) =>
      isEligible(row) &&
      row.amountCents < 0 === (item.direction === 'debit') &&
      normalizeLabel(row.rawLabel, row.amountCents).merchantKey ===
        item.merchantKey,
  )
  return [
    ...followedPrices(
      charges.map((row) => ({
        date: row.bookingDate,
        amountCents: Math.abs(row.amountCents),
      })),
    ),
    item.typicalAmountCents,
  ]
}

/**
 * Removes the expected charges (« Prévu ») written at another price than
 * the item's, unless something hangs on them (a note, what is owed, an
 * envelope): they stood for the other subscription.
 */
async function dropOtherExpected(
  tx: Executor,
  item: SelectRecurringItem,
  priceCents: number,
): Promise<void> {
  const t = transactionsTable
  const sign = item.direction === 'debit' ? -1 : 1
  const kept = [priceCents, item.amountCents ?? priceCents]
  await tx.delete(t).where(
    and(
      eq(t.expectedRecurringItemId, item.id),
      notInArray(
        t.amountCents,
        kept.map((cents) => sign * cents),
      ),
      isNull(t.note),
      notExists(
        tx
          .select({ id: receivablesTable.id })
          .from(receivablesTable)
          .where(eq(receivablesTable.transactionId, t.id)),
      ),
      notExists(
        tx
          .select({ id: envelopeMovementsTable.id })
          .from(envelopeMovementsTable)
          .where(eq(envelopeMovementsTable.transactionId, t.id)),
      ),
    ),
  )
}

/**
 * Gives each merged item the series of the price it follows
 * (`followedPrices`; a prepaid one, its payment's); its name takes the price
 * too unless the owner chose one. An item whose every price already has
 * its own item stays as it is. Returns how many moved.
 */
export async function splitMergedItems(tx: Executor): Promise<number> {
  const read = () => tx.select().from(recurringItemsTable)
  // Read by every `GET /recurring`: waits for the other writes only when
  // there is something to split, then reads again (#1748).
  if (mergedItems(await read()).length === 0) return 0
  await lockRecurring(tx)
  const items = await read()
  const merged = mergedItems(items)
  const taken = new Set(
    items.map((item) =>
      seriesKey(item.accountId, item.merchantKey, item.direction),
    ),
  )
  let moved = 0
  for (const item of merged) {
    const keyAt = (cents: number) => intermediaryKey(item.merchantKey, cents)
    const price = (await pricesOf(tx, item)).find(
      (cents) =>
        !taken.has(seriesKey(item.accountId, keyAt(cents), item.direction)),
    )
    if (price === undefined) continue
    const key = keyAt(price)
    taken.add(seriesKey(item.accountId, key, item.direction))
    const automatic = item.name.toUpperCase() === item.merchantKey
    await tx
      .update(recurringItemsTable)
      .set({
        ...merchantKeyColumns(key),
        ...(automatic && nameColumns(intermediaryName(item.name, key, price))),
      })
      .where(eq(recurringItemsTable.id, item.id))
    await dropOtherExpected(tx, item, price)
    moved++
  }
  return moved
}
