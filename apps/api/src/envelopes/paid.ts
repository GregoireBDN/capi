import { and, asc, eq, gte, inArray, lt, sql } from 'drizzle-orm'
import { monthOf } from '#/common/calendar'
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import type * as schema from '#/database/schema'
import { blankInJob } from '#/database/schema/encrypted'
import {
  envelopeMovementsTable,
  envelopesTable,
  transactionLinesView,
  transactionSplitsTable,
  transactionsTable,
} from '#/database/schema'
import { attributeSpend, type PaidLine } from './attribution.rules'

type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]
type Executor = Db | Tx

export interface EnvelopePaidRow {
  /** `YYYY-MM` of the expense's booking day. */
  month: string
  envelopeId: string
  envelopeName: string
  envelopeIcon: string | null
  envelopeColor: string | null
  categoryId: string | null
  /** Positive cents paid by the envelope (a refund is negative). */
  paidCents: number
}

/**
 * What envelopes paid of the expenses booked from `from` (included) to
 * `until` (excluded), per month, envelope and category.
 */
export async function envelopePaid(
  executor: Executor,
  from: string,
  until: string,
): Promise<EnvelopePaidRow[]> {
  const m = envelopeMovementsTable
  const t = transactionsTable
  const spends = await executor
    .select({
      transactionId: t.id,
      bookingDate: t.bookingDate,
      amountCents: m.amountCents,
      envelopeId: envelopesTable.id,
      envelopeName: blankInJob(envelopesTable.name),
      envelopeIcon: envelopesTable.icon,
      envelopeColor: envelopesTable.color,
    })
    .from(m)
    .innerJoin(t, eq(t.id, m.transactionId))
    .innerJoin(envelopesTable, eq(envelopesTable.id, m.envelopeId))
    .where(
      and(
        eq(m.reason, 'spend'),
        gte(t.bookingDate, from),
        lt(t.bookingDate, until),
      ),
    )
  if (spends.length === 0) return []

  const l = transactionLinesView
  const s = transactionSplitsTable
  const lineRows = await executor
    .select({
      id: l.id,
      categoryId: l.categoryId,
      amountCents: l.amountCents,
    })
    .from(l)
    .leftJoin(s, eq(s.id, l.splitId))
    .where(
      and(
        inArray(
          l.id,
          spends.map((spend) => spend.transactionId),
        ),
        eq(l.kind, 'expense'),
      ),
    )
    .orderBy(asc(l.id), sql`coalesce(${s.position}, 0)`)
  const lines = new Map<string, PaidLine[]>()
  for (const row of lineRows) {
    const list = lines.get(row.id) ?? []
    list.push({ categoryId: row.categoryId, amountCents: row.amountCents })
    lines.set(row.id, list)
  }

  const out: EnvelopePaidRow[] = []
  for (const spend of spends) {
    for (const part of attributeSpend(
      spend.amountCents,
      lines.get(spend.transactionId) ?? [],
    )) {
      out.push({
        month: monthOf(spend.bookingDate),
        envelopeId: spend.envelopeId,
        envelopeName: spend.envelopeName,
        envelopeIcon: spend.envelopeIcon,
        envelopeColor: spend.envelopeColor,
        categoryId: part.categoryId,
        paidCents: part.paidCents,
      })
    }
  }
  return out
}
