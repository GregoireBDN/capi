import { and, eq, gte, isNull } from 'drizzle-orm'
import { addDays } from '#/common/calendar'
import { recurringItemsTable, transactionsTable } from '#/database/schema'
import { groupTransactions } from './detect.rules'
import type { RecurringTransaction } from './detect-types'
import { FOLLOW_CADENCES, type FollowCadence } from './dto/recurring.dto'
import { type Executor, seriesTransactions } from './series-transactions'
import { paidAgain } from './unfollowed'

/** How far before the statement a first charge is looked for. */
const LOOK_BACK_DAYS = 70

/** An expense of a statement not written yet. */
export interface UnwrittenCharge {
  index: number
  bookingDate: string
  /** Signed cents. */
  amountCents: number
  rawLabel: string
  merchant: string | null
  kind: RecurringTransaction['kind']
}

const idOf = (index: number) => `row-${index}`

/** The debit items of the account, by merchant key. */
async function accountItems(db: Executor, accountId: string) {
  const i = recurringItemsTable
  const items = await db
    .select({
      merchantKey: i.merchantKey,
      status: i.status,
      cadence: i.cadence,
    })
    .from(i)
    .where(and(eq(i.accountId, accountId), eq(i.direction, 'debit')))
  return new Map(items.map((item) => [item.merchantKey, item]))
}

const followable = (cadence: string): FollowCadence | null =>
  FOLLOW_CADENCES.find((known) => known === cadence) ?? null

/**
 * The expenses of a statement that look like a subscription nobody answered
 * for yet (#1833, « Un abonnement ? »), by row index with how often they come
 * back: their series was detected and waits for an answer, or it has no item
 * and was paid twice at the same price a month apart, counting the statement
 * (`paidAgain`). One question a series, on its latest row; a series followed
 * or refused is never asked again.
 */
export async function rowSubscriptions(
  db: Executor,
  accountId: string,
  rows: readonly UnwrittenCharge[],
): Promise<Map<number, FollowCadence>> {
  const charges = rows.filter(
    ({ kind, amountCents }) => kind === 'expense' && amountCents < 0,
  )
  const found = new Map<number, FollowCadence>()
  if (charges.length === 0) return found
  const t = transactionsTable
  const first = charges.map(({ bookingDate }) => bookingDate).sort()[0]
  const [items, stored] = await Promise.all([
    accountItems(db, accountId),
    seriesTransactions(
      db,
      and(
        eq(t.accountId, accountId),
        gte(t.bookingDate, addDays(first, -LOOK_BACK_DAYS)),
        isNull(t.prepaidItemId),
        isNull(t.seriesItemId),
        isNull(t.expectedRecurringItemId),
      ),
    ),
  ])
  const groups = groupTransactions([
    ...stored,
    ...charges.map(({ index, ...charge }) => ({
      ...charge,
      id: idOf(index),
      accountId,
      categoryId: null,
      isOneOff: false,
    })),
  ])
  const indexes = new Map(charges.map(({ index }) => [idOf(index), index]))
  for (const { direction, merchantKey, occurrences } of groups.values()) {
    if (direction !== 'debit') continue
    const latest = occurrences
      .filter((o) => indexes.has(o.transactionId))
      .at(-1)
    if (!latest) continue
    const item = items.get(merchantKey)
    const cadence = item
      ? item.status === 'suggested'
        ? followable(item.cadence)
        : null
      : paidAgain(occurrences, latest.amountCents)
        ? 'monthly'
        : null
    if (cadence) found.set(indexes.get(latest.transactionId)!, cadence)
  }
  return found
}
