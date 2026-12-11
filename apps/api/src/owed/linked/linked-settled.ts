import { and, eq, sql } from 'drizzle-orm'
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import * as schema from '#/database/schema'
import {
  receivablePaymentsTable,
  receivablesTable,
  transactionsTable,
} from '#/database/schema'

/**
 * What each side of a link holds as settled on its receivables: its own
 * repayments, the part let go, and what the other side settled, mirrored
 * here (#561, #705). Never logs amounts.
 */

type Db = PostgresJsDatabase<typeof schema>
export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]
type Executor = Db | Tx

/** One sync run: its transaction, its user, its day and instant. */
export interface Run {
  tx: Tx
  me: string
  today: string
  now: Date
}

/** What one side holds as settled on one of its receivables. */
export interface Settled {
  receivableId: string
  transactionId: string
  amountCents: number
  forgivenCents: number
  bookingDate: string
  /** Its own repayments (transfers, « Réglé autrement », offsets). */
  realCents: number
  /** What the other side settled, mirrored here. */
  mirroredCents: number
}

/** What the other side repaid, within what is left on this side. */
export function mirroredOf(own: Settled, repaidCents: number): number {
  return Math.max(
    0,
    Math.min(
      repaidCents - own.realCents,
      own.amountCents - own.realCents - own.forgivenCents,
    ),
  )
}

/** Sets the part let go on a receivable to `cents`. */
export async function setForgiven(
  run: Run,
  own: Settled,
  cents: number,
): Promise<void> {
  await run.tx
    .update(receivablesTable)
    .set({
      forgivenCents: cents,
      forgivenAt: cents > 0 ? run.now : null,
      forgivenNote: null,
    })
    .where(eq(receivablesTable.id, own.receivableId))
  own.forgivenCents = cents
}

/**
 * Sets what this side holds as settled by the other to `target` cents: one
 * mirrored repayment, rewritten only when it changes.
 */
export async function setMirrored(
  run: Run,
  own: Settled,
  target: number,
): Promise<void> {
  if (target === own.mirroredCents) return
  await run.tx
    .delete(receivablePaymentsTable)
    .where(
      and(
        eq(receivablePaymentsTable.receivableId, own.receivableId),
        eq(receivablePaymentsTable.mirrored, true),
      ),
    )
  if (target > 0) {
    await run.tx.insert(receivablePaymentsTable).values({
      receivableId: own.receivableId,
      amountCents: target,
      paidOn: run.today,
      mirrored: true,
    })
  }
  own.mirroredCents = target
}

/** What one side holds as settled on `receivableId`, locked. */
export async function settledOn(
  tx: Tx,
  receivableId: string,
): Promise<Settled | undefined> {
  const [row] = await tx
    .select({
      receivableId: receivablesTable.id,
      transactionId: receivablesTable.transactionId,
      amountCents: receivablesTable.amountCents,
      forgivenCents: receivablesTable.forgivenCents,
      bookingDate: transactionsTable.bookingDate,
      realCents:
        sql<number>`coalesce((select sum(p.amount_cents) from ${receivablePaymentsTable} p where p.receivable_id = ${receivablesTable.id} and not p.mirrored), 0)`.mapWith(
          Number,
        ),
      mirroredCents:
        sql<number>`coalesce((select sum(p.amount_cents) from ${receivablePaymentsTable} p where p.receivable_id = ${receivablesTable.id} and p.mirrored), 0)`.mapWith(
          Number,
        ),
    })
    .from(receivablesTable)
    .innerJoin(
      transactionsTable,
      eq(transactionsTable.id, receivablesTable.transactionId),
    )
    .where(eq(receivablesTable.id, receivableId))
    .for('update', { of: receivablesTable })
  return row
}

/**
 * Makes room for a repayment of the user's own on a receivable where the
 * other side's settlement was mirrored: the mirrored part gives way first,
 * since the real one replaces it (`linkRepayment`).
 */
export async function giveWayToRepayment(
  executor: Executor,
  receivableId: string,
  cents: number,
): Promise<number> {
  const mirrored = await executor
    .select({
      id: receivablePaymentsTable.id,
      amountCents: receivablePaymentsTable.amountCents,
    })
    .from(receivablePaymentsTable)
    .where(
      and(
        eq(receivablePaymentsTable.receivableId, receivableId),
        eq(receivablePaymentsTable.mirrored, true),
      ),
    )
  let freed = 0
  for (const payment of mirrored) {
    if (freed >= cents) break
    const take = Math.min(payment.amountCents, cents - freed)
    if (take === payment.amountCents) {
      await executor
        .delete(receivablePaymentsTable)
        .where(eq(receivablePaymentsTable.id, payment.id))
    } else {
      await executor
        .update(receivablePaymentsTable)
        .set({ amountCents: payment.amountCents - take })
        .where(eq(receivablePaymentsTable.id, payment.id))
    }
    freed += take
  }
  return freed
}
