import { BadRequestException } from '@nestjs/common'
import { and, asc, eq, isNull, ne, sql } from 'drizzle-orm'
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import { parisToday } from '#/common/calendar'
import type * as schema from '#/database/schema'
import {
  accountsTable,
  categoriesTable,
  receivablesTable,
  transactionsTable,
} from '#/database/schema'
import type { TransactionKind } from '#/database/schema/domain-enums'
import { notMadeByCategory } from '#/database/category-share-release'
import type { MoneyDirection } from './dto/manual-transaction.dto'
import { assertNoSettledShare } from './settled-shares'

type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

/**
 * Meal vouchers pay at most 25 € a day (the legal cap, #298): the card's
 * payments of one day never add up to more.
 */
export const MEAL_VOUCHER_DAILY_CAP_CENTS = 2_500

/**
 * A shared expense stays an expense (#359), a shared income an income
 * (#950). A share its category made goes with the category (#1879).
 */
export async function assertNotShared(tx: Tx, id: string) {
  const [shared] = await tx
    .select({ id: receivablesTable.id })
    .from(receivablesTable)
    .where(and(eq(receivablesTable.transactionId, id), notMadeByCategory()))
    .limit(1)
  if (shared) {
    throw new BadRequestException(
      'The transaction is shared: it keeps its kind',
    )
  }
}

/**
 * A payment with the meal-voucher card (an expense out of a `meal_voucher`
 * account) is refused when the card's payments of that day, this one
 * included (and its previous version left out), would go over the daily
 * cap. Refunds and credits are never capped.
 */
export async function checkVoucherCap(
  tx: Tx,
  entry: {
    id?: string
    accountId: string | null
    bookingDate: string
    amountCents: number
    kind: TransactionKind
  },
): Promise<void> {
  if (entry.kind !== 'expense' || entry.amountCents >= 0) return
  if (entry.accountId === null) return
  const t = transactionsTable
  const [account] = await tx
    .select({ type: accountsTable.type })
    .from(accountsTable)
    .where(eq(accountsTable.id, entry.accountId))
  if (account?.type !== 'meal_voucher') return
  const [{ paid }] = await tx
    .select({
      paid: sql<string>`coalesce(sum(-${t.amountCents}), 0)`,
    })
    .from(t)
    .where(
      and(
        eq(t.accountId, entry.accountId),
        eq(t.bookingDate, entry.bookingDate),
        eq(t.kind, 'expense'),
        sql`${t.amountCents} < 0`,
        entry.id === undefined ? undefined : ne(t.id, entry.id),
      ),
    )
  if (Number(paid) - entry.amountCents > MEAL_VOUCHER_DAILY_CAP_CENTS) {
    throw new BadRequestException(
      'Meal-voucher payments are capped at 25 € a day',
    )
  }
}

/** The meal-voucher card's daily cap and a gift card's balance (#941). */
export async function checkCardLimits(
  tx: Tx,
  entry: Parameters<typeof checkVoucherCap>[1],
): Promise<void> {
  await checkVoucherCap(tx, entry)
  await checkGiftCardLeft(tx, entry)
}

/** A row is removed only if no settled share hangs on it and no gift card goes under zero. */
export async function checkRemovable(tx: Tx, id: string): Promise<void> {
  await assertNoSettledShare(tx, [id])
  const [row] = await tx
    .select({ accountId: transactionsTable.accountId })
    .from(transactionsTable)
    .where(eq(transactionsTable.id, id))
  await checkGiftCardLeft(tx, {
    id,
    accountId: row?.accountId ?? null,
    amountCents: 0,
  })
}

/**
 * A gift card is never spent beyond what is left on it (#941; the database
 * refuses it too, `transactions_gift_card_balance`): its other rows plus
 * this one never go under zero.
 */
async function checkGiftCardLeft(
  tx: Tx,
  entry: { id?: string; accountId: string | null; amountCents: number },
): Promise<void> {
  if (entry.accountId === null) return
  const t = transactionsTable
  const [account] = await tx
    .select({ type: accountsTable.type })
    .from(accountsTable)
    .where(eq(accountsTable.id, entry.accountId))
  if (account?.type !== 'gift_card') return
  const [{ left }] = await tx
    .select({ left: sql<string>`coalesce(sum(${t.amountCents}), 0)` })
    .from(t)
    .where(
      and(
        eq(t.accountId, entry.accountId),
        entry.id === undefined ? undefined : ne(t.id, entry.id),
      ),
    )
  if (Number(left) + entry.amountCents < 0) {
    throw new BadRequestException('More than what is left on the gift card')
  }
}

export async function requireCategory(tx: Tx, id: string) {
  const [category] = await tx
    .select({
      id: categoriesTable.id,
      name: categoriesTable.name,
      kind: categoriesTable.kind,
    })
    .from(categoriesTable)
    .where(eq(categoriesTable.id, id))
    .limit(1)
  if (!category) {
    throw new BadRequestException('categoryId does not match any category')
  }
  return category
}

/** The oldest open checking account, never one followed by its balance alone. */
export async function defaultAccount(tx: Tx): Promise<string> {
  const [account] = await tx
    .select({ id: accountsTable.id })
    .from(accountsTable)
    .where(
      and(
        eq(accountsTable.type, 'checking'),
        eq(accountsTable.balanceOnly, false),
        isNull(accountsTable.archivedAt),
      ),
    )
    .orderBy(asc(accountsTable.createdAt), asc(accountsTable.id))
    .limit(1)
  if (!account) {
    throw new BadRequestException(
      'No checking account: create one or pass accountId',
    )
  }
  return account.id
}

/** A transaction entered by hand has happened: never after today (Paris). */
export function checkDate(day: string, now: Date): string {
  if (day > parisToday(now)) {
    throw new BadRequestException('bookingDate cannot be in the future')
  }
  return day
}

/**
 * Rows grouped by label (trimmed, case ignored) and category, as
 * `manual-suggestions.ts` reads them: the latest spelling, the uses and the
 * last day used.
 */
export function groupLabels(
  rows: {
    label: string | null
    categoryId: string | null
    bookingDate: string
  }[],
): {
  key: string
  label: string
  categoryId: string | null
  uses: number
  lastUsed: string
}[] {
  const groups = new Map<
    string,
    {
      key: string
      label: string
      categoryId: string | null
      uses: number
      lastUsed: string
    }
  >()
  for (const row of rows) {
    const label = row.label?.trim()
    if (!label) continue
    const key = label.toLowerCase()
    const id = `${key}\u0000${row.categoryId ?? ''}`
    const group = groups.get(id)
    if (!group) {
      groups.set(id, {
        key,
        label,
        categoryId: row.categoryId,
        uses: 1,
        lastUsed: row.bookingDate,
      })
      continue
    }
    group.uses += 1
    if (row.bookingDate > group.lastUsed) {
      group.lastUsed = row.bookingDate
      group.label = label
    }
  }
  return [...groups.values()]
}

/** Sign of the amount when no direction is sent. */
export function defaultDirection(kind: TransactionKind): MoneyDirection {
  return kind === 'income' ? 'in' : 'out'
}
