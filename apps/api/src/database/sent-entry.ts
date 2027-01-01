import { eq, sql } from 'drizzle-orm'
import type { DatabaseService } from './database.service'
import { transactionsTable } from './schema'

type Db = DatabaseService['db']
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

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
