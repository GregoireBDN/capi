import { asSpecOwner } from '#/database/testing/spec-owner'
import '#/load-env'
import { BadRequestException } from '@nestjs/common'
import { and, asc, eq } from 'drizzle-orm'
import { drizzle, PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { AccountsService } from '#/accounts/accounts.service'
import * as schema from '#/database/schema'
import { accountsTable, balanceSnapshotsTable } from '#/database/schema'
import type { AccountType } from '#/database/schema/domain-enums'
import { refreshEstimates } from './estimates'
import { InvestmentsService } from './investments.service'

/**
 * Estimated month ends (#939) against the test database: the database's
 * rules and the services that write them. Synthetic data only; every test
 * runs in a transaction that is rolled back.
 */

type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

const ROLLBACK = Symbol('rollback')
const s = balanceSnapshotsTable

/** 18 December 2026, mid-morning in Paris. */
const NOW = new Date('2026-12-18T09:00:00Z')
const TODAY = '2026-12-18'

describe.skipIf(!process.env.DATABASE_URL)('estimated values (#939)', () => {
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
        await asSpecOwner(tx)
        await fn(tx)
        throw ROLLBACK
      })
      .catch((error: unknown) => {
        if (error !== ROLLBACK) throw error
      })
  }

  async function refused(
    tx: Tx,
    constraint: string,
    write: (nested: Tx) => Promise<unknown>,
  ) {
    await expect(
      tx.transaction(async (nested) => {
        await write(nested)
      }),
    ).rejects.toMatchObject({ cause: { constraint_name: constraint } })
  }

  async function account(tx: Tx, type: AccountType) {
    const [created] = await tx
      .insert(accountsTable)
      .values({ name: 'Compte fictif', type })
      .returning()
    return created.id
  }

  async function value(
    tx: Tx,
    accountId: string,
    date: string,
    valueCents: number,
    source: 'typed' | 'estimated' = 'typed',
  ) {
    await tx.insert(s).values({ accountId, date, valueCents, source })
  }

  async function points(tx: Tx, accountId: string) {
    return tx
      .select({ date: s.date, valueCents: s.valueCents, source: s.source })
      .from(s)
      .where(eq(s.accountId, accountId))
      .orderBy(asc(s.date))
  }

  it('keeps an estimate to a month end after the latest real value', async () => {
    await inRollback(async (tx) => {
      const savings = await account(tx, 'savings')
      const life = await account(tx, 'life_insurance')
      await value(tx, life, '2026-10-31', 1_000_00)
      const rule = 'balance_snapshots_estimate_rules'
      await refused(tx, rule, (nested) =>
        value(nested, savings, '2026-11-30', 1_00, 'estimated'),
      )
      await refused(tx, rule, (nested) =>
        value(nested, life, '2026-11-29', 1_00, 'estimated'),
      )
      await refused(tx, rule, (nested) =>
        nested.insert(s).values({
          accountId: life,
          date: '2026-11-30',
          valueCents: 1_00,
          contributionsCents: 1_00,
          source: 'estimated',
        }),
      )
      // Not on or before a real value.
      await value(tx, life, '2026-12-05', 1_000_00)
      await refused(tx, rule, (nested) =>
        value(nested, life, '2026-11-30', 1_00, 'estimated'),
      )
      await tx
        .delete(s)
        .where(and(eq(s.accountId, life), eq(s.date, '2026-12-05')))
      await value(tx, life, '2026-11-30', 1_002_00, 'estimated')
      expect((await points(tx, life)).at(-1)?.source).toBe('estimated')
    })
  })

  it('drops the estimates on or before a real value, on any write', async () => {
    await inRollback(async (tx) => {
      const pea = await account(tx, 'brokerage')
      await value(tx, pea, '2026-08-31', 5_000_00)
      await value(tx, pea, '2026-09-30', 5_000_00, 'estimated')
      await value(tx, pea, '2026-10-31', 5_000_00, 'estimated')
      await value(tx, pea, '2026-11-30', 5_000_00, 'estimated')
      // A statement typed on an estimated day replaces it (upsert).
      await tx
        .insert(s)
        .values({ accountId: pea, date: '2026-10-31', valueCents: 5_100_00 })
        .onConflictDoUpdate({
          target: [s.accountId, s.date],
          set: { valueCents: 5_100_00, source: 'typed' },
        })
      expect(await points(tx, pea)).toEqual([
        { date: '2026-08-31', valueCents: 5_000_00, source: 'typed' },
        { date: '2026-10-31', valueCents: 5_100_00, source: 'typed' },
        { date: '2026-11-30', valueCents: 5_000_00, source: 'estimated' },
      ])
    })
  })

  it('writes the month ends again from the real values', async () => {
    await inRollback(async (tx) => {
      const life = await account(tx, 'life_insurance')
      const cash = await account(tx, 'checking')
      await value(tx, life, '2025-09-30', 50_000_00)
      await value(tx, life, '2026-09-30', 50_500_00)
      expect(await refreshEstimates(tx, TODAY)).toBe(2)
      // Twice gives the same rows.
      expect(await refreshEstimates(tx, TODAY)).toBe(2)
      expect(await points(tx, life)).toEqual([
        { date: '2025-09-30', valueCents: 50_000_00, source: 'typed' },
        { date: '2026-09-30', valueCents: 50_500_00, source: 'typed' },
        // 1 % a year: 50 500 € × 1 % × 31 / 365 = 42,89 €.
        { date: '2026-10-31', valueCents: 50_542_89, source: 'estimated' },
        { date: '2026-11-30', valueCents: 50_584_40, source: 'estimated' },
      ])
      expect(await points(tx, cash)).toEqual([])
      // An archived account keeps its history as it is.
      await tx
        .update(accountsTable)
        .set({ archivedAt: NOW })
        .where(eq(accountsTable.id, life))
      expect(await refreshEstimates(tx, TODAY)).toBe(0)
      expect(await points(tx, life)).toHaveLength(4)
    })
  })

  it('estimates again after a typed value, and refuses to delete one', async () => {
    await inRollback(async (tx) => {
      const database = { db: tx } as never
      const accounts = new AccountsService(database)
      const investments = new InvestmentsService(database, accounts)
      const pea = (
        await accounts.create({ name: 'PEA fictif', type: 'brokerage' })
      ).id
      await investments.upsert(pea, '2026-09-15', { valueCents: 8_000_00 }, NOW)
      expect((await points(tx, pea)).map((p) => p.source)).toEqual([
        'typed',
        'estimated',
        'estimated',
        'estimated',
      ])
      await investments.upsert(pea, '2026-10-31', { valueCents: 8_200_00 }, NOW)
      expect(await points(tx, pea)).toEqual([
        { date: '2026-09-15', valueCents: 8_000_00, source: 'typed' },
        { date: '2026-10-31', valueCents: 8_200_00, source: 'typed' },
        { date: '2026-11-30', valueCents: 8_200_00, source: 'estimated' },
      ])
      await expect(
        investments.remove(pea, '2026-11-30', NOW),
      ).rejects.toBeInstanceOf(BadRequestException)
      const [listed] = await accounts.list({ asOf: '2026-11-30' }, tx)
      expect(listed).toMatchObject({
        balanceCents: 8_200_00,
        balanceEstimated: true,
      })
      // Deleting the typed value estimates from the one before.
      await investments.remove(pea, '2026-10-31', NOW)
      expect((await points(tx, pea)).map((p) => p.date)).toEqual([
        '2026-09-15',
        '2026-09-30',
        '2026-10-31',
        '2026-11-30',
      ])
    })
  })
})
