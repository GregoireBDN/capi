import { asSpecOwner } from '#/database/testing/spec-owner'
import { switchEveryModuleOn } from '#/database/request-scope/module-switches'
import '#/load-env'
import { drizzle, PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import { sql } from 'drizzle-orm'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { AccountsService } from '#/accounts/accounts.service'
import { BudgetsService } from '#/budgets/budgets.service'
import * as schema from '#/database/schema'
import { transactionsTable } from '#/database/schema'
import { OwedService } from '#/owed/owed.service'
import { DividendProposalsService } from '#/positions/dividend-proposals.service'
import { RecurringService } from '#/recurring/recurring.service'
import { bankRows } from '#/transactions/testing/bank-rows'
import { TransactionsService } from '#/transactions/transactions.service'
import { DashboardService } from '../dashboard.service'
import { TodosService } from './todos.service'

/**
 * « À faire » read from the test database (#532): the reads behind
 * `buildTodos`. Every test runs in a transaction that is rolled back.
 * Synthetic data only.
 */

type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

const ROLLBACK = Symbol('rollback')

/** 21 November 2026, mid-morning in Paris. */
const NOW = new Date('2026-11-21T10:00:00Z')

describe.skipIf(!process.env.DATABASE_URL)('TodosService (database)', () => {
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
      todos: TodosService
    }) => Promise<void>,
  ) {
    await db
      .transaction(async (tx) => {
        await asSpecOwner(tx)
        await switchEveryModuleOn(tx)
        const database = { db: tx } as never
        const accounts = new AccountsService(database)
        const transactions = new TransactionsService(database)
        const recurring = new RecurringService(database)
        const todos = new TodosService(
          database,
          new DashboardService(
            database,
            accounts,
            transactions,
            new BudgetsService(database),
          ),
          new OwedService(database, recurring),
          recurring,
          new DividendProposalsService(database, accounts),
        )
        await fn({ tx, accounts, todos })
        throw ROLLBACK
      })
      .catch((error: unknown) => {
        if (error !== ROLLBACK) throw error
      })
  }

  it('has nothing to do without any account', async () => {
    await inRollback(async ({ todos }) => {
      expect(await todos.todos(NOW)).toEqual({
        today: '2026-11-21',
        todos: [],
      })
    })
  })

  it('asks for a first import on a bank account without data', async () => {
    await inRollback(async ({ accounts, todos }) => {
      await accounts.create({ name: 'Compte test', type: 'checking' })
      expect((await todos.todos(NOW)).todos).toEqual([
        { kind: 'import', dataUntil: null, ageDays: null },
      ])
    })
  })

  it('asks for the import, last month’s close and the review queue', async () => {
    await inRollback(async ({ tx, accounts, todos }) => {
      const checking = await accounts.create({
        name: 'Compte test',
        type: 'checking',
      })
      await tx.insert(transactionsTable).values(
        await bankRows(tx, [
          {
            accountId: checking.id,
            bookingDate: '2026-10-20',
            amountCents: -1_000,
            rawLabel: 'PAIEMENT CB FAUX MAGASIN',
            kind: 'expense',
            dedupeHash: 'todos-test-1',
          },
          {
            accountId: checking.id,
            bookingDate: '2026-11-10',
            amountCents: -2_500,
            rawLabel: 'PAIEMENT CB AUTRE MAGASIN TEST',
            kind: 'expense',
            needsReview: true,
            dedupeHash: 'todos-test-2',
          },
        ]),
      )
      const { todos: list } = await todos.todos(NOW)
      expect(list[0]).toEqual({
        kind: 'import',
        dataUntil: '2026-11-10',
        ageDays: 11,
      })
      expect(list[1]).toEqual({ kind: 'review', count: 1 })
      // Closing the month comes once all the rest is done (#1868).
      expect(list.at(-1)).toMatchObject({ kind: 'close', month: '2026-10' })
      // The reminders read the same (#1368).
      expect((await todos.forReminders(NOW)).todos).toEqual(list)
    })
  })

  it('leaves out the to-dos of a switched-off module (#984)', async () => {
    await inRollback(async ({ tx, accounts, todos }) => {
      const checking = await accounts.create({
        name: 'Compte test',
        type: 'checking',
      })
      await tx.insert(transactionsTable).values(
        await bankRows(tx, [
          {
            accountId: checking.id,
            bookingDate: '2026-10-20',
            amountCents: -1_000,
            rawLabel: 'PAIEMENT CB FAUX MAGASIN',
            kind: 'expense',
            dedupeHash: 'todos-off-1',
          },
        ]),
      )
      await tx.execute(sql`
        update user_modules set enabled = false
         where module in ('month-close', 'subscriptions', 'shared-expenses',
                          'fuel')`)
      const kinds = (await todos.todos(NOW)).todos.map((todo) => todo.kind)
      expect(kinds).toContain('import')
      expect(kinds).not.toContain('close')
    })
  })

  it('counts the payments captured on the phone (#1017)', async () => {
    await inRollback(async ({ tx, accounts, todos }) => {
      const checking = await accounts.create({
        name: 'Compte test',
        type: 'checking',
      })
      const captured = (
        key: string,
        toConfirm: boolean,
        needsReview = false,
      ) => ({
        accountId: checking.id,
        bookingDate: '2026-11-20',
        amountCents: -1_240,
        rawLabel: 'Boulangerie test',
        kind: 'expense' as const,
        manual: true,
        dedupeHash: `todos-capture-${key}`,
        captureSource: 'apple_pay' as const,
        captureKey: `todos-capture-${key}`,
        toConfirm,
        needsReview,
      })
      await tx
        .insert(transactionsTable)
        .values(
          await bankRows(tx, [
            captured('a', true),
            captured('b', true, true),
            captured('c', false, true),
          ]),
        )
      const list = (await todos.todos(NOW)).todos
      expect(list).toContainEqual({ kind: 'capture', count: 2 })
      // One of them is in the review queue too: asked once (#1868).
      expect(list).toContainEqual({ kind: 'review', count: 1 })
    })
  })
})
