import { and, desc, eq, isNotNull } from 'drizzle-orm'
import { bankConnectionAccountsTable, importsTable } from '#/database/schema'
import type { Executor } from '#/imports/import-detail'

/**
 * Whether a file is the account's first since it left its bank (#1526): no
 * connection feeds it any more, and its last confirmed import is a read.
 */
export async function hasLeftBank(
  executor: Executor,
  accountId: string,
): Promise<boolean> {
  const feeds = bankConnectionAccountsTable
  const [feed] = await executor
    .select({ id: feeds.id })
    .from(feeds)
    .where(eq(feeds.accountId, accountId))
  if (feed) return false
  const [last] = await executor
    .select({ source: importsTable.source })
    .from(importsTable)
    .where(
      and(
        eq(importsTable.accountId, accountId),
        isNotNull(importsTable.committedAt),
      ),
    )
    .orderBy(desc(importsTable.committedAt))
    .limit(1)
  return last?.source === 'bank_connection'
}
