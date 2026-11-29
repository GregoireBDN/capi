import '#/load-env'
import { sql } from 'drizzle-orm'
import { drizzle, PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { setOwner } from '#/database/owner-scope'
import * as schema from '#/database/schema'
import {
  accountsTable,
  budgetsTable,
  categoriesTable,
  cryptoHoldingsTable,
  transactionsTable,
  usersTable,
} from '#/database/schema'
import { asSpecOwner } from '#/database/testing/spec-owner'
import { bankRows } from '#/transactions/testing/bank-rows'
import { DataExportService, LEFT_OUT_TABLES } from './data-export.service'
import { unzip } from './zip'

/**
 * « Télécharger mes données » (#548) against the migrated test database:
 * every private table is in the archive, amounts are exact, text cells are
 * neutralised against formulas, and another user's rows never show. Every
 * test runs in a transaction that is rolled back. Synthetic data only.
 */

type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

const ROLLBACK = Symbol('rollback')
const NOW = new Date('2026-11-29T23:30:00Z') // already the 30th in Paris
const FORMULA = '=HYPERLINK("https://exemple.test";"Voir")'

describe.skipIf(!process.env.DATABASE_URL)('Data export (database)', () => {
  let client: postgres.Sql
  let db: Db

  beforeAll(() => {
    client = postgres(process.env.DATABASE_URL!, { max: 1 })
    db = drizzle(client, { schema })
  })

  afterAll(async () => {
    await client.end()
  })

  async function inRollback(fn: (tx: Tx) => Promise<void>) {
    await db
      .transaction(async (tx) => {
        await fn(tx)
        throw ROLLBACK
      })
      .catch((error: unknown) => {
        if (error !== ROLLBACK) throw error
      })
  }

  /** The owner's data, and an account of another user. */
  async function fixture(tx: Tx) {
    const owner = await asSpecOwner(tx)

    // Another user's account, written as them, then back to the owner.
    const [other] = await tx
      .insert(usersTable)
      .values({ email: 'autre@capi.test', name: 'Autre fictif' })
      .returning({ id: usersTable.id })
    await setOwner(tx, other.id)
    await tx
      .insert(accountsTable)
      .values({ name: 'Compte de quelqu’un d’autre', type: 'checking' })
    await setOwner(tx, owner)

    const [checking] = await tx
      .insert(accountsTable)
      .values({ name: 'Compte Courant Fictif', type: 'checking' })
      .returning()
    const [wallet] = await tx
      .insert(accountsTable)
      .values({
        name: 'Portefeuille fictif',
        type: 'crypto',
        cryptoSource: 'manual',
      })
      .returning()
    const [groceries] = await tx
      .insert(categoriesTable)
      .values({ slug: 'export_courses', name: 'Courses', kind: 'expense' })
      .returning()
    await tx.insert(transactionsTable).values(
      await bankRows(tx, [
        {
          accountId: checking.id,
          bookingDate: '2026-10-01',
          amountCents: -123456,
          balanceAfterCents: 98765,
          rawLabel: FORMULA,
          kind: 'expense',
          categoryId: groceries.id,
          dedupeHash: 'export-1',
        },
        {
          accountId: checking.id,
          bookingDate: '2026-10-02',
          amountCents: 5,
          balanceAfterCents: 98770,
          rawLabel: 'VIR FICTIF',
          kind: 'income',
          dedupeHash: 'export-2',
        },
        {
          accountId: checking.id,
          bookingDate: '2026-10-03',
          amountCents: -700,
          rawLabel: 'Noté à la main',
          kind: 'expense',
          manual: true,
          dedupeHash: 'export-3',
        },
      ]),
    )
    await tx.insert(budgetsTable).values({
      categoryId: groceries.id,
      effectiveFrom: '2026-10-01',
      monthlyTargetCents: 30000,
    })
    await tx.insert(cryptoHoldingsTable).values({
      accountId: wallet.id,
      assetId: 'bitcoin',
      symbol: 'BTC',
      name: 'Bitcoin',
      quantity: '0.123456789012345678',
    })
    return { tx, service: new DataExportService({ db: tx } as never) }
  }

  it('puts every private table in the archive', async () => {
    await inRollback(async (tx) => {
      const { service } = await fixture(tx)
      const { fileName, zip } = await service.archive(NOW)
      expect(fileName).toBe('capi-2026-11-30.zip')
      const files = unzip(zip)

      const owned = await tx.execute<{ name: string }>(sql`
        select c.relname as name from pg_class c
          join pg_namespace n on n.oid = c.relnamespace
         where n.nspname = 'public' and c.relkind = 'r'
           and exists (select 1 from pg_attribute a
                        where a.attrelid = c.oid and a.attname = 'user_id')
           and c.relforcerowsecurity
      `)
      expect(owned.length).toBeGreaterThan(30)
      for (const { name } of owned) {
        if (name in LEFT_OUT_TABLES) continue
        expect(files.has(`tables/${name}.csv`), name).toBe(true)
      }
      for (const name of [
        'accounts',
        'transactions',
        'transaction_splits',
        'budgets',
        'envelopes',
        'envelope_movements',
        'receivables',
        'recurring_items',
        'crypto_holdings',
        'position_lines',
      ])
        expect(files.has(`tables/${name}.csv`), name).toBe(true)
      expect(files.has('LISEZMOI.txt')).toBe(true)
      expect(files.has('operations.csv')).toBe(true)
    })
  })

  it('writes exact amounts and quantities, and neutralises formulas', async () => {
    await inRollback(async (tx) => {
      const { service } = await fixture(tx)
      const files = unzip((await service.archive(NOW)).zip)
      const transactions = files.get('tables/transactions.csv')!.toString()
      const [header] = transactions.split('\r\n')
      expect(header.split(';')).toEqual(
        expect.arrayContaining([
          'amount_eur',
          'bank_amount_eur',
          'booking_date',
        ]),
      )
      expect(header).not.toContain('user_id')
      expect(transactions).toContain(';-1234,56;')
      expect(transactions).toContain(';0,05;')
      expect(transactions).toContain(
        `"'=HYPERLINK(""https://exemple.test"";""Voir"")"`,
      )
      expect(transactions).not.toContain(`;${FORMULA}`)

      expect(files.get('tables/budgets.csv')!.toString()).toContain(';300,00;')
      expect(files.get('tables/crypto_holdings.csv')!.toString()).toContain(
        ';0.123456789012345678;',
      )

      const operations = files.get('operations.csv')!.toString()
      expect(operations).toContain('Compte Courant Fictif;-1234,56;')
      expect(operations).toContain(';Courses;')
    })
  })

  it('gives each bank account its bank rows in the standard import format', async () => {
    await inRollback(async (tx) => {
      const { service } = await fixture(tx)
      const files = unzip((await service.archive(NOW)).zip)
      const statements = [...files.keys()].filter((f) =>
        f.startsWith('releves/'),
      )
      expect(statements).toEqual(['releves/compte-courant-fictif.csv'])
      expect(files.get(statements[0])!.toString().split('\r\n')).toEqual([
        '\uFEFFdate;amount;label;balance;value_date',
        `2026-10-01;-1234,56;"'${FORMULA.replaceAll('"', '""')}";987,65;`,
        '2026-10-02;0,05;VIR FICTIF;987,70;',
        '',
      ])
    })
  })

  it('never holds another user’s rows', async () => {
    await inRollback(async (tx) => {
      const { service } = await fixture(tx)
      const files = unzip((await service.archive(NOW)).zip)
      for (const [name, content] of files)
        expect(content.toString(), name).not.toContain('quelqu’un d’autre')
      expect(await service.summary()).toEqual({
        accounts: 2,
        transactions: 3,
        budgets: 1,
        envelopes: 0,
        receivables: 0,
        investments: 1,
      })
    })
  })
})
