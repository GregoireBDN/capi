import { and, asc, eq, sql } from 'drizzle-orm'
import {
  receivableAdvancesTable,
  receivablePaymentsTable,
  receivablesTable,
  transactionsTable,
} from '#/database/schema'
import type { Executor } from './owed-store'

/**
 * Turns what a contact paid ahead for a shared charge (#1038) into the
 * repayment of the charge's receivable once the charge is booked: each
 * advance of an item, contact and month whose charge of that month carries
 * her receivable with something left, oldest first, up to what is left. An
 * advance used whole goes, one used in part keeps the rest (held for her if
 * no charge takes it). Idempotent; returns how many cents were applied.
 */
export async function applyAdvances(executor: Executor): Promise<number> {
  const a = receivableAdvancesTable
  const r = receivablesTable
  const p = receivablePaymentsTable
  const pairs = await executor
    .select({
      advance: a,
      receivableId: r.id,
      leftCents:
        sql<number>`(${r.amountCents} - ${r.forgivenCents} - coalesce((select sum(${p.amountCents}) from ${p} where ${p.receivableId} = ${r.id}), 0))::bigint`.mapWith(
          Number,
        ),
    })
    .from(a)
    .innerJoin(
      r,
      and(
        eq(r.recurringItemId, a.recurringItemId),
        eq(r.contactId, a.contactId),
        eq(r.direction, 'owed_to_me'),
      ),
    )
    .innerJoin(
      transactionsTable,
      and(
        eq(transactionsTable.id, r.transactionId),
        sql`date_trunc('month', ${transactionsTable.bookingDate})::date = ${a.dueMonth}`,
      ),
    )
    .orderBy(asc(a.paidOn), asc(a.createdAt), asc(a.id), asc(r.id))
  let applied = 0
  const usedOn = new Map<string, number>()
  const usedOf = new Map<string, number>()
  for (const { advance, receivableId, leftCents } of pairs) {
    const left = leftCents - (usedOn.get(receivableId) ?? 0)
    const free = advance.amountCents - (usedOf.get(advance.id) ?? 0)
    const used = Math.min(left, free)
    if (used <= 0) continue
    await executor.insert(p).values({
      receivableId,
      transactionId: advance.transactionId,
      splitId: advance.splitId,
      amountCents: used,
      paidOn: advance.paidOn,
    })
    usedOn.set(receivableId, (usedOn.get(receivableId) ?? 0) + used)
    usedOf.set(advance.id, advance.amountCents - free + used)
    applied += used
  }
  for (const [id, used] of usedOf) {
    const advance = pairs.find((pair) => pair.advance.id === id)!.advance
    if (used === advance.amountCents) {
      await executor.delete(a).where(eq(a.id, id))
    } else {
      await executor
        .update(a)
        .set({ amountCents: advance.amountCents - used })
        .where(eq(a.id, id))
    }
  }
  return applied
}
