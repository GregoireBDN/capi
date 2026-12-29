import { count, sql } from 'drizzle-orm'
import type { DatabaseService } from '#/database/database.service'
import { setOwner } from '#/database/owner-scope'
import { accountsTable } from '#/database/schema'

/** All the admin ever reads of a user's accounts: how many, since when. */
export interface AccountFacts {
  count: number
  /** The day the first one was added, Europe/Paris; null without any. */
  firstOn: string | null
}

/**
 * How many accounts each user has and since when: read as that user, one
 * after the other in one read-only transaction, so row-level security applies
 * as for their own requests and only these two facts leave the database.
 */
export async function accountFacts(
  db: DatabaseService['db'],
  userIds: readonly string[],
): Promise<Map<string, AccountFacts>> {
  const facts = new Map<string, AccountFacts>()
  if (userIds.length === 0) return facts
  await db.transaction(async (tx) => {
    const [before] = await tx.execute<{ owner: string | null }>(
      sql`select current_setting('app.user_id', true) as owner`,
    )
    for (const userId of userIds) {
      await setOwner(tx, userId)
      const [row] = await tx
        .select({
          count: count(),
          firstOn: sql<
            string | null
          >`min((${accountsTable.createdAt} at time zone 'Europe/Paris')::date)::text`,
        })
        .from(accountsTable)
      facts.set(userId, row ?? { count: 0, firstOn: null })
    }
    // Back to whoever the transaction was for (none on this route).
    await tx.execute(
      sql`select set_config('app.user_id', ${before?.owner ?? ''}, true)`,
    )
  })
  return facts
}
