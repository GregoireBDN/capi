import {
  and,
  asc,
  eq,
  gte,
  inArray,
  isNotNull,
  notExists,
  or,
  sql,
} from 'drizzle-orm'
import { isJobWithoutText } from '#/common/encryption/user-text'
import { partsOfTotal } from '#/common/shares'
import {
  categorySharesTable,
  contactsTable,
  receivableAdvancesTable,
  receivablePaymentsTable,
  receivablesTable,
  recurringItemsTable,
  transactionSplitsTable,
  transactionsTable,
} from '#/database/schema'
import type { Executor } from './owed-store'
import { type Charge, isChargeOf } from './recurring-shares'

/** One person's part of a shared category. */
interface CategoryPart {
  id: string
  categoryId: string
  contactId: string
  bps: number
  startsOn: string
}

/** An expense line in a shared category that nobody shares yet. */
interface OpenLine extends Charge {
  transactionId: string
  splitId: string | null
  accountId: string | null
  categoryId: string
  bookingDate: string
  lineCents: number
}

/**
 * The shared categories (#1879), each part at its own rate or at the
 * person's usual one, oldest first.
 */
function sharedCategories(executor: Executor): Promise<CategoryPart[]> {
  const s = categorySharesTable
  return executor
    .select({
      id: s.id,
      categoryId: s.categoryId,
      contactId: s.contactId,
      bps: sql<number>`coalesce(${s.bps}, ${contactsTable.usualShareBps})`.mapWith(
        Number,
      ),
      startsOn: s.startsOn,
    })
    .from(s)
    .innerJoin(contactsTable, eq(contactsTable.id, s.contactId))
    .orderBy(asc(s.createdAt), asc(s.id))
}

/**
 * The expense lines (an expense, or each part of a split one) of those
 * categories, paid from an account, whose sharing the owner did not decide
 * himself, that carry no share nor repayment. A job reads no label of a moved user (#749): it only
 * sees the charges it just wrote, tied to their subscription.
 */
function openLines(
  executor: Executor,
  parts: readonly CategoryPart[],
): Promise<OpenLine[]> {
  const t = transactionsTable
  const s = transactionSplitsTable
  const category = sql<string>`coalesce(${s.categoryId}, ${t.categoryId})`
  const amount = sql<number>`coalesce(${s.amountCents}, ${t.amountCents})`
  const onLine = (
    table:
      | typeof receivablesTable
      | typeof receivablePaymentsTable
      | typeof receivableAdvancesTable,
  ) =>
    notExists(
      executor
        .select({ id: table.id })
        .from(table)
        .where(
          and(
            eq(table.transactionId, t.id),
            sql`${table.splitId} is not distinct from ${s.id}`,
          ),
        ),
    )
  const from = parts.map((part) => part.startsOn).sort()[0]
  return executor
    .select({
      transactionId: t.id,
      splitId: s.id,
      accountId: t.accountId,
      categoryId: category,
      bookingDate: t.bookingDate,
      lineCents: amount.mapWith(Number),
      amountCents: t.amountCents,
      rawLabel: t.rawLabel,
      expectedItemId: t.expectedRecurringItemId,
      seriesItemId: t.seriesItemId,
    })
    .from(t)
    .leftJoin(s, eq(s.transactionId, t.id))
    .where(
      and(
        isNotNull(t.accountId),
        eq(t.kind, 'expense'),
        eq(t.sharingByHand, false),
        gte(t.bookingDate, from),
        sql`${amount} < 0`,
        inArray(category, [...new Set(parts.map((part) => part.categoryId))]),
        isJobWithoutText() ? isNotNull(t.expectedRecurringItemId) : undefined,
        onLine(receivablesTable),
        onLine(receivablePaymentsTable),
        onLine(receivableAdvancesTable),
      ),
    )
}

/**
 * The subscriptions that say for themselves who pays (#1879): shared on
 * their own, or « Juste pour moi ». Their charges are not their category's.
 */
function decidedItems(executor: Executor) {
  const r = recurringItemsTable
  return executor
    .select({
      id: r.id,
      accountId: r.accountId,
      merchantKey: r.merchantKey,
      justForMe: r.justForMe,
      from: r.shareFrom,
      endedOn: r.endedOn,
    })
    .from(r)
    .where(
      and(
        eq(r.status, 'confirmed'),
        eq(r.direction, 'debit'),
        or(eq(r.justForMe, true), isNotNull(r.shareContactId)),
      ),
    )
}

type DecidedItem = Awaited<ReturnType<typeof decidedItems>>[number]

/** The subscription that says who pays this line, not its category. */
function decidedBy(
  line: OpenLine,
  items: readonly DecidedItem[],
): DecidedItem | undefined {
  return items.find(
    (item) =>
      item.accountId === line.accountId &&
      (item.justForMe || line.bookingDate >= item.from!) &&
      (item.endedOn === null || line.bookingDate < item.endedOn) &&
      isChargeOf(line, item),
  )
}

/**
 * A charge of a subscription « Juste pour moi » is so itself: it stays so
 * when the subscription is shared again, later charges only.
 */
async function markForMe(
  executor: Executor,
  lines: readonly OpenLine[],
): Promise<void> {
  if (lines.length === 0) return
  await executor
    .update(transactionsTable)
    .set({ sharingByHand: true })
    .where(
      inArray(transactionsTable.id, [
        ...new Set(lines.map((line) => line.transactionId)),
      ]),
    )
}

/** Each person's part of a line, together never more than the line. */
function partsOf(lineCents: number, parts: readonly CategoryPart[]) {
  const amounts = partsOfTotal(
    Math.abs(lineCents),
    parts.map((part) => part.bps),
  )
  return parts
    .map((part, k) => ({ part, amountCents: amounts[k] }))
    .filter(({ amountCents }) => amountCents > 0)
}

/**
 * Gives every expense of a shared category its receivables (#1879,
 * `origin = category`): one per person the category is shared with, on the
 * expenses booked from the month it is shared from, unless somebody already
 * said otherwise (a share or a repayment on it, « Juste pour moi », a
 * subscription shared on its own or kept for oneself). A share already made
 * keeps its amount: changing a part changes the expenses to come. Only
 * adds; what an edit makes wrong is taken back by the edit
 * (`releaseCategoryShares`, `transactions_release_category_shares`).
 * Idempotent; returns how many receivables it made.
 */
export async function applyCategoryShares(executor: Executor): Promise<number> {
  const shared = await sharedCategories(executor)
  if (shared.length === 0) return 0
  const lines = await openLines(executor, shared)
  if (lines.length === 0) return 0
  const items = await decidedItems(executor)
  const decided = new Map(lines.map((line) => [line, decidedBy(line, items)]))
  await markForMe(
    executor,
    lines.filter((line) => decided.get(line)?.justForMe),
  )
  const values = lines
    .filter((line) => decided.get(line) === undefined)
    .flatMap((line) =>
      partsOf(
        line.lineCents,
        shared.filter(
          (part) =>
            part.categoryId === line.categoryId &&
            part.startsOn <= line.bookingDate,
        ),
      ).map(({ part, amountCents }) => ({
        direction: 'owed_to_me' as const,
        transactionId: line.transactionId,
        splitId: line.splitId,
        contactId: part.contactId,
        amountCents,
        origin: 'category' as const,
        categoryShareId: part.id,
      })),
    )
  if (values.length === 0) return 0
  const inserted = await executor
    .insert(receivablesTable)
    .values(values)
    .onConflictDoNothing()
    .returning({ id: receivablesTable.id })
  return inserted.length
}
