import { randomUUID } from 'node:crypto'
import { BadRequestException } from '@nestjs/common'
import { and, eq, gt, inArray, isNull, lt, sql } from 'drizzle-orm'
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import { addDays } from '#/common/calendar'
import type * as schema from '#/database/schema'
import {
  accountsTable,
  categoriesTable,
  type SelectAccount,
  transactionsTable,
} from '#/database/schema'

type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]
type Executor = Db | Tx

/** Income category of a gift card's credit (seeded, #941). */
export const GIFT_CARD_CREDIT_SLUG = 'gift_cards'
/** Expense category of what was left on a card the day it expired. */
export const GIFT_CARD_LOST_SLUG = 'gift_card_lost'

/** The longest a gift card may run: 10 years. */
const MAX_EXPIRY_YEARS = 10

export function isGiftCard(account: Pick<SelectAccount, 'type'>): boolean {
  return account.type === 'gift_card'
}

/**
 * A manual row's dedupe hash: random, never one an import can produce
 * (`manualDedupeHash` of the transactions module, which this module can't
 * import: transactions depend on accounts).
 */
function manualHash(): string {
  return `manual:${randomUUID()}`
}

/**
 * What creating a gift card asks (#941): its amount, given as `balanceCents`,
 * and an expiry date neither past nor too far. Other accounts never expire.
 */
export function checkGiftCardSetup(
  dto: { type: string; balanceCents?: number; expiresOn?: string | null },
  today: string,
): void {
  if (dto.type !== 'gift_card') {
    if (dto.expiresOn != null) {
      throw new BadRequestException('Only a gift card expires')
    }
    return
  }
  if (dto.balanceCents === undefined || dto.balanceCents <= 0) {
    throw new BadRequestException('A gift card is created with its amount')
  }
  if (dto.expiresOn != null) checkExpiry(dto.expiresOn, today)
}

/** An expiry date is today or later, within ten years. */
export function checkExpiry(expiresOn: string, today: string): void {
  const limit = `${Number(today.slice(0, 4)) + MAX_EXPIRY_YEARS}${today.slice(4)}`
  if (expiresOn < today || expiresOn > limit) {
    throw new BadRequestException(
      'The expiry date is between today and ten years from now',
    )
  }
}

/**
 * The user's category of `slug` and `kind` (seeded for every user), or null
 * when they deleted it: the row then waits in « À revoir ».
 */
async function defaultCategory(
  tx: Tx,
  slug: string,
  kind: 'income' | 'expense',
): Promise<string | null> {
  const c = categoriesTable
  const [found] = await tx
    .select({ id: c.id })
    .from(c)
    .where(and(eq(c.slug, slug), eq(c.kind, kind)))
    .limit(1)
  return found?.id ?? null
}

/**
 * The card's credit (#941): income in « Cartes cadeaux », entered by hand on
 * the day it was created, one-off (the database sees to it).
 */
export async function insertGiftCardCredit(
  tx: Tx,
  account: Pick<SelectAccount, 'id' | 'name' | 'institution'>,
  amountCents: number,
  bookingDate: string,
): Promise<void> {
  const categoryId = await defaultCategory(tx, GIFT_CARD_CREDIT_SLUG, 'income')
  await tx.insert(transactionsTable).values({
    accountId: account.id,
    bookingDate,
    amountCents,
    rawLabel: `Carte cadeau ${account.institution ?? account.name}`,
    kind: 'income',
    categoryId,
    needsReview: categoryId === null,
    isOneOff: true,
    manual: true,
    dedupeHash: manualHash(),
  })
}

/**
 * What was put on each gift card (the sum of its credits), for « sur
 * 200 € ». Null for every other account.
 */
export async function loadGiftCardCredits(
  executor: Executor,
  accounts: Pick<SelectAccount, 'id' | 'type'>[],
): Promise<Map<string, number>> {
  const ids = accounts.filter(isGiftCard).map((a) => a.id)
  if (ids.length === 0) return new Map()
  const t = transactionsTable
  const rows = await executor
    .select({
      accountId: t.accountId,
      credit: sql<string>`sum(${t.amountCents})`,
    })
    .from(t)
    .where(and(inArray(t.accountId, ids), gt(t.amountCents, 0)))
    .groupBy(t.accountId)
  return new Map(
    rows.flatMap((row) =>
      row.accountId === null ? [] : [[row.accountId, Number(row.credit)]],
    ),
  )
}

/**
 * Closes the current owner's open gift cards past their expiry date (#941):
 * what is left is written off as a one-off « Carte cadeau perdue » expense
 * on the expiry date's next day, which brings the card to zero and archives
 * it (database trigger `transactions_gift_card_balance`); an empty one is
 * archived. Returns how many cards were closed.
 */
export async function closeExpiredGiftCards(
  db: Db,
  today: string,
): Promise<number> {
  return db.transaction(async (tx) => {
    const a = accountsTable
    const t = transactionsTable
    const due = await tx
      .select({ id: a.id, expiresOn: a.expiresOn })
      .from(a)
      .where(
        and(
          eq(a.type, 'gift_card'),
          isNull(a.archivedAt),
          lt(a.expiresOn, today),
        ),
      )
      .for('update')
    const ids = due.map((card) => card.id)
    const lefts =
      ids.length === 0
        ? []
        : await tx
            .select({
              accountId: t.accountId,
              left: sql<string>`sum(${t.amountCents})`,
            })
            .from(t)
            .where(inArray(t.accountId, ids))
            .groupBy(t.accountId)
    const leftOf = new Map(lefts.map((row) => [row.accountId, Number(row.left)]))
    for (const card of due) {
      const left = leftOf.get(card.id) ?? 0
      if (left > 0) {
        const categoryId = await defaultCategory(
          tx,
          GIFT_CARD_LOST_SLUG,
          'expense',
        )
        await tx.insert(t).values({
          accountId: card.id,
          bookingDate: addDays(card.expiresOn as string, 1),
          amountCents: -left,
          rawLabel: 'Carte cadeau expirée',
          kind: 'expense',
          categoryId,
          needsReview: categoryId === null,
          isOneOff: true,
          manual: true,
          dedupeHash: manualHash(),
        })
      }
      await tx
        .update(a)
        .set({ archivedAt: sql`coalesce(${a.archivedAt}, now())` })
        .where(eq(a.id, card.id))
    }
    return due.length
  })
}
