import { sql } from 'drizzle-orm'
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import type * as schema from '#/database/schema'
import { envelopeLinePaymentsTable, transactionsTable } from '#/database/schema'

/**
 * The plane tickets, paid by the summer envelope (its month's budget line)
 * and shown as paid on its « Avion » estimate line (#940 follow-up).
 */
export async function payPlaneTickets(
  db: PostgresJsDatabase<typeof schema>,
  envelopes: {
    attach(id: string, dto: { transactionId: string }): Promise<unknown>
  },
  summer: { id: string; estimate: { lines: { id: string }[] } | null },
) {
  const [tickets] = await db
    .select({ id: transactionsTable.id })
    .from(transactionsTable)
    .where(sql`${transactionsTable.rawLabel} like '%AIR FRANCE%'`)
    .limit(1)
  const plane = summer.estimate?.lines[0]
  if (!tickets || !plane) return
  await envelopes.attach(summer.id, { transactionId: tickets.id })
  await db
    .insert(envelopeLinePaymentsTable)
    .values({ lineId: plane.id, transactionId: tickets.id })
}
