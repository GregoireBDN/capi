import { asSpecOwner } from '#/database/testing/spec-owner'
import '#/load-env'
import { inArray } from 'drizzle-orm'
import { drizzle, PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { AccountsService } from '#/accounts/accounts.service'
import * as schema from '#/database/schema'
import {
  accountsTable,
  categoriesTable,
  type InsertTransaction,
  transactionsTable,
} from '#/database/schema'
import { InvestmentsService } from '#/investments/investments.service'
import { RecurringService } from '#/recurring/recurring.service'
import { SavingsService } from '#/savings/savings.service'
import { SpendingService } from '#/spending/spending.service'
import { bankRows } from '#/transactions/testing/bank-rows'
import { WelcomeService } from './welcome.service'

/**
 * The welcome's « Ton mois » against the test database, each test rolled
 * back. Synthetic data only.
 */

type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

const ROLLBACK = Symbol('rollback')
const NOW = new Date('2026-12-06T10:00:00Z')
const TODAY = '2026-12-06'
const PHONE = 'FORFAIT MOBILE FICTIF'
const MUSIC = 'MUSIQUE EN LIGNE FICTIVE'
const MONTHS = ['2026-09', '2026-10', '2026-11'] as const

describe.skipIf(!process.env.DATABASE_URL)('WelcomeService (database)', () => {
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
    fn: (
      tx: Tx,
      welcome: WelcomeService,
      recurring: RecurringService,
    ) => Promise<void>,
  ) {
    await db
      .transaction(async (tx) => {
        await asSpecOwner(tx)
        const database = { db: tx } as never
        const accounts = new AccountsService(database)
        const recurring = new RecurringService(database)
        const spending = new SpendingService(database, recurring)
        spending.now = () => NOW
        const savings = new SavingsService(
          database,
          accounts,
          new InvestmentsService(database, accounts),
        )
        await fn(
          tx,
          new WelcomeService(database, spending, savings, recurring),
          recurring,
        )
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
    kind: InsertTransaction['kind'],
    overrides: Partial<InsertTransaction> = {},
  ): InsertTransaction {
    hash++
    return {
      accountId,
      bookingDate,
      amountCents,
      kind,
      rawLabel: `OPERATION TEST FICTIVE ${hash}`,
      dedupeHash: `welcome-test-${hash}`,
      ...overrides,
    }
  }

  async function categories(tx: Tx) {
    const wanted = [
      ['welcome_rent', 'expense'],
      ['welcome_food', 'expense'],
      ['welcome_telecom', 'expense'],
      ['welcome_leisure', 'expense'],
      ['welcome_health', 'expense'],
      ['internal_transfer', 'transfer'],
    ] as const
    await tx
      .insert(categoriesTable)
      .values(wanted.map(([slug, kind]) => ({ slug, name: slug, kind })))
      .onConflictDoNothing()
    const rows = await tx
      .select({ id: categoriesTable.id, slug: categoriesTable.slug })
      .from(categoriesTable)
      .where(
        inArray(
          categoriesTable.slug,
          wanted.map(([slug]) => slug),
        ),
      )
    return Object.fromEntries(rows.map((r) => [r.slug, r.id]))
  }

  /**
   * Three months, September to November 2026, as a first statement brings
   * them: each month a salary, a 650 € rent, a 19,99 € phone plan and a
   * 9,99 € music plan on the same day, food, 300 € moved to the Livret and
   * 100 € between two checking accounts; November also has leisure, health
   * and a food refund.
   */
  async function seed(tx: Tx) {
    const [checking, other, livret] = await tx
      .insert(accountsTable)
      .values([
        { name: 'Compte test', type: 'checking', position: 0 },
        { name: 'Compte joint test', type: 'checking', position: 1 },
        { name: 'Livret test', type: 'savings', position: 2 },
      ])
      .returning()
    const cat = await categories(tx)
    const internal = { categoryId: cat.internal_transfer }
    const rows = MONTHS.flatMap((month) => [
      row(checking.id, `${month}-01`, 240_000, 'income'),
      row(checking.id, `${month}-02`, -65_000, 'expense', {
        categoryId: cat.welcome_rent,
      }),
      row(checking.id, `${month}-05`, -1_999, 'expense', {
        categoryId: cat.welcome_telecom,
        rawLabel: PHONE,
      }),
      row(checking.id, `${month}-07`, -999, 'expense', {
        categoryId: cat.welcome_leisure,
        rawLabel: MUSIC,
      }),
      row(checking.id, `${month}-12`, -30_000, 'expense', {
        categoryId: cat.welcome_food,
      }),
      row(checking.id, `${month}-15`, -30_000, 'transfer', internal),
      row(livret.id, `${month}-15`, 30_000, 'transfer', internal),
      row(checking.id, `${month}-20`, -10_000, 'transfer', internal),
      row(other.id, `${month}-20`, 10_000, 'transfer', internal),
    ])
    rows.push(
      row(checking.id, '2026-11-18', -4_001, 'expense', {
        categoryId: cat.welcome_leisure,
      }),
      row(checking.id, '2026-11-22', -2_500, 'expense', {
        categoryId: cat.welcome_health,
      }),
      row(checking.id, '2026-11-25', 1_000, 'expense', {
        categoryId: cat.welcome_food,
      }),
      // The statement ends on the last day of November.
      row(checking.id, '2026-11-30', -1_200, 'expense'),
    )
    await tx.insert(transactionsTable).values(await bankRows(tx, rows))
    return cat
  }

  it('tells the last complete month, its split and what comes back', async () => {
    await inRollback(async (tx, welcome, recurring) => {
      const cat = await seed(tx)
      await recurring.detect(TODAY)
      const result = await welcome.summary(NOW)

      // 650 + 19,99 + 9,99 + 40,01 + 300 − 10 + 25 + 12, no transfer.
      expect(result.month).toMatchObject({
        month: '2026-11',
        status: 'complete',
        throughDay: null,
        expenseCents: 104_699,
        restCents: 5_699,
      })
      expect(
        result.month!.categories.map((c) => [c.categoryId, c.spentCents]),
      ).toEqual([
        [cat.welcome_rent, 65_000],
        [cat.welcome_food, 29_000],
        [cat.welcome_leisure, 5_000],
      ])
      expect(result.month!.categories[0]).toMatchObject({
        slug: 'welcome_rent',
        name: 'welcome_rent',
      })

      // What the detection found, whatever it made of the rent and the food.
      const found = (await recurring.list(undefined, TODAY)).filter(
        (item) => item.direction === 'debit' && item.active && !item.ended,
      )
      expect(found.length).toBeGreaterThanOrEqual(2)
      expect(result.recurring).toEqual({
        count: found.length,
        monthlyCents: Math.round(
          found.reduce((total, item) => total + item.ownYearlyCostCents, 0) /
            12,
        ),
      })
      expect(result.recurring!.monthlyCents).toBeGreaterThanOrEqual(2_998)

      expect(result.savedCents).toBe(30_000)
      expect(result.suggested).toEqual(['subscriptions', 'envelopes'])
    })
  })

  it('counts no transfer between own accounts as an expense', async () => {
    await inRollback(async (tx, welcome) => {
      const [checking, other, livret] = await tx
        .insert(accountsTable)
        .values([
          { name: 'Compte test', type: 'checking', position: 0 },
          { name: 'Compte joint test', type: 'checking', position: 1 },
          { name: 'Livret test', type: 'savings', position: 2 },
        ])
        .returning()
      const cat = await categories(tx)
      const internal = { categoryId: cat.internal_transfer }
      await tx.insert(transactionsTable).values(
        await bankRows(tx, [
          row(checking.id, '2026-11-03', -5_000, 'expense', {
            categoryId: cat.welcome_food,
          }),
          row(checking.id, '2026-11-10', -80_000, 'transfer', internal),
          row(other.id, '2026-11-10', 80_000, 'transfer', internal),
          row(checking.id, '2026-11-12', -20_000, 'transfer', internal),
          row(livret.id, '2026-11-12', 20_000, 'transfer', internal),
          row(checking.id, '2026-11-30', -100, 'expense'),
        ]),
      )
      const result = await welcome.summary(NOW)
      expect(result.month).toMatchObject({
        month: '2026-11',
        expenseCents: 5_100,
        restCents: 0,
      })
      expect(result.month!.categories.map((c) => c.spentCents)).toEqual([
        5_000, 100,
      ])
      expect(result.savedCents).toBe(20_000)
      expect(result.suggested).toEqual(['envelopes'])
    })
  })

  it('names a partial month as such when the statement stops inside the first one', async () => {
    await inRollback(async (tx, welcome) => {
      const [checking] = await tx
        .insert(accountsTable)
        .values([{ name: 'Compte test', type: 'checking', position: 0 }])
        .returning()
      await tx
        .insert(transactionsTable)
        .values(
          await bankRows(tx, [
            row(checking.id, '2026-12-02', -4_200, 'expense'),
            row(checking.id, '2026-12-04', -800, 'expense'),
          ]),
        )
      const result = await welcome.summary(NOW)
      expect(result.month).toEqual({
        month: '2026-12',
        status: 'partial',
        throughDay: 4,
        expenseCents: 5_000,
        categories: [
          {
            categoryId: null,
            slug: null,
            name: null,
            color: null,
            icon: null,
            spentCents: 5_000,
          },
        ],
        restCents: 0,
      })
      expect(result.recurring).toBeNull()
      expect(result.savedCents).toBe(0)
      expect(result.suggested).toEqual([])
    })
  })

  it('answers with nulls for a user without any row', async () => {
    await inRollback(async (_tx, welcome) => {
      expect(await welcome.summary(NOW)).toEqual({
        month: null,
        recurring: null,
        savedCents: null,
        suggested: [],
      })
    })
  })

  it('carries no label of an operation', async () => {
    await inRollback(async (tx, welcome, recurring) => {
      await seed(tx)
      await recurring.detect(TODAY)
      const answer = JSON.stringify(await welcome.summary(NOW))
      expect(answer).not.toContain('FICTIF')
      expect(answer).not.toContain('OPERATION')
    })
  })
})
