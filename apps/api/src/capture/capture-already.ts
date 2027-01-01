import { and, between, eq, notInArray } from 'drizzle-orm'
import { addDays } from '#/common/calendar'
import { MANUAL_MATCH_TOLERANCE_DAYS } from '#/common/match-tolerance'
import { transactionsTable } from '#/database/schema'
import { significantTokens, tokenOverlap } from '#/imports'
import type { DatabaseService } from '#/database/database.service'

type Db = DatabaseService['db']
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

/** A payment read from an image, as its row would hold it. */
interface SeenPayment {
  accountId: string
  day: string
  amountCents: number
  capturedAmount: string | null
  capturedCurrency: string | null
  merchant: string
}

/**
 * Share of the shorter name's words the other must hold: all of them, as
 * « Café du Coin » is not « Boulangerie du Coin ». A payment missed here is
 * noted twice and seen in « Paiements notés »; one skipped wrongly is lost.
 */
const SAME_MERCHANT_SHARE = 1

/**
 * Whether a label names the payment's merchant: every word of the shorter
 * one in the other (« Paul » and « PAIEMENT CB 1512 PARIS PAUL »). A
 * merchant without such words only matches a row of the very same day.
 */
function namesMerchant(
  merchant: string,
  labels: readonly (string | null)[],
  sameDay: boolean,
): boolean {
  const words = significantTokens(merchant)
  if (words.size === 0) return sameDay
  return labels.some(
    (label) =>
      label !== null &&
      tokenOverlap(words, significantTokens(label)) >= SAME_MERCHANT_SHARE,
  )
}

/**
 * A row already there for this payment (#1020): captured another way, or
 * imported from the statement, on the same account with the same amount,
 * a few days apart at most (a card payment is booked later), naming the
 * same merchant. Rows in `taken` were already matched or written by this
 * call: one row stands for one payment. Labels are compared after reading
 * (they are under the user's key), never in SQL.
 */
export async function rowAlreadyThere(
  tx: Tx,
  payment: SeenPayment,
  taken: readonly string[],
): Promise<string | null> {
  const t = transactionsTable
  const amount =
    payment.capturedAmount === null || payment.capturedCurrency === null
      ? eq(t.amountCents, payment.amountCents)
      : and(
          eq(t.capturedCurrency, payment.capturedCurrency),
          eq(t.capturedAmount, payment.capturedAmount),
        )
  const rows = await tx
    .select({
      id: t.id,
      day: t.bookingDate,
      rawLabel: t.rawLabel,
      merchant: t.merchant,
    })
    .from(t)
    .where(
      and(
        eq(t.accountId, payment.accountId),
        amount,
        between(
          t.bookingDate,
          addDays(payment.day, -MANUAL_MATCH_TOLERANCE_DAYS),
          addDays(payment.day, MANUAL_MATCH_TOLERANCE_DAYS),
        ),
        taken.length > 0 ? notInArray(t.id, [...taken]) : undefined,
      ),
    )
  const found = rows.find((row) =>
    namesMerchant(
      payment.merchant,
      [row.rawLabel, row.merchant],
      row.day === payment.day,
    ),
  )
  return found?.id ?? null
}
