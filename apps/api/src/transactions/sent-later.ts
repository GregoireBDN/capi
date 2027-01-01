import { eq, sql } from 'drizzle-orm'
import type { DatabaseService } from '#/database/database.service'
import { transactionsTable } from '#/database/schema'

type Db = DatabaseService['db']
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

/** What the row of an entry holds, once checked. */
interface PlacedEntry {
  accountId: string
  bookingDate: string
  amountCents: number
}

/** An entry noted without a connection and sent later (#1293). */
export interface SentLater {
  /** Whether the row waits in « Paiements notés ». */
  toConfirm: (tx: Tx, entry: PlacedEntry) => Promise<boolean>
}

/**
 * The row already written with this key, if any. Two sends of one key at
 * the same time: the second waits here for the first, until the request's
 * transaction ends.
 */
export async function sentEntry(db: Db | Tx, key: string) {
  await db.execute(
    sql`select pg_advisory_xact_lock(hashtextextended(app_user_id()::text || ${key}, 0))`,
  )
  const [sent] = await db
    .select({
      id: transactionsTable.id,
      toConfirm: transactionsTable.toConfirm,
    })
    .from(transactionsTable)
    .where(eq(transactionsTable.captureKey, key))
  return sent
}

/** The columns an entry sent later carries, none for one added online. */
export async function sentLaterColumns(
  tx: Tx,
  later: SentLater | undefined,
  entry: PlacedEntry,
) {
  if (!later) return {}
  return {
    captureSource: 'offline' as const,
    toConfirm: await later.toConfirm(tx, entry),
  }
}
