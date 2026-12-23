import { and, eq, exists, isNull, ne } from 'drizzle-orm'
import { addDays, parisToday } from '#/common/calendar'
import type { DatabaseService } from '#/database/database.service'
import {
  accountsTable,
  bankConnectionAccountsTable,
  bankConnectionsTable,
} from '#/database/schema'
import { consentIsOver } from './consent-state'

/** A consent is told about this many days before its last day (#1315). */
const RENEWAL_NOTICE_DAYS = 7

/** A consent to renew: its connection, its bank, its last day (Paris). */
export interface ConsentToRenew {
  id: string
  bankName: string
  endsOn: string
  ended: boolean
}

/**
 * The current owner's consents over, or ending within a week, soonest first.
 * Only those that feed an open account: nothing stops when another one ends.
 * One renewed ends months later, so it leaves the list by itself.
 */
export async function consentsToRenew(
  db: DatabaseService['db'],
  now: Date,
): Promise<ConsentToRenew[]> {
  const c = bankConnectionsTable
  const fed = bankConnectionAccountsTable
  const rows = await db
    .select({
      id: c.id,
      bankName: c.bankName,
      state: c.state,
      validUntil: c.validUntil,
    })
    .from(c)
    .where(
      and(
        ne(c.state, 'pending'),
        exists(
          db
            .select({ id: fed.id })
            .from(fed)
            .innerJoin(accountsTable, eq(accountsTable.id, fed.accountId))
            .where(
              and(eq(fed.connectionId, c.id), isNull(accountsTable.archivedAt)),
            ),
        ),
      ),
    )
  const lastDay = addDays(parisToday(now), RENEWAL_NOTICE_DAYS)
  return rows
    .map((row) => ({
      id: row.id,
      bankName: row.bankName,
      endsOn: parisToday(row.validUntil!),
      ended: consentIsOver(row, now),
    }))
    .filter(({ ended, endsOn }) => ended || endsOn <= lastDay)
    .sort((a, b) => a.endsOn.localeCompare(b.endsOn))
}
