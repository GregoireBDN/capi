import { sql } from 'drizzle-orm'
import type { DatabaseService } from '#/database/database.service'

/** What the « Mes données » screen shows before the download. */
export interface DataExportSummary {
  accounts: number
  transactions: number
  budgets: number
  envelopes: number
  receivables: number
  investments: number
  /** The first operation's day (`YYYY-MM-DD`), null with none. */
  since: string | null
}

/** The second lock: never row-level security alone (see the service). */
const MINE = sql`user_id = app_user_id()`

type Counts = Exclude<keyof DataExportSummary, 'since'>

/** Counts what the archive will hold, and since when (#548, #1784). */
export async function readSummary(
  db: DatabaseService['db'],
): Promise<DataExportSummary> {
  const [row] = await db.execute<
    Record<Counts, string> & { since: string | null }
  >(sql`
    select
      (select count(*) from accounts where ${MINE}) as accounts,
      (select count(*) from transactions where ${MINE}) as transactions,
      (select count(*) from budgets where ${MINE}) as budgets,
      (select count(*) from envelopes where ${MINE}) as envelopes,
      (select count(*) from receivables where ${MINE}) as receivables,
      (select count(*) from crypto_holdings where ${MINE})
        + (select count(distinct (s.account_id, l.security_id))
             from position_lines l
             join position_statements s on s.id = l.statement_id
            where l.user_id = app_user_id())
        as investments,
      (select min(booking_date)::text from transactions where ${MINE}) as since
  `)
  return {
    accounts: Number(row.accounts),
    transactions: Number(row.transactions),
    budgets: Number(row.budgets),
    envelopes: Number(row.envelopes),
    receivables: Number(row.receivables),
    investments: Number(row.investments),
    since: row.since,
  }
}
