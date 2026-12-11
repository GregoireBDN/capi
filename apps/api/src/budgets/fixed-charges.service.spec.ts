import { asSpecOwner } from '#/database/testing/spec-owner'
import '#/load-env'
import { drizzle, PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import * as schema from '#/database/schema'
import {
  accountsTable,
  budgetsTable,
  categoriesTable,
  categorizationRulesTable,
  type InsertRecurringItem,
  type InsertTransaction,
  recurringItemsTable,
  transactionsTable,
} from '#/database/schema'
import { normalizeLabel } from '#/imports/normalize/label'
import { RecurringService } from '#/recurring/recurring.service'
import { bankRows } from '#/transactions/testing/bank-rows'
import { BudgetsService } from './budgets.service'
import { BudgetFixedChargesService } from './fixed-charges.service'

/**
 * The subscriptions inside each budget line (#999), against the migrated
 * test database, each test in a rolled-back transaction. Synthetic data
 * only.
 */

type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

const ROLLBACK = Symbol('rollback')

/** 8 December 2026, noon in Paris. */
const NOW = new Date('2026-12-08T11:00:00Z')

const STREAMING = 'PRLV SEPA STREAMFLIX EXEMPLE'
const GYM = 'PRLV SEPA SALLE DE SPORT EXEMPLE'
const PASS = 'PRLV SEPA PASSE TRANSPORT EXEMPLE'

describe.skipIf(!process.env.DATABASE_URL)(
  'BudgetFixedChargesService (database)',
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

    interface Fixture {
      tx: Tx
      service: BudgetFixedChargesService
      checking: string
      subscriptions: string
      groceries: string
      transport: string
      livret: string
    }

    async function withFixture(fn: (f: Fixture) => Promise<void>) {
      await db
        .transaction(async (tx) => {
          await asSpecOwner(tx)
          await tx.delete(recurringItemsTable)
          await tx.delete(budgetsTable)
          await tx.delete(transactionsTable)
          await tx.delete(categorizationRulesTable)
          const [checking] = await tx
            .insert(accountsTable)
            .values([{ name: 'Test checking', type: 'checking' }])
            .returning()
          const rows = await tx
            .insert(categoriesTable)
            .values([
              { slug: 'test_subs', name: 'Test subs', kind: 'expense' },
              { slug: 'test_food', name: 'Test food', kind: 'expense' },
              { slug: 'test_move', name: 'Test move', kind: 'expense' },
              { slug: 'test_livret', name: 'Test livret', kind: 'transfer' },
            ])
            .returning()
          const id = (slug: string) => rows.find((r) => r.slug === slug)!.id
          const database = { db: tx } as never
          const budgets = new BudgetsService(database)
          const service = new BudgetFixedChargesService(
            database,
            new RecurringService(database),
            budgets,
          )
          service.now = () => NOW
          await fn({
            tx,
            service,
            checking: checking.id,
            subscriptions: id('test_subs'),
            groceries: id('test_food'),
            transport: id('test_move'),
            livret: id('test_livret'),
          })
          throw ROLLBACK
        })
        .catch((error: unknown) => {
          if (error !== ROLLBACK) throw error
        })
    }

    let hash = 0
    function row(
      accountId: string,
      bookingDate: string,
      amountCents: number,
      overrides: Partial<InsertTransaction> = {},
    ): InsertTransaction {
      hash++
      return {
        accountId,
        bookingDate,
        amountCents,
        rawLabel: `PAIEMENT CB FAKESHOP ${hash}`,
        kind: 'expense',
        dedupeHash: `fixed-charges-test-${hash}`,
        ...overrides,
      }
    }

    async function insert(tx: Tx, rows: InsertTransaction[]) {
      await tx.insert(transactionsTable).values(await bankRows(tx, rows))
    }

    /** A confirmed monthly series of `rawLabel` debits on `dates`. */
    async function series(
      f: Fixture,
      rawLabel: string,
      amountCents: number,
      dates: string[],
      categoryId: string,
      item: Partial<InsertRecurringItem> = {},
    ) {
      await insert(
        f.tx,
        dates.map((date) =>
          row(f.checking, date, -amountCents, { rawLabel, categoryId }),
        ),
      )
      const { merchantKey } = normalizeLabel(rawLabel, -amountCents)
      await f.tx.insert(recurringItemsTable).values({
        accountId: f.checking,
        merchantKey: merchantKey!,
        direction: 'debit',
        name: rawLabel,
        status: 'confirmed',
        isFixedCost: true,
        cadence: 'monthly',
        amountType: 'fixed',
        typicalAmountCents: amountCents,
        confidence: 0.9,
        lastSeenDate: dates.at(-1)!,
        categoryId,
        createsExpected: false,
        ...item,
      })
    }

    async function seed(f: Fixture) {
      // Charged on the 3rd, December's already in.
      await series(
        f,
        STREAMING,
        1_400,
        ['2026-10-03', '2026-11-03', '2026-12-03'],
        f.subscriptions,
      )
      // Charged on the 20th: December's still to come.
      await series(f, GYM, 3_000, ['2026-10-20', '2026-11-20'], f.subscriptions)
      // New this month: no past spending in its category.
      await series(f, PASS, 4_300, ['2026-12-02'], f.transport)
      await insert(f.tx, [
        row(f.checking, '2026-09-10', -30_000, { categoryId: f.groceries }),
        row(f.checking, '2026-10-10', -30_000, { categoryId: f.groceries }),
        row(f.checking, '2026-11-10', -30_000, { categoryId: f.groceries }),
        row(f.checking, '2026-12-05', -9_000, { categoryId: f.groceries }),
        // A transfer never counts.
        row(f.checking, '2026-12-04', -50_000, {
          kind: 'transfer',
          categoryId: f.livret,
        }),
      ])
    }

    it('lists each category’s charges, booked or to come', async () => {
      await withFixture(async (f) => {
        await seed(f)
        const result = await f.service.month('2026-12')
        expect(result.month).toBe('2026-12')
        expect(result.items).toEqual([
          {
            categoryId: f.subscriptions,
            charges: [
              expect.objectContaining({
                name: STREAMING,
                amountCents: 1_400,
                charged: true,
                on: '2026-12-03',
              }),
              expect.objectContaining({
                name: GYM,
                amountCents: 3_000,
                charged: false,
                on: '2026-12-20',
              }),
            ],
            fixedCents: 4_400,
            toComeCents: 3_000,
          },
          {
            categoryId: f.transport,
            charges: [
              expect.objectContaining({
                name: PASS,
                charged: true,
                on: '2026-12-02',
              }),
            ],
            fixedCents: 4_300,
            toComeCents: 0,
          },
        ])
      })
    })

    it('leaves out a cancelled subscription’s charge to come', async () => {
      await withFixture(async (f) => {
        await seed(f)
        await f.tx.update(recurringItemsTable).set({ endedOn: '2026-12-15' })
        const result = await f.service.month('2026-12')
        const subscriptions = result.items.find(
          (item) => item.categoryId === f.subscriptions,
        )!
        expect(subscriptions.charges.map((c) => c.name)).toEqual([STREAMING])
        expect(subscriptions.toComeCents).toBe(0)
      })
    })

    it('prepares fixed charges plus the average of the rest', async () => {
      await withFixture(async (f) => {
        await seed(f)
        await f.tx.insert(budgetsTable).values({
          categoryId: f.transport,
          effectiveFrom: '2026-11-01',
          monthlyTargetCents: 5_000,
        })
        const result = await f.service.prepare('2026-12', 3)
        const by = new Map(result.items.map((item) => [item.categoryId, item]))
        expect(result.monthsWithData).toBe(3)
        // Groceries: the average alone.
        expect(by.get(f.groceries)).toMatchObject({
          averageCents: 30_000,
          fixedCents: 0,
          restCents: 30_000,
          suggestedCents: 30_000,
          charges: [],
        })
        // Subscriptions: 44 € of charges, the average (29,33 €) all theirs.
        expect(by.get(f.subscriptions)).toMatchObject({
          fixedCents: 4_400,
          restCents: 0,
          suggestedCents: 4_400,
        })
        // Transport: no past spending, the pass alone, current target kept.
        expect(by.get(f.transport)).toMatchObject({
          slug: 'test_move',
          averageCents: 0,
          fixedCents: 4_300,
          suggestedCents: 4_300,
          currentTargetCents: 5_000,
        })
        expect(by.has(f.livret)).toBe(false)
        expect(result.items.map((item) => item.categoryId)).toEqual([
          f.groceries,
          f.subscriptions,
          f.transport,
        ])
      })
    })
  },
)
