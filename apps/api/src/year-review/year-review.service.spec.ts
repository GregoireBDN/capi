import { asSpecOwner } from '#/database/testing/spec-owner'
import '#/load-env'
import { drizzle, PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { AccountsService } from '#/accounts/accounts.service'
import * as schema from '#/database/schema'
import {
  categoriesTable,
  type InsertTransaction,
  transactionsTable,
} from '#/database/schema'
import { EnvelopesService } from '#/envelopes/envelopes.service'
import { RecurringService } from '#/recurring/recurring.service'
import { bankRows } from '#/transactions/testing/bank-rows'
import { YearReviewService } from './year-review.service'

/**
 * Integration checks against the dedicated test database (see
 * `vitest.config.ts`). Every test runs in a transaction that is rolled back.
 * Synthetic data only.
 */

type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

const ROLLBACK = Symbol('rollback')

/** 29 November 2026, evening in Paris. */
const NOW = new Date('2026-11-29T20:00:00Z')

describe.skipIf(!process.env.DATABASE_URL)(
  'YearReviewService (database)',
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

    async function inRollback(
      fn: (f: {
        tx: Tx
        accounts: AccountsService
        review: YearReviewService
      }) => Promise<void>,
    ) {
      await db
        .transaction(async (tx) => {
          await asSpecOwner(tx)
          const database = { db: tx } as never
          const accounts = new AccountsService(database)
          const review = new YearReviewService(
            database,
            accounts,
            new RecurringService(database),
            new EnvelopesService(database, accounts),
          )
          review.now = () => NOW
          await fn({ tx, accounts, review })
          throw ROLLBACK
        })
        .catch((error: unknown) => {
          if (error !== ROLLBACK) throw error
        })
    }

    let hash = 0
    function row(
      accountId: string,
      overrides: Partial<InsertTransaction> = {},
    ) {
      hash++
      return {
        accountId,
        bookingDate: '2026-03-10',
        amountCents: -1_000,
        rawLabel: 'PAIEMENT CB 0110 VILLE-TEST FAUX MAGASIN',
        kind: 'expense',
        dedupeHash: `year-review-test-${hash}`,
        ...overrides,
      } satisfies InsertTransaction
    }

    async function category(tx: Tx, slug: string, name: string) {
      const [created] = await tx
        .insert(categoriesTable)
        .values({ slug, name, kind: 'expense', icon: 'house' })
        .returning({ id: categoriesTable.id })
      return created.id
    }

    it('is empty without data, on the current year', async () => {
      await inRollback(async ({ review }) => {
        const result = await review.review()
        expect(result.period).toMatchObject({
          year: 2026,
          status: 'empty',
          until: null,
        })
        expect(result.years).toEqual([])
        expect(result.months).toHaveLength(12)
        expect(result.totals).toEqual({
          incomeCents: 0,
          expenseCents: 0,
          savedCents: 0,
          savingsRate: null,
        })
        expect(result.previous).toBeNull()
        expect(result.categories).toEqual([])
        expect(result.biggestIncrease).toBeNull()
        expect(result.recurring).toEqual({ yearlyCents: 0, count: 0 })
        expect(result.envelopes).toEqual({
          reachedCount: 0,
          withTargetCount: 0,
        })
      })
    })

    it('sums the year without transfers and compares like for like', async () => {
      await inRollback(async ({ tx, accounts, review }) => {
        const checking = await accounts.create({
          name: 'Test checking',
          type: 'checking',
        })
        const savings = await accounts.create({
          name: 'Test savings',
          type: 'savings',
        })
        const rent = await category(tx, 'loyer-fictif', 'Loyer fictif')
        const food = await category(tx, 'repas-fictifs', 'Repas fictifs')
        await tx.insert(transactionsTable).values(
          await bankRows(tx, [
            // 2025: before the same day (counted) and after it (not).
            row(checking.id, {
              bookingDate: '2025-01-15',
              amountCents: 200_000,
              kind: 'income',
            }),
            row(checking.id, {
              bookingDate: '2025-02-03',
              amountCents: -80_000,
              categoryId: rent,
            }),
            row(checking.id, {
              bookingDate: '2025-03-03',
              amountCents: -5_000,
              categoryId: food,
            }),
            row(checking.id, {
              bookingDate: '2025-12-10',
              amountCents: -90_000,
              categoryId: food,
            }),
            // 2026, data up to 28 November.
            row(checking.id, {
              bookingDate: '2026-01-02',
              amountCents: 250_000,
              kind: 'income',
            }),
            row(checking.id, {
              bookingDate: '2026-01-05',
              amountCents: -80_000,
              categoryId: rent,
            }),
            row(checking.id, {
              bookingDate: '2026-06-12',
              amountCents: -20_000,
              categoryId: food,
            }),
            // A refund nets its category.
            row(checking.id, {
              bookingDate: '2026-06-20',
              amountCents: 2_000,
              categoryId: food,
            }),
            // A move to the savings account: never income or expense.
            row(checking.id, {
              bookingDate: '2026-07-01',
              amountCents: -50_000,
              kind: 'transfer',
            }),
            row(savings.id, {
              bookingDate: '2026-07-01',
              amountCents: 50_000,
              kind: 'transfer',
            }),
            row(checking.id, {
              bookingDate: '2026-11-28',
              amountCents: -1_000,
            }),
          ]),
        )

        const result = await review.review()
        expect(result.period).toEqual({
          year: 2026,
          dataUntil: '2026-11-28',
          status: 'partial',
          until: '2026-11-28',
          previousYear: 2025,
          previousUntil: '2025-11-28',
          defaultYear: 2026,
        })
        expect(result.years).toEqual([2025, 2026])
        expect(result.totals).toEqual({
          incomeCents: 250_000,
          expenseCents: -99_000,
          savedCents: 151_000,
          savingsRate: 151_000 / 250_000,
        })
        // The same first days of 2025: the December expense stays out.
        expect(result.previous).toMatchObject({
          incomeCents: 200_000,
          expenseCents: -85_000,
          savedCents: 115_000,
        })
        expect(
          result.months.map((m) => [m.month, m.status, m.savedCents]),
        ).toEqual([
          ['2026-01', 'complete', 170_000],
          ['2026-02', 'complete', 0],
          ['2026-03', 'complete', 0],
          ['2026-04', 'complete', 0],
          ['2026-05', 'complete', 0],
          ['2026-06', 'complete', -18_000],
          ['2026-07', 'complete', 0],
          ['2026-08', 'complete', 0],
          ['2026-09', 'complete', 0],
          ['2026-10', 'complete', 0],
          ['2026-11', 'partial', -1_000],
          ['2026-12', 'empty', 0],
        ])
        expect(
          result.categories.map((c) => [c.name, c.spentCents, c.deltaCents]),
        ).toEqual([
          ['Loyer fictif', 80_000, 0],
          ['Repas fictifs', 18_000, 13_000],
          [null, 1_000, 1_000],
        ])
        expect(result.biggestIncrease).toMatchObject({
          name: 'Repas fictifs',
          spentCents: 18_000,
          previousSpentCents: 5_000,
        })
        // Net worth: no balance before 2026, today's after it.
        expect(result.netWorth).toEqual({
          startDate: '2025-12-31',
          startCents: 200_000 - 85_000 - 90_000,
          endDate: '2026-11-29',
          endCents: 200_000 - 175_000 + 250_000 - 99_000,
        })

        // A past year is complete, without today's subscriptions or envelopes.
        const past = await review.review(2025)
        expect(past.period).toMatchObject({
          status: 'complete',
          until: '2025-12-31',
        })
        expect(past.totals.expenseCents).toBe(-175_000)
        expect(past.previous).toBeNull()
        expect(past.biggestIncrease).toBeNull()
        expect(past.recurring).toBeNull()
        expect(past.envelopes).toBeNull()
      })
    })

    it('does not compare with a year known only in part', async () => {
      await inRollback(async ({ tx, accounts, review }) => {
        const checking = await accounts.create({
          name: 'Test checking',
          type: 'checking',
        })
        const food = await category(tx, 'repas-fictifs', 'Repas fictifs')
        await tx.insert(transactionsTable).values(
          await bankRows(tx, [
            // The data starts in October 2025.
            row(checking.id, {
              bookingDate: '2025-10-03',
              amountCents: -5_000,
              categoryId: food,
            }),
            row(checking.id, {
              bookingDate: '2026-10-03',
              amountCents: -9_000,
              categoryId: food,
            }),
          ]),
        )
        const result = await review.review(2026)
        expect(result.previous).toBeNull()
        expect(result.biggestIncrease).toBeNull()
        expect(result.categories[0]).toMatchObject({
          spentCents: 9_000,
          previousSpentCents: 5_000,
        })
      })
    })
  },
)
