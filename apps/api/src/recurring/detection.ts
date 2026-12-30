import { eq, inArray } from 'drizzle-orm'
import {
  recurringItemsTable,
  type SelectRecurringItem,
} from '#/database/schema'
import {
  type DetectedSeries,
  groupTransactions,
  nextExpectedDate,
  type RecurringTransaction,
  seriesKey,
} from './detect.rules'
import { attachRenewals, hasPayment, linkSeries } from './prepaid-links'
import { merchantKeyColumns, nameColumns } from './recurring-text'
import type { Executor } from './series-transactions'

/**
 * Storing a detection run (`RecurringService.detect`): new active series
 * become suggestions, existing items get their detection stats refreshed,
 * never their user fields. Never logs labels or amounts.
 */

/** Categories whose debits count as fixed costs by default. */
export const FIXED_COST_CATEGORY_SLUGS: ReadonlySet<string> = new Set([
  'rent',
  'insurance',
  'telecom',
  'energy',
])

/**
 * The subjects subscriptions are filed under (#1772): a debit at a fixed
 * price there is shown in « Abonnements » by default.
 */
export const SUBSCRIPTION_SUBJECT_SLUGS: ReadonlySet<string> = new Set([
  'leisure',
  'sport',
  'digital',
])

/**
 * Where a newly detected debit is shown by default (#1772): a subscription
 * is a criterion of the item, never a category of its own. A fixed-cost
 * category is a fixed charge; a fixed price filed under a subject where
 * subscriptions live is a subscription (and so a fixed cost,
 * `recurring_items_subscription_is_fixed_cost`); the rest is variable.
 * The owner changes it in « Rangé dans ».
 */
export function defaultSection(
  slug: string | null | undefined,
  amountType: 'fixed' | 'variable',
): { isFixedCost: boolean; isSubscription: boolean } {
  const isSubscription =
    !!slug && SUBSCRIPTION_SUBJECT_SLUGS.has(slug) && amountType === 'fixed'
  return {
    isFixedCost:
      isSubscription || (!!slug && FIXED_COST_CATEGORY_SLUGS.has(slug)),
    isSubscription,
  }
}

/** What a run stored: the series kept, and how many items it touched. */
export interface StoredRun {
  keep: Set<string>
  createdCount: number
  updatedCount: number
}

/** The suggestion a newly detected series becomes. */
function suggestion(series: DetectedSeries, slug: string | null | undefined) {
  const debit = series.direction === 'debit'
  return {
    accountId: series.accountId,
    ...merchantKeyColumns(series.merchantKey),
    direction: series.direction,
    ...nameColumns(series.displayName.slice(0, 255)),
    categoryId: series.categoryId,
    status: 'suggested' as const,
    ...(debit
      ? defaultSection(slug, series.amountType)
      : { isFixedCost: false, isSubscription: false }),
  }
}

/**
 * Stores the detected series: an item's stats are refreshed (a prepaid
 * one's come from its payments, `attachRenewals`), an active new series
 * becomes a suggestion. `slugs` maps category ids to slugs.
 */
export async function storeDetected(
  tx: Executor,
  detected: readonly DetectedSeries[],
  stored: {
    existing: readonly SelectRecurringItem[]
    slugs: Map<string, string>
  },
): Promise<StoredRun> {
  const byKey = new Map(
    stored.existing.map((item) => [
      seriesKey(item.accountId, item.merchantKey, item.direction),
      item,
    ]),
  )
  const run: StoredRun = { keep: new Set(), createdCount: 0, updatedCount: 0 }
  for (const series of detected) {
    const snapshot = {
      cadence: series.cadence,
      amountType: series.amountType,
      typicalAmountCents: series.typicalAmountCents,
      confidence: series.confidence,
      lastSeenDate: series.lastDate,
      nextExpectedDate: series.nextExpectedDate,
    }
    const item = byKey.get(series.key)
    if (item) {
      if (item.status !== 'suggested' || series.active) run.keep.add(series.key)
      if (item.termMonths !== null) continue
      await tx
        .update(recurringItemsTable)
        .set(snapshot)
        .where(eq(recurringItemsTable.id, item.id))
      run.updatedCount++
      continue
    }
    if (!series.active) continue
    run.keep.add(series.key)
    const slug = series.categoryId ? stored.slugs.get(series.categoryId) : null
    const inserted = await tx
      .insert(recurringItemsTable)
      .values({ ...snapshot, ...suggestion(series, slug) })
      .onConflictDoNothing()
      .returning({ id: recurringItemsTable.id })
    run.createdCount += inserted.length
  }
  return run
}

/**
 * A series followed by hand (#784) that the detector cannot see yet
 * (fewer charges than it needs) moves on with its latest charge. Returns
 * how many moved.
 */
export async function advanceFollowed(
  tx: Executor,
  existing: readonly SelectRecurringItem[],
  seen: {
    transactions: readonly RecurringTransaction[]
    detected: readonly DetectedSeries[]
  },
): Promise<number> {
  const detectedKeys = new Set(seen.detected.map((series) => series.key))
  const groups = groupTransactions(seen.transactions)
  let moved = 0
  for (const item of existing) {
    if (item.status !== 'confirmed' || item.termMonths !== null) continue
    const key = seriesKey(item.accountId, item.merchantKey, item.direction)
    if (detectedKeys.has(key)) continue
    const last = groups.get(key)?.occurrences.at(-1)
    if (!last || last.date <= item.lastSeenDate) continue
    await tx
      .update(recurringItemsTable)
      .set({
        lastSeenDate: last.date,
        nextExpectedDate: nextExpectedDate(
          last.date,
          item.cadenceOverride ?? item.cadence,
        ),
        typicalAmountCents: last.amountCents,
      })
      .where(eq(recurringItemsTable.id, item.id))
    moved++
  }
  return moved
}

/** Removes the suggestions no longer detected, or now inactive; how many. */
export async function removeStale(
  tx: Executor,
  existing: readonly SelectRecurringItem[],
  keep: ReadonlySet<string>,
): Promise<number> {
  const stale = existing.filter(
    (item) =>
      item.status === 'suggested' &&
      !keep.has(seriesKey(item.accountId, item.merchantKey, item.direction)),
  )
  if (stale.length > 0) {
    await tx.delete(recurringItemsTable).where(
      inArray(
        recurringItemsTable.id,
        stale.map((item) => item.id),
      ),
    )
  }
  return stale.length
}

/**
 * Links each prepaid item's renewals. One without payment (#439: made
 * prepaid by the migration, or its payments unlinked) takes its series'
 * charges first.
 */
export async function refreshPrepaid(
  tx: Executor,
  existing: readonly SelectRecurringItem[],
  today: string,
): Promise<void> {
  for (const item of existing) {
    if (item.termMonths === null) continue
    if (!(await hasPayment(tx, item.id))) await linkSeries(tx, item, today)
    await attachRenewals(tx, item)
  }
}
