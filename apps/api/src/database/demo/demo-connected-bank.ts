import { and, eq } from 'drizzle-orm'
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import { addDays, parisToday } from '#/common/calendar'
import { env } from '#/config/env'
import type * as schema from '#/database/schema'
import {
  accountsTable,
  bankConnectionAccountsTable,
  bankConnectionsTable,
} from '#/database/schema'
import {
  DEMO_BANK_PROVIDER,
  demoAccountRef,
  demoConsentRef,
} from './connected-bank'
import { DATA_LAG_DAYS } from './demo-constants'
import { isDemoDatabase } from './guard'

const BANK = 'CIC'
/** Soon, so what warns before a consent ends (#1315) shows too. */
const DAYS_LEFT = 5

/**
 * The checking account fed by the demo bank (#1314), read up to its last
 * statement. Only where that bank exists: staging and previews.
 */
export async function seedDemoBankConnection(
  db: PostgresJsDatabase<typeof schema>,
  userId: string,
  today: string = parisToday(),
): Promise<void> {
  if (!isDemoDatabase(env.DATABASE_URL, env.DEMO_STAGING_DATABASE)) return
  const [checking] = await db
    .select({ id: accountsTable.id })
    .from(accountsTable)
    .where(
      and(
        eq(accountsTable.userId, userId),
        eq(accountsTable.type, 'checking'),
        eq(accountsTable.institution, BANK),
      ),
    )
  if (!checking) return
  const [connection] = await db
    .insert(bankConnectionsTable)
    .values({
      provider: DEMO_BANK_PROVIDER,
      bankName: BANK,
      bankCountry: 'FR',
      state: 'active',
      consentRef: demoConsentRef(BANK),
      validUntil: new Date(`${addDays(today, DAYS_LEFT)}T12:00:00Z`),
    })
    .returning({ id: bankConnectionsTable.id })
  const account = (kind: 'checking' | 'savings') => ({
    connectionId: connection.id,
    accountRef: demoAccountRef(BANK, kind),
    stableRef: demoAccountRef(BANK, kind),
    kind,
    currency: 'EUR',
  })
  await db.insert(bankConnectionAccountsTable).values([
    {
      ...account('checking'),
      accountId: checking.id,
      lastReadOn: addDays(today, -DATA_LAG_DAYS),
    },
    { ...account('savings'), accountId: null, lastReadOn: null },
  ])
}
