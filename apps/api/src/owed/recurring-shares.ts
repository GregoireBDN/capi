import { and, eq, gt, gte, isNotNull, lt, notExists, sql } from 'drizzle-orm'
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import type * as schema from '#/database/schema'
import {
  receivablesTable,
  recurringItemsTable,
  transactionSplitsTable,
  transactionsTable,
} from '#/database/schema'
import { seriesMerchantKey } from '#/recurring/detect.rules'
import { applyAdvances } from './advances'
import { autoOffsetContacts } from './auto-offset'
import type { Tx } from './owed-store'
import { recurringShareOf } from '#/common/shares'

type Db = PostgresJsDatabase<typeof schema>
type Executor = Db | Tx

/**
 * Gives each charge of a recurring item shared with a contact (#359) its
 * receivable (`origin = recurring`; for a recurring credit, #950, what the
 * owner owes them on each income): the debits (or credits) of the item's account and
 * merchant (or linked to it: an expected occurrence, a row joined by hand)
 * booked from `shareFrom` on (before its cancellation date), not
 * one-off, not split, that have no share yet (a charge shared by hand keeps
 * its own). The share is the item's at the time: changing it later changes
 * later charges only. Each run only looks at the charges created since the
 * previous one (`shareAppliedAt`), so a share removed by hand from a charge
 * is never made again. Idempotent; returns how many receivables it made.
 * Runs after every detection (so after every import) and when a share is
 * set. Only `itemId`'s charges when given.
 */
/**
 * Whether `charge` is one of `item`'s: an expected charge or income (#661,
 * #967) and a row joined by hand (#938) by their link, whatever their
 * label says; any other row by its series key.
 */
function isChargeOf(
  charge: {
    amountCents: number
    rawLabel: string
    expectedItemId: string | null
    seriesItemId: string | null
  },
  item: { id: string; merchantKey: string },
): boolean {
  const linked = charge.expectedItemId ?? charge.seriesItemId
  if (linked !== null) return linked === item.id
  return (
    seriesMerchantKey(charge.rawLabel, charge.amountCents) === item.merchantKey
  )
}

export async function applyRecurringShares(
  executor: Executor,
  itemId?: string,
): Promise<number> {
  const r = recurringItemsTable
  const items = await executor
    .select({
      id: r.id,
      accountId: r.accountId,
      merchantKey: r.merchantKey,
      direction: r.direction,
      contactId: r.shareContactId,
      bps: r.shareBps,
      amountCents: r.shareAmountCents,
      from: r.shareFrom,
      endedOn: r.endedOn,
      appliedAt: r.shareAppliedAt,
    })
    .from(r)
    .where(
      and(
        eq(r.status, 'confirmed'),
        isNotNull(r.shareContactId),
        itemId === undefined ? undefined : eq(r.id, itemId),
      ),
    )

  let created = 0
  const incomeShared: string[] = []
  const t = transactionsTable
  for (const item of items) {
    if (item.contactId === null || item.from === null) continue
    // A debit's charges carry what the contact owes; a credit's (#950, the
    // housing benefit for two) what the owner owes them on it.
    const credit = item.direction === 'credit'
    const direction = credit ? ('i_owe' as const) : ('owed_to_me' as const)
    const charges = await executor
      .select({
        id: t.id,
        amountCents: t.amountCents,
        rawLabel: t.rawLabel,
        expectedItemId: t.expectedRecurringItemId,
        seriesItemId: t.seriesItemId,
      })
      .from(t)
      .where(
        and(
          item.appliedAt === null ? undefined : gt(t.createdAt, item.appliedAt),
          eq(t.accountId, item.accountId),
          eq(t.kind, credit ? 'income' : 'expense'),
          eq(t.isOneOff, false),
          credit ? sql`${t.amountCents} > 0` : sql`${t.amountCents} < 0`,
          gte(t.bookingDate, item.from),
          item.endedOn === null ? undefined : lt(t.bookingDate, item.endedOn),
          notExists(
            executor
              .select({ id: receivablesTable.id })
              .from(receivablesTable)
              .where(
                and(
                  eq(receivablesTable.transactionId, t.id),
                  eq(receivablesTable.direction, direction),
                ),
              ),
          ),
          notExists(
            executor
              .select({ id: transactionSplitsTable.id })
              .from(transactionSplitsTable)
              .where(eq(transactionSplitsTable.transactionId, t.id)),
          ),
        ),
      )
    const values = charges
      .filter((charge) => isChargeOf(charge, item))
      .map((charge) => ({
        direction,
        transactionId: charge.id,
        contactId: item.contactId!,
        amountCents: recurringShareOf(Math.abs(charge.amountCents), {
          bps: item.bps,
          amountCents: item.amountCents,
        }),
        origin: 'recurring' as const,
        recurringItemId: item.id,
      }))
      .filter((value) => value.amountCents > 0)
    await executor
      .update(r)
      .set({ shareAppliedAt: sql`now()` })
      .where(eq(r.id, item.id))
    if (values.length === 0) continue
    const inserted = await executor
      .insert(receivablesTable)
      .values(values)
      .onConflictDoNothing()
      .returning({ id: receivablesTable.id })
    created += inserted.length
    if (credit && inserted.length > 0) incomeShared.push(item.contactId)
  }
  // What was paid ahead repays the charges now booked (#1038). « Toujours
  // compenser » settles a shared income's part at once (#950), not a debit's.
  await applyAdvances(executor)
  await autoOffsetContacts(executor as Tx, incomeShared)
  return created
}

/**
 * What money owed adds to the recurring items' writes (`RecurringHooks`,
 * #1150), for a `RecurringService` made by hand; the app's is filled by
 * `OwedModule`.
 */
export const recurringShareHooks = { applyShares: applyRecurringShares }
