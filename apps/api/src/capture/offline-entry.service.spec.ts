import { asSpecOwner } from '#/database/testing/spec-owner'
import '#/load-env'
import { BadRequestException } from '@nestjs/common'
import { eq } from 'drizzle-orm'
import { drizzle, PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import * as schema from '#/database/schema'
import {
  accountsTable,
  categoriesTable,
  importsTable,
  transactionsTable,
} from '#/database/schema'
import {
  manualDedupeHash,
  ManualTransactionsService,
  TransactionsService,
} from '#/transactions'
import type { OfflineEntryDto } from './dto/offline-entry.dto'
import { OfflineEntryService } from './offline-entry.service'

/**
 * Entries noted without a connection (#1293), against the migrated test
 * database. Every test runs in a transaction that is rolled back. Synthetic
 * data only.
 */

type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

const ROLLBACK = Symbol('rollback')
const NOW = new Date('2026-10-20T10:00:00Z')

interface Fixture {
  tx: Tx
  service: OfflineEntryService
  manual: ManualTransactionsService
  checking: string
  groceries: string
  entry: (overrides?: Partial<OfflineEntryDto>) => OfflineEntryDto
}

describe.skipIf(!process.env.DATABASE_URL)(
  'OfflineEntryService (database)',
  () => {
    let client: postgres.Sql
    let db: Db

    beforeAll(() => {
      client = postgres(process.env.DATABASE_URL!, { max: 1 })
      db = drizzle(client, { schema })
    })

    afterAll(async () => {
      await client.end()
    })

    async function withFixture(fn: (f: Fixture) => Promise<void>) {
      await db
        .transaction(async (tx) => {
          await asSpecOwner(tx)
          const [checking] = await tx
            .insert(accountsTable)
            .values({ name: 'Checking', type: 'checking' })
            .returning()
          const [groceries] = await tx
            .insert(categoriesTable)
            .values({
              name: 'Groceries Test',
              slug: 'groceries-test',
              kind: 'expense',
            })
            .returning()
          const database = { db: tx } as never
          const manual = new ManualTransactionsService(
            database,
            new TransactionsService(database),
          )
          await fn({
            tx,
            manual,
            service: new OfflineEntryService(database, manual),
            checking: checking.id,
            groceries: groceries.id,
            entry: (overrides = {}) => ({
              key: 'phone-entry-0001',
              amountCents: 1250,
              categoryId: groceries.id,
              bookingDate: '2026-10-19',
              ...overrides,
            }),
          })
          throw ROLLBACK
        })
        .catch((error: unknown) => {
          if (error !== ROLLBACK) throw error
        })
    }

    const rows = (tx: Tx) => tx.select().from(transactionsTable)

    /** A row of a statement imported before the entry was sent. */
    async function importBankRow(tx: Tx, accountId: string, day: string) {
      const [statement] = await tx
        .insert(importsTable)
        .values({
          accountId,
          source: 'cic_csv',
          fileName: 'releve-fictif.csv',
          fileHash: 'f'.repeat(64),
        })
        .returning({ id: importsTable.id })
      await tx.insert(transactionsTable).values({
        importId: statement.id,
        accountId,
        bookingDate: day,
        amountCents: -1250,
        rawLabel: 'PAIEMENT CB SHOP TEST',
        kind: 'expense',
        dedupeHash: 'a'.repeat(64),
      })
    }

    it('writes the entry as one added by hand, with its key', () =>
      withFixture(async ({ tx, service, entry, checking, groceries }) => {
        const result = await service.send(entry(), NOW)
        expect(result).toMatchObject({ created: true, toConfirm: false })
        expect(await rows(tx)).toMatchObject([
          {
            id: result.id,
            accountId: checking,
            categoryId: groceries,
            amountCents: -1250,
            bookingDate: '2026-10-19',
            manual: true,
            needsReview: false,
            captureSource: 'offline',
            captureKey: 'phone-entry-0001',
            toConfirm: false,
          },
        ])
      }))

    it('counts a key sent again once, even if its category has gone', () =>
      withFixture(async ({ tx, service, entry }) => {
        const first = await service.send(entry(), NOW)
        const again = await service.send(
          entry({ categoryId: '00000000-0000-4000-8000-000000000000' }),
          NOW,
        )
        expect(again).toEqual({ ...first, created: false })
        expect(await rows(tx)).toHaveLength(1)
      }))

    it('finds the row « Ajouter » wrote when its answer was lost', () =>
      withFixture(async ({ tx, service, manual, entry }) => {
        const added = await manual.create(entry(), NOW)
        expect((await manual.create(entry(), NOW)).id).toBe(added.id)
        expect(await service.send(entry(), NOW)).toEqual({
          id: added.id,
          created: false,
          toConfirm: false,
        })
        // Added with a connection: not an entry sent later.
        expect(await rows(tx)).toMatchObject([
          { captureSource: null, captureKey: 'phone-entry-0001' },
        ])
      }))

    it('keeps two identical entries noted with two keys', () =>
      withFixture(async ({ tx, service, entry }) => {
        await service.send(entry(), NOW)
        const second = await service.send(
          entry({ key: 'phone-entry-0002' }),
          NOW,
        )
        expect(second).toMatchObject({ created: true, toConfirm: false })
        expect(await rows(tx)).toHaveLength(2)
      }))

    it.each([
      ['2026-10-24', true],
      ['2026-10-14', true],
      ['2026-10-25', false],
    ])('bank row already imported on %s: to confirm %s', (day, toConfirm) =>
      withFixture(async ({ tx, service, entry, checking }) => {
        await importBankRow(tx, checking, day)
        expect(await service.send(entry(), NOW)).toMatchObject({
          created: true,
          toConfirm,
        })
        expect(await rows(tx)).toHaveLength(2)
      }),
    )

    it('refuses an unknown category and writes nothing', () =>
      withFixture(async ({ tx, service, entry }) => {
        await expect(
          service.send(
            entry({ categoryId: '00000000-0000-4000-8000-000000000000' }),
            NOW,
          ),
        ).rejects.toThrow(BadRequestException)
        expect(await rows(tx)).toHaveLength(0)
      }))

    it('the database refuses a second row with the same key', () =>
      withFixture(async ({ tx, service, entry, checking }) => {
        const { id } = await service.send(entry(), NOW)
        await expect(
          tx.transaction((inner) =>
            inner.insert(transactionsTable).values({
              accountId: checking,
              bookingDate: '2026-10-19',
              amountCents: -1250,
              rawLabel: 'Shop Test',
              kind: 'expense',
              dedupeHash: manualDedupeHash(),
              manual: true,
              captureSource: 'offline',
              captureKey: 'phone-entry-0001',
            }),
          ),
        ).rejects.toMatchObject({
          cause: { constraint_name: 'transactions_capture_key_unique' },
        })
        expect(
          await tx
            .select()
            .from(transactionsTable)
            .where(eq(transactionsTable.id, id)),
        ).toHaveLength(1)
      }))
  },
)
