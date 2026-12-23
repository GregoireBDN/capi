import { and, eq, gte, isNull, lt, or } from 'drizzle-orm'
import { addDays } from '#/common/calendar'
import { bankConnectionAccountsTable } from '#/database/schema'
import type { Tx } from '#/imports/import-detail'

const feeds = bankConnectionAccountsTable

/**
 * The account's bank connection has read up to `day` (#1313): only once its
 * rows are written, or when they all were already. Never moves back.
 */
export async function advanceFeed(
  tx: Tx,
  accountId: string,
  day: string,
): Promise<void> {
  await tx
    .update(feeds)
    .set({ lastReadOn: day })
    .where(
      and(
        eq(feeds.accountId, accountId),
        or(isNull(feeds.lastReadOn), lt(feeds.lastReadOn, day)),
      ),
    )
}

/** An undone read: its days, from `firstDay`, are to be read again. */
export async function rewindFeed(
  tx: Tx,
  accountId: string,
  firstDay: string,
): Promise<void> {
  await tx
    .update(feeds)
    .set({ lastReadOn: addDays(firstDay, -1) })
    .where(and(eq(feeds.accountId, accountId), gte(feeds.lastReadOn, firstDay)))
}
