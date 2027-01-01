import {
  and,
  eq,
  gte,
  inArray,
  isNotNull,
  isNull,
  lte,
  ne,
  sql,
} from 'drizzle-orm'
import { addDays, maxDate, minDate } from '#/common/calendar'
import { matchExpected, MerchantFit } from '#/common/labels/expected-match'
import { MANUAL_MATCH_TOLERANCE_DAYS } from '#/common/match-tolerance'
import { recurringItemsTable, transactionsTable } from '#/database/schema'
import { seriesMerchantKey } from './detect.rules'
import { dueExpectedCharges } from './expected-charges'
import type { BaseItemDto } from './item-dto'
import { joinExpectedSeries } from './recurring-text'
import { labelItems } from './series-rows'
import type { Executor } from './series-transactions'

/**
 * The bank row that came before its expected charge (#661): imported first
 * and worded otherwise than the subscription (#1522), it is not in its
 * series, so the charge would be created beside it. Looked for with the
 * import's own match before anything is created, it joins the series
 * instead. Never logs labels or amounts.
 */

/** An item that creates its charges, and the latest it dealt with. */
interface ExpectingItem {
  item: BaseItemDto
  createsExpected: boolean
  expectedThrough: string | null
}

/** A charge about to be created, as `matchExpected` reads one. */
interface Upcoming {
  id: string
  bookingDate: string
  amountCents: number
  item: BaseItemDto
  expected: {
    recurringItemId: string
    on: string
    merchantKey: string
    name: string
  }
}

/** The charges of the items a row booked by `today` may already have paid. */
function upcomingCharges(
  expecting: readonly ExpectingItem[],
  today: string,
): Upcoming[] {
  return expecting.flatMap(({ item, ...state }) => {
    // A credit left changes the price asked: its charge is created as usual.
    if (item.creditCents !== null) return []
    const { merchantKey } = item
    const due = (until: string) =>
      dueExpectedCharges({ ...item, ...state }, until)
    const days = new Set([
      ...due(today),
      ...due(addDays(today, MANUAL_MATCH_TOLERANCE_DAYS)),
    ])
    const price = item.amountOverrideCents ?? item.latestAmountCents
    return [...days].map((on) => ({
      id: `${item.id} ${on}`,
      bookingDate: on,
      amountCents: item.direction === 'credit' ? price : -price,
      item,
      expected: { recurringItemId: item.id, on, merchantKey, name: item.name },
    }))
  })
}

/** Bank rows near the charges that no subscription's label or link names. */
async function unclaimedRows(tx: Executor, charges: readonly Upcoming[]) {
  const t = transactionsTable
  const days = charges.map((charge) => charge.bookingDate)
  const rows = await tx
    .select({
      id: t.id,
      accountId: sql<string>`${t.accountId}`,
      bookingDate: t.bookingDate,
      amountCents: t.amountCents,
      rawLabel: t.rawLabel,
      categoryId: t.categoryId,
    })
    .from(t)
    .where(
      and(
        inArray(t.accountId, [
          ...new Set(charges.map((c) => c.item.accountId)),
        ]),
        inArray(t.amountCents, [...new Set(charges.map((c) => c.amountCents))]),
        gte(
          t.bookingDate,
          addDays(days.reduce(minDate), -MANUAL_MATCH_TOLERANCE_DAYS),
        ),
        lte(
          t.bookingDate,
          addDays(days.reduce(maxDate), MANUAL_MATCH_TOLERANCE_DAYS),
        ),
        eq(t.manual, false),
        eq(t.isOneOff, false),
        ne(t.kind, 'transfer'),
        isNull(t.seriesItemId),
        isNull(t.prepaidItemId),
      ),
    )
    .orderBy(t.bookingDate, t.id)
  if (rows.length === 0) return []
  const r = recurringItemsTable
  const items = await tx
    .select({
      id: r.id,
      accountId: r.accountId,
      merchantKey: r.merchantKey,
      direction: r.direction,
    })
    .from(r)
    .where(and(isNotNull(r.accountId), ne(r.status, 'suggested')))
  const named = labelItems(rows, items)
  return rows
    .filter((row) => !named.has(row.id))
    .map((row) => ({
      ...row,
      merchantKey: seriesMerchantKey(row.rawLabel, row.amountCents),
    }))
}

/**
 * Joins to each item the bank row that already paid its next charge: same
 * account, same amount, at most 5 days from its day, its merchant read as
 * at import, and only when one row fits (several: the owner merges by
 * hand). The occurrence is then dealt with. Returns how many joined.
 */
export async function claimBankRows(
  tx: Executor,
  expecting: readonly ExpectingItem[],
  today: string,
): Promise<number> {
  if (expecting.length === 0) return 0
  const charges = upcomingCharges(expecting, today)
  if (charges.length === 0) return 0
  const rows = await unclaimedRows(tx, charges)
  let claimed = 0
  for (const accountId of new Set(rows.map((row) => row.accountId))) {
    const own = rows.filter((row) => row.accountId === accountId)
    const due = charges.filter((c) => c.item.accountId === accountId)
    // One amount at a time: another price is not claimed unasked.
    for (const cents of new Set(own.map((row) => row.amountCents))) {
      const at = own.filter((row) => row.amountCents === cents)
      const asked = due.filter((charge) => charge.amountCents === cents)
      const { pairs } = matchExpected(at, asked, MANUAL_MATCH_TOLERANCE_DAYS)
      for (const pair of pairs) {
        // Naming nobody, it is offered as « C'est X » (#938), never joined.
        if (pair.fit === MerchantFit.NOBODY) continue
        await claim(tx, asked[pair.manual], at[pair.row])
        claimed += 1
      }
    }
  }
  return claimed
}

/** One row joins its item's series, filed like it when it had no category. */
async function claim(
  tx: Executor,
  { item, bookingDate: on }: Upcoming,
  row: {
    id: string
    rawLabel: string
    amountCents: number
    categoryId: string | null
  },
): Promise<void> {
  await joinExpectedSeries(tx, item.id, row)
  if (row.categoryId === null && item.categoryId !== null) {
    await tx
      .update(transactionsTable)
      .set({
        categoryId: item.categoryId,
        kind: item.direction === 'credit' ? 'income' : 'expense',
        needsReview: false,
      })
      .where(eq(transactionsTable.id, row.id))
  }
  const r = recurringItemsTable
  await tx
    .update(r)
    .set({ expectedThrough: sql`greatest(${r.expectedThrough}, ${on}::date)` })
    .where(eq(r.id, item.id))
}
