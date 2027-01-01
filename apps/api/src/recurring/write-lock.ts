import { sql } from 'drizzle-orm'
import type { Executor } from './series-transactions'

/**
 * Makes the user's writes of recurring items wait in turn, until the
 * transaction ends (#1748). Each one reads an item or looks for its series
 * before writing: two at once decided on what the other was changing, and a
 * unique key, a check or a deadlock refused the second with a 500. Taken
 * before any row is locked; taken twice, it holds once.
 */
export async function lockRecurring(tx: Executor): Promise<void> {
  await tx.execute(
    sql`select pg_advisory_xact_lock(hashtextextended(app_user_id()::text || ':recurring', 0))`,
  )
}
