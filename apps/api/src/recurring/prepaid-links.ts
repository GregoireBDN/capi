import { BadRequestException } from '@nestjs/common'
import { and, asc, eq, gt, inArray, isNull, lt, sql } from 'drizzle-orm'
import {
  recurringItemsTable,
  type SelectRecurringItem,
  transactionsTable,
} from '#/database/schema'
import {
  accountHorizons,
  describeSeries,
  groupTransactions,
  seriesKey,
  seriesMerchantKey,
} from './detect.rules'
import { cadenceTermMonths, matchRenewals, renewalDate } from './prepaid'
import { type Executor, seriesTransactions } from './series-transactions'

/**
 * The payments of a prepaid item (#314, #439): the charges linked to it
 * (`transactions.prepaid_item_id`), so they count in their month but stay
 * out of averages and budget suggestions. Never logs labels or amounts.
 */

/**
 * Makes a confirmed debit series charged every quarter or every year a
 * prepaid item of term 3 / 12 (#439): its charges become its payments, and
 * its renewal is reminded. Nothing for another cadence, a credit or an
 * item already prepaid.
 */
export async function prepaidFromCadence(
  executor: Executor,
  item: SelectRecurringItem,
  today: string,
): Promise<void> {
  if (item.direction !== 'debit' || item.termMonths !== null) return
  const termMonths = cadenceTermMonths(item.cadenceOverride ?? item.cadence)
  if (termMonths === null) return
  await executor
    .update(recurringItemsTable)
    // A prepaid item's price is its payment (#767).
    .set({
      termMonths,
      renewalKeptOn: null,
      amountCents: null,
      startsOn: null,
      creditCents: null,
    })
    .where(eq(recurringItemsTable.id, item.id))
  await linkSeries(executor, item, today)
  await attachRenewals(executor, { ...item, termMonths })
}

/** Whether a prepaid item has a payment linked. */
export async function hasPayment(
  executor: Executor,
  id: string,
): Promise<boolean> {
  const [linked] = await executor
    .select({ id: transactionsTable.id })
    .from(transactionsTable)
    .where(eq(transactionsTable.prepaidItemId, id))
    .limit(1)
  return linked !== undefined
}

/**
 * Links the expenses of an item's series (the run its cadence fits, not
 * linked to another item) as its prepaid payments (#439).
 */
export async function linkSeries(
  executor: Executor,
  item: Pick<
    SelectRecurringItem,
    | 'id'
    | 'accountId'
    | 'merchantKey'
    | 'direction'
    | 'cadence'
    | 'cadenceOverride'
  >,
  today: string,
): Promise<void> {
  const transactions = await seriesTransactions(
    executor,
    and(
      eq(transactionsTable.accountId, item.accountId),
      isNull(transactionsTable.prepaidItemId),
    ),
  )
  const group = groupTransactions(transactions).get(
    seriesKey(item.accountId, item.merchantKey, item.direction),
  )
  if (!group?.occurrences.length) return
  const stats = describeSeries(
    group.occurrences,
    item.cadenceOverride ?? item.cadence,
    accountHorizons(transactions, today).get(item.accountId) ?? today,
  )
  await executor
    .update(transactionsTable)
    .set({ prepaidItemId: item.id })
    .where(
      and(
        inArray(
          transactionsTable.id,
          stats.occurrences.map((o) => o.transactionId),
        ),
        eq(transactionsTable.kind, 'expense'),
        isNull(transactionsTable.prepaidItemId),
      ),
    )
}

/**
 * Links to a prepaid item the charges of its merchant that renew it
 * (`matchRenewals`: the closest to each renewal date, within the window),
 * then stores its stats snapshot from its payments.
 */
export async function attachRenewals(
  executor: Executor,
  item: Pick<
    SelectRecurringItem,
    'id' | 'accountId' | 'merchantKey' | 'termMonths'
  >,
): Promise<void> {
  if (item.termMonths === null) return
  const payments = await executor
    .select({
      date: transactionsTable.bookingDate,
      amountCents: transactionsTable.amountCents,
    })
    .from(transactionsTable)
    .where(eq(transactionsTable.prepaidItemId, item.id))
    .orderBy(asc(transactionsTable.bookingDate), asc(transactionsTable.id))
  const latest = payments.at(-1)
  if (!latest) return
  const rows = await executor
    .select({
      id: transactionsTable.id,
      date: transactionsTable.bookingDate,
      amountCents: transactionsTable.amountCents,
      rawLabel: transactionsTable.rawLabel,
    })
    .from(transactionsTable)
    .where(
      and(
        eq(transactionsTable.accountId, item.accountId),
        isNull(transactionsTable.prepaidItemId),
        eq(transactionsTable.kind, 'expense'),
        lt(transactionsTable.amountCents, 0),
        gt(transactionsTable.bookingDate, latest.date),
      ),
    )
  const candidates = rows.filter(
    (row) =>
      seriesMerchantKey(row.rawLabel, row.amountCents) === item.merchantKey,
  )
  const renewals = matchRenewals(latest.date, item.termMonths, candidates)
  if (renewals.length > 0) {
    await executor
      .update(transactionsTable)
      .set({ prepaidItemId: item.id })
      .where(
        inArray(
          transactionsTable.id,
          renewals.map((r) => r.id),
        ),
      )
  }
  const last = renewals.length
    ? candidates.find((c) => c.id === renewals.at(-1)!.id)!
    : latest
  await executor
    .update(recurringItemsTable)
    .set({
      amountType: 'fixed',
      typicalAmountCents: -last.amountCents,
      confidence: 1,
      lastSeenDate: last.date,
      nextExpectedDate: renewalDate(last.date, item.termMonths),
    })
    .where(eq(recurringItemsTable.id, item.id))
}

/**
 * Makes the latest debit of an item's series its prepaid payment, when
 * the term is set on an item without one. 400 when it has no debit.
 */
export async function linkLatestDebit(
  executor: Executor,
  item: SelectRecurringItem,
): Promise<void> {
  if (await hasPayment(executor, item.id)) return
  const transactions = await seriesTransactions(
    executor,
    and(
      eq(transactionsTable.accountId, item.accountId),
      isNull(transactionsTable.prepaidItemId),
    ),
  )
  const group = groupTransactions(transactions).get(
    seriesKey(item.accountId, item.merchantKey, item.direction),
  )
  const latest = group?.occurrences.at(-1)
  if (!latest) {
    throw new BadRequestException('No payment found for this item')
  }
  await executor
    .update(transactionsTable)
    .set({ prepaidItemId: item.id })
    .where(eq(transactionsTable.id, latest.transactionId))
}

/** The renewal date of a prepaid item, from its latest payment. */
export async function currentRenewal(
  executor: Executor,
  item: { id: string; termMonths: number },
): Promise<string | null> {
  const [{ last }] = await executor
    .select({
      last: sql<string | null>`max(${transactionsTable.bookingDate})`,
    })
    .from(transactionsTable)
    .where(eq(transactionsTable.prepaidItemId, item.id))
  return last === null ? null : renewalDate(last, item.termMonths)
}
