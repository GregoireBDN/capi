import { and, asc, between, eq, ne } from 'drizzle-orm'
import type { DatabaseService } from '#/database/database.service'
import {
  bankConnectionAccountsTable,
  importsTable,
  transactionsTable,
} from '#/database/schema'
import type { BankOperation, DayRange } from '../bank-connector'

/** What the files of the account a demo bank account feeds hold, by day. */
export type DemoHistory = (
  account: string,
  days: DayRange,
) => Promise<BankOperation[]>

/**
 * The demo bank knows the days the demo account's files hold, so an account
 * that changes source is compared with something like itself (#1526).
 */
export function demoHistory(database: DatabaseService): DemoHistory {
  return async (account, { from, to }) => {
    const { db } = database
    // The references are encrypted: compared here, never in SQL.
    const feeds = await db.select().from(bankConnectionAccountsTable)
    const feed = feeds.find(({ accountRef }) => accountRef === account)
    if (!feed?.accountId) return []
    const t = transactionsTable
    const rows = await db
      .select({
        bookingDate: t.bookingDate,
        amountCents: t.amountCents,
        label: t.rawLabel,
      })
      .from(t)
      .innerJoin(importsTable, eq(importsTable.id, t.importId))
      .where(
        and(
          eq(t.accountId, feed.accountId),
          ne(importsTable.source, 'bank_connection'),
          between(t.bookingDate, from, to),
        ),
      )
      .orderBy(asc(t.bookingDate), asc(t.id))
    return rows.map((row) => ({
      ...row,
      valueDate: row.bookingDate,
      balanceAfterCents: null,
    }))
  }
}
