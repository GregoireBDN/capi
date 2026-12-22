import { and, eq, gte } from 'drizzle-orm'
import { addMonths } from '#/common/calendar'
import {
  receivablePaymentsTable,
  receivablesTable,
  transactionsTable,
} from '#/database/schema'
import type { Executor } from './owed-store'
import { learnedRepaymentDay } from './repayment-day.rules'

/** How far back the repayments a day is learned from go. */
const LOOKBACK_MONTHS = 12

/**
 * Each contact's usual repayment day (#1245), learned from the transfers
 * linked as their repayments over the last year; a contact without any is
 * left out.
 */
export async function learnedRepaymentDays(
  executor: Executor,
  today: string,
): Promise<Map<string, number>> {
  const p = receivablePaymentsTable
  const r = receivablesTable
  const t = transactionsTable
  const rows = await executor
    .selectDistinct({ contactId: r.contactId, date: t.bookingDate })
    .from(p)
    .innerJoin(r, eq(r.id, p.receivableId))
    .innerJoin(t, eq(t.id, p.transactionId))
    .where(
      and(
        eq(r.direction, 'owed_to_me'),
        gte(t.bookingDate, addMonths(today, -LOOKBACK_MONTHS)),
      ),
    )
  const dates = new Map<string, string[]>()
  for (const row of rows) {
    dates.set(row.contactId, [...(dates.get(row.contactId) ?? []), row.date])
  }
  const days = new Map<string, number>()
  for (const [contactId, list] of dates) {
    const day = learnedRepaymentDay(list)
    if (day !== null) days.set(contactId, day)
  }
  return days
}
