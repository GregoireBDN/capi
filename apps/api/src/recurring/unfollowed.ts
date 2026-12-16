import {
  and,
  eq,
  gt,
  inArray,
  isNotNull,
  isNull,
  lt,
  type SQL,
  sql,
} from 'drizzle-orm'
import { addDays } from '#/common/calendar'
import {
  accountsTable,
  categoriesTable,
  recurringItemsTable,
  transactionsTable,
} from '#/database/schema'
import { normalizeLabel } from '#/common/labels/label'
import {
  groupTransactions,
  intermediaryName,
  seriesKey,
  seriesMerchantKey,
} from './detect.rules'
import {
  RECURRING_OCCURRENCES_SHOWN,
  type RecurringItemDto,
} from './dto/recurring.dto'
import { type UnfollowedExpenseDto } from './dto/series-charges.dto'
import { lookAlike } from './series-charges'
import { type Executor, seriesTransactions } from './series-transactions'

/**
 * How recent the latest charge of an « Abonnements » expense not followed
 * must be to be offered (#784): a monthly series still running, not one
 * stopped (1.5 months, `STALE_PERIODS`).
 */
const UNFOLLOWED_WINDOW_DAYS = 45

/** The « Abonnements » category's slug (`recurring.service`). */
const SUBSCRIPTIONS = 'subscriptions'

type Unfollowed = Omit<UnfollowedExpenseDto, 'looksLike' | 'occurrences'>

/**
 * Expenses filed under « Abonnements » in the last
 * `UNFOLLOWED_WINDOW_DAYS` whose series has no item at all (#784): the
 * latest charge of each, newest first. A suggested item is already in
 * « nouveaux », a dismissed one was refused. Each comes with its full
 * label, its account, the charges of its own series and the followed
 * subscription it probably is (#938, `lookAlike`); `items` reads items
 * with their stats (`RecurringService.items`).
 */
export async function unfollowedCharges(
  db: Executor,
  today: string,
  items: (where: SQL | undefined) => Promise<RecurringItemDto[]>,
): Promise<UnfollowedExpenseDto[]> {
  const found = await latestUnfollowed(db, today)
  if (found.size === 0) return []
  const t = transactionsTable
  const accountIds = [...new Set([...found.values()].map((e) => e.accountId))]
  const [transactions, followed] = await Promise.all([
    seriesTransactions(
      db,
      and(
        inArray(t.accountId, accountIds),
        isNull(t.prepaidItemId),
        isNull(t.seriesItemId),
        isNull(t.expectedRecurringItemId),
      ),
    ),
    items(
      and(
        inArray(recurringItemsTable.accountId, accountIds),
        eq(recurringItemsTable.status, 'confirmed'),
        eq(recurringItemsTable.direction, 'debit'),
        isNull(recurringItemsTable.termMonths),
      ),
    ),
  ])
  const groups = groupTransactions(transactions)
  return [...found.entries()].map(([key, expense]) => ({
    ...expense,
    looksLike: lookAlike(expense, followed),
    occurrences: (groups.get(key)?.occurrences ?? [])
      .slice(-RECURRING_OCCURRENCES_SHOWN)
      .reverse()
      .map((o) => ({
        transactionId: o.transactionId,
        date: o.date,
        amountCents: o.amountCents,
      })),
  }))
}

/** The latest unfollowed « Abonnements » charge of each series, by key. */
async function latestUnfollowed(
  db: Executor,
  today: string,
): Promise<Map<string, Unfollowed>> {
  const [rows, known] = await Promise.all([
    recentCharges(db, today),
    knownSeries(db),
  ])
  const found = new Map<string, Unfollowed>()
  for (const row of rows) {
    // An expected charge, or a row joined by hand (#938), has its item.
    if (row.expectedRecurringItemId !== null) continue
    if (row.seriesItemId !== null) continue
    const merchantKey = seriesMerchantKey(row.rawLabel, row.amountCents)
    if (!merchantKey) continue
    const key = seriesKey(row.accountId, merchantKey, 'debit')
    if (known.has(key) || found.has(key)) continue
    const amountCents = -row.amountCents
    found.set(key, {
      transactionId: row.id,
      name: intermediaryName(
        row.merchant ??
          normalizeLabel(row.rawLabel, row.amountCents).merchant ??
          merchantKey,
        merchantKey,
        amountCents,
      ),
      amountCents,
      bookingDate: row.bookingDate,
      rawLabel: row.rawLabel,
      accountId: row.accountId,
      accountName: row.accountName,
    })
  }
  return found
}

/** « Abonnements » expenses of the window, newest first. */
function recentCharges(db: Executor, today: string) {
  const t = transactionsTable
  return db
    .select({
      id: t.id,
      accountId: sql<string>`${t.accountId}`,
      accountName: accountsTable.name,
      bookingDate: t.bookingDate,
      amountCents: t.amountCents,
      rawLabel: t.rawLabel,
      merchant: t.merchant,
      expectedRecurringItemId: t.expectedRecurringItemId,
      seriesItemId: t.seriesItemId,
    })
    .from(t)
    .innerJoin(categoriesTable, eq(categoriesTable.id, t.categoryId))
    .innerJoin(accountsTable, eq(accountsTable.id, t.accountId))
    .where(
      and(
        eq(categoriesTable.slug, SUBSCRIPTIONS),
        eq(t.kind, 'expense'),
        lt(t.amountCents, 0),
        isNotNull(t.accountId),
        isNull(t.prepaidItemId),
        eq(t.isOneOff, false),
        gt(t.bookingDate, addDays(today, -UNFOLLOWED_WINDOW_DAYS)),
      ),
    )
    .orderBy(sql`${t.bookingDate} desc`, sql`${t.id} desc`)
}

/** Every debit series that has an item, whatever its status. */
async function knownSeries(db: Executor): Promise<Set<string>> {
  const items = await db
    .select({
      accountId: recurringItemsTable.accountId,
      merchantKey: recurringItemsTable.merchantKey,
    })
    .from(recurringItemsTable)
    .where(eq(recurringItemsTable.direction, 'debit'))
  return new Set(
    items.map((i) => seriesKey(i.accountId, i.merchantKey, 'debit')),
  )
}
