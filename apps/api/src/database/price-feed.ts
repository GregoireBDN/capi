import { sql } from 'drizzle-orm'
import type { DatabaseTransaction } from './database.service'

type Executor = {
  transaction<T>(fn: (tx: DatabaseTransaction) => Promise<T>): Promise<T>
}

/**
 * Runs `write` as the price feed (#821): in a transaction (a savepoint
 * inside another) that names no user, which the shared price tables
 * (`crypto_prices`, `crypto_price_history`) require of every write, so a
 * user's request never changes the prices everyone reads. The feed already
 * runs outside any owner's transaction; this also holds inside a spec's.
 * The user named before is named again once `write` is done (a failure
 * rolls the savepoint back, and the setting with it).
 */
export function asPriceFeed<T>(
  db: Executor,
  write: (tx: DatabaseTransaction) => Promise<T>,
): Promise<T> {
  return db.transaction(async (tx) => {
    const [row] = await tx.execute<{ previous: string | null }>(
      sql`select current_setting('app.user_id', true) as previous`,
    )
    await tx.execute(sql`select set_config('app.user_id', '', true)`)
    const result = await write(tx)
    await tx.execute(
      sql`select set_config('app.user_id', ${row?.previous ?? ''}, true)`,
    )
    return result
  })
}
