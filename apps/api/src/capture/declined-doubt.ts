import { and, eq, inArray, isNull, ne, sql } from 'drizzle-orm'
import type { DatabaseService } from '#/database/database.service'
import {
  type DeclinedDoubt,
  PENDING_DOUBTS,
  type PendingDoubt,
  transactionsTable,
} from '#/database/schema'
import { cardKey } from './capture-cards'

type Db = DatabaseService['db']
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

/** Paid again within this many minutes: the first one was maybe declined. */
export const PAID_AGAIN_MINUTES = 5

interface ApplePayment {
  id: string
  merchant: string
  amountCents: number
  capturedAmount: string | null
  capturedCurrency: string | null
}

/**
 * Apple Pay tells the phone of a payment the card refused too (#1865): the
 * same amount at the same merchant a few minutes before, whatever the card,
 * was maybe declined. Only marked, since two real identical purchases exist.
 * One the owner already kept stays so. Merchants are compared after reading
 * (they are under the user's key), never in SQL.
 */
export async function markPaidAgain(tx: Tx, paid: ApplePayment) {
  const t = transactionsTable
  const before = await tx
    .select({ id: t.id, merchant: t.rawLabel })
    .from(t)
    .where(
      and(
        eq(t.captureSource, 'apple_pay'),
        ne(t.id, paid.id),
        isNull(t.declinedDoubt),
        eq(t.amountCents, paid.amountCents),
        paid.capturedAmount === null || paid.capturedCurrency === null
          ? isNull(t.capturedAmount)
          : and(
              eq(t.capturedAmount, paid.capturedAmount),
              eq(t.capturedCurrency, paid.capturedCurrency),
            ),
        sql`${t.createdAt} >= now() - make_interval(mins => ${PAID_AGAIN_MINUTES})`,
      ),
    )
  const same = before.filter(
    (row) => cardKey(row.merchant) === cardKey(paid.merchant),
  )
  if (same.length === 0) return
  await tx
    .update(t)
    .set({ declinedDoubt: 'paid_again' })
    .where(
      inArray(
        t.id,
        same.map((row) => row.id),
      ),
    )
}

/** The doubt the owner is asked about; none once he kept the payment. */
export const pendingDoubt = (
  doubt: DeclinedDoubt | null,
): PendingDoubt | null => PENDING_DOUBTS.find((one) => one === doubt) ?? null
