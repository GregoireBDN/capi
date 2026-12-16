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
  recurringItemsTable,
  transactionsTable,
} from '#/database/schema'
import { InvestmentsService } from '#/investments/investments.service'
import { seriesMerchantKey } from '#/recurring/detect.rules'
import { SavingsService } from '#/savings/savings.service'
import { bankRows } from '#/transactions/testing/bank-rows'
import { MoneyFlowService } from './money-flow.service'

/**
 * « Où va l'argent » against the test database, each test rolled back.
 * Synthetic data only.
 */

type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

const ROLLBACK = Symbol('rollback')
const NOW = new Date('2026-12-06T10:00:00Z')
const PHONE = 'FORFAIT MOBILE FICTIF'

describe.skipIf(!process.env.DATABASE_URL)(
  'MoneyFlowService (database)',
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
      fn: (tx: Tx, flow: MoneyFlowService) => Promise<void>,
    ) {
      await db
        .transaction(async (tx) => {
          await asSpecOwner(tx)
          const database = { db: tx } as never
          const accounts = new AccountsService(database)
          const savings = new SavingsService(
            database,
            accounts,
            new InvestmentsService(database, accounts),
          )
          await fn(tx, new MoneyFlowService(database, savings))
          throw ROLLBACK
        })
        .catch((error: unknown) => {
          if (error !== ROLLBACK) throw error
        })
    }

    let hash = 0
    function row(
      accountId: string,
      amountCents: number,
      kind: InsertTransaction['kind'],
      overrides: Partial<InsertTransaction> = {},
    ): InsertTransaction {
      hash++
      return {
        accountId,
        bookingDate: '2026-11-10',
        amountCents,
        kind,
        rawLabel: 'OPERATION TEST FICTIVE',
        dedupeHash: `money-flow-test-${hash}`,
        ...overrides,
      }
    }

    async function categories(tx: Tx) {
      const wanted = [
        ['rent', 'expense'],
        ['telecom', 'expense'],
        ['flow_food', 'expense'],
        ['flow_car', 'expense'],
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
     * November 2026: 2 400 € in, rent 650, a phone plan the owner moved into
     * Abonnements, 290 of everyday spending (a 10 € refund), a 2 000 € garage
     * bill, 400 taken back from the Livret, 100 between two checking accounts.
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
      await tx.insert(recurringItemsTable).values({
        accountId: checking.id,
        merchantKey: seriesMerchantKey(PHONE, -2_000)!,
        direction: 'debit',
        name: 'Forfait fictif',
        status: 'confirmed',
        isFixedCost: true,
        isSubscription: true,
        cadence: 'monthly',
        amountType: 'fixed',
        typicalAmountCents: 2_000,
        confidence: 0.9,
        lastSeenDate: '2026-11-03',
      })
      await tx.insert(transactionsTable).values(
        await bankRows(tx, [
          row(checking.id, 240_000, 'income'),
          row(checking.id, -65_000, 'expense', { categoryId: cat.rent }),
          row(checking.id, -2_000, 'expense', {
            categoryId: cat.telecom,
            rawLabel: PHONE,
            bookingDate: '2026-11-03',
          }),
          row(checking.id, -30_000, 'expense', { categoryId: cat.flow_food }),
          row(checking.id, 1_000, 'expense', { categoryId: cat.flow_food }),
          row(checking.id, -200_000, 'expense', {
            categoryId: cat.flow_car,
            isOneOff: true,
          }),
          row(livret.id, -40_000, 'transfer', internal),
          row(checking.id, 40_000, 'transfer', internal),
          row(checking.id, -10_000, 'transfer', internal),
          row(other.id, 10_000, 'transfer', internal),
          row(checking.id, -99_000, 'expense', {
            categoryId: cat.flow_food,
            bookingDate: '2026-10-31',
          }),
        ]),
      )
      return cat
    }

    it('sends each euro of the month where it went', async () => {
      await inRollback(async (tx, flow) => {
        const cat = await seed(tx)
        const result = await flow.month('2026-11', NOW)
        expect(result.month).toBe('2026-11')
        expect(result.sources).toEqual([
          { key: 'income', amountCents: 240_000 },
          { key: 'reserves', amountCents: 40_000 },
          { key: 'balance', amountCents: 16_000 },
        ])
        const blocks = Object.fromEntries(
          result.blocks.map((b) => [
            b.key,
            b.parts.map((p) => [p.categoryId ?? p.key, p.amountCents]),
          ]),
        )
        expect(blocks).toEqual({
          fixed: [[cat.rent, 65_000]],
          subscriptions: [[cat.telecom, 2_000]],
          everyday: [
            [cat.flow_car, 200_000],
            [cat.flow_food, 29_000],
          ],
        })
        const sum = (items: { amountCents: number }[]) =>
          items.reduce((total, item) => total + item.amountCents, 0)
        expect(sum(result.sources)).toBe(sum(result.blocks))
      })
    })

    it('shows money set aside and what is left', async () => {
      await inRollback(async (tx, flow) => {
        const [checking, livret] = await tx
          .insert(accountsTable)
          .values([
            { name: 'Compte test', type: 'checking', position: 0 },
            { name: 'Livret test', type: 'savings', position: 1 },
          ])
          .returning()
        const cat = await categories(tx)
        const internal = { categoryId: cat.internal_transfer }
        await tx
          .insert(transactionsTable)
          .values(
            await bankRows(tx, [
              row(checking.id, 200_000, 'income'),
              row(checking.id, -50_000, 'expense', { categoryId: cat.rent }),
              row(checking.id, -30_000, 'transfer', internal),
              row(livret.id, 30_000, 'transfer', internal),
            ]),
          )
        const result = await flow.month('2026-11', NOW)
        expect(result.sources).toEqual([
          { key: 'income', amountCents: 200_000 },
        ])
        expect(result.blocks.map((b) => [b.key, b.amountCents])).toEqual([
          ['fixed', 50_000],
          ['saved', 30_000],
          ['left', 120_000],
        ])
        expect(result.blocks[1].parts[0].key).toBe('savings')
      })
    })
  },
)
