import { eq } from 'drizzle-orm'
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import { CategorizationRulesService } from '#/categories/categorization-rules.service'
import type { DatabaseService } from '#/database/database.service'
import type * as schema from '#/database/schema'
import {
  accountsTable,
  bankConnectionAccountsTable,
  transactionsTable,
} from '#/database/schema'
import { asSpecOwner } from '#/database/testing/spec-owner'
import { ConnectionImports } from '#/imports'
import { ImportsService } from '#/imports/imports.service'
import { ImportProfilesService } from '#/imports/profiles/import-profiles.service'
import { BankConnectionsService } from '../bank-connections.service'
import type { BankOperation } from '../bank-connector'
import { BankFeedsService } from '../bank-feeds.service'
import { BankSyncService } from '../bank-sync.service'
import { FakeBank, fakeConsents } from './fake-bank'

/**
 * An account fed by a provider played in memory, for the specs that read it
 * (#1313, #1526). Synthetic data only, each test rolled back.
 */

type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

const ROLLBACK = Symbol('rollback')
export const NOW = new Date('2026-12-23T12:00:00Z')
export const YESTERDAY = '2026-12-22'

export const operation = (
  bookingDate: string,
  amountCents: number,
  label: string,
): BankOperation => ({
  bookingDate,
  valueDate: bookingDate,
  amountCents,
  balanceAfterCents: null,
  label,
})

const BAKERY = operation('2026-12-20', -450, 'BOULANGERIE FICTIVE PARIS')
export const OPERATIONS = [
  operation('2026-12-18', -2_000, 'FAUXMARCHE LYON'),
  // The same payment twice on one day is two payments.
  BAKERY,
  BAKERY,
  operation('2026-12-21', 150_000, 'SALAIRE SOCIETE FICTIVE'),
]

async function fixture(tx: Tx) {
  const userId = await asSpecOwner(tx)
  const bank = new FakeBank('free_one')
  bank.operations = OPERATIONS
  const database = { db: tx } as unknown as DatabaseService
  const { providers, consents } = fakeConsents(database, [bank])
  const service = new BankConnectionsService(database, providers, consents)
  const imports = new ImportsService(
    database,
    new CategorizationRulesService(database),
    new ImportProfilesService(database),
  )
  const connectionImports = new ConnectionImports()
  connectionImports.use(imports)
  const syncs = new BankSyncService(
    database,
    providers,
    consents,
    connectionImports,
  )
  const [account] = await tx
    .insert(accountsTable)
    .values({ name: 'Compte fictif', type: 'checking' })
    .returning({ id: accountsTable.id })
  await service.start(
    userId,
    {
      provider: bank.provider,
      bankName: 'Banque fictive',
      bankCountry: 'FR',
    },
    NOW,
  )
  const { state } = bank.asked!
  const connectionId = await service.finish(
    userId,
    { state, code: 'code' },
    NOW,
  )
  const [connected] = await tx.select().from(bankConnectionAccountsTable)
  const ids = { connectionId, connectedAccountId: connected.id }
  const feeds = new BankFeedsService(database)
  await feeds.set(connectionId, connected.id, account.id)
  const sync = (now = NOW) => syncs.sync(userId, ids, now)
  return {
    tx,
    bank,
    feeds,
    service,
    imports,
    ids,
    userId,
    accountId: account.id,
    sync,
    /** Reads and confirms: the import. */
    syncAndCommit: async (now = NOW) => {
      const { import: pending } = await sync(now)
      return imports.commit(pending!.id, {})
    },
    stored: () =>
      tx
        .select()
        .from(transactionsTable)
        .where(eq(transactionsTable.accountId, account.id)),
    lastReadOn: async () =>
      (await tx.select().from(bankConnectionAccountsTable))[0].lastReadOn,
  }
}
export type SyncFixture = Awaited<ReturnType<typeof fixture>>

/** Runs a test on a fresh fixture, then rolls everything back. */
export async function withSync(
  db: Db,
  fn: (f: SyncFixture) => Promise<void>,
): Promise<void> {
  await db
    .transaction(async (tx) => {
      await fn(await fixture(tx))
      throw ROLLBACK
    })
    .catch((error: unknown) => {
      if (error !== ROLLBACK) throw error
    })
}
