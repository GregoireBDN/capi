import { asSpecOwner } from '#/database/testing/spec-owner'
import '#/load-env'
import { BadRequestException, NotFoundException } from '@nestjs/common'
import { drizzle, PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import * as schema from '#/database/schema'
import { balanceSnapshotsTable, savingsRatesTable } from '#/database/schema'
import { AccountsService } from './accounts.service'
import { InterestService } from './interest.service'

/**
 * Integration checks against the migrated test database. Every test runs in
 * a transaction that is rolled back. Synthetic data only.
 */

type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

const ROLLBACK = Symbol('rollback')
/** 16 June 2027, noon in Paris: 11 half-months are over. */
const NOW = new Date('2027-06-16T10:00:00Z')

describe.skipIf(!process.env.DATABASE_URL)('InterestService (database)', () => {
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
      interest: InterestService
      account: (type: 'checking' | 'savings') => Promise<string>
    }) => Promise<void>,
  ) {
    await db
      .transaction(async (tx) => {
        await asSpecOwner(tx)
        const database = { db: tx } as never
        const accounts = new AccountsService(database)
        await fn({
          tx,
          interest: new InterestService(database),
          account: async (type) =>
            (await accounts.create({ name: 'Compte de test', type })).id,
        })
        throw ROLLBACK
      })
      .catch((error: unknown) => {
        if (error !== ROLLBACK) throw error
      })
  }

  it('reads the year from the balances and the rates typed', () =>
    inRollback(async ({ tx, interest, account }) => {
      const id = await account('savings')
      await tx
        .insert(balanceSnapshotsTable)
        .values({ accountId: id, date: '2026-12-01', valueCents: 100_000 })
      expect(await interest.interest(id, NOW)).toMatchObject({
        currentBps: null,
        rates: [],
        totalCents: 0,
      })
      await interest.setRate(id, '2027-01-01', 240)
      await interest.setRate(id, '2027-07-01', 480)
      expect(await interest.interest(id, NOW)).toEqual({
        year: 2027,
        currentBps: 240,
        rates: [
          { effectiveFrom: '2027-07-01', bps: 480 },
          { effectiveFrom: '2027-01-01', bps: 240 },
        ],
        earnedCents: 1_100,
        upcomingCents: 2_500,
        totalCents: 3_600,
        paidOn: '2027-12-31',
      })
    }))

  it('replaces the rate of the same day, and removes one', () =>
    inRollback(async ({ interest, account }) => {
      const id = await account('savings')
      await interest.setRate(id, '2027-01-01', 240)
      await interest.setRate(id, '2027-01-01', 170)
      expect((await interest.interest(id, NOW)).rates).toEqual([
        { effectiveFrom: '2027-01-01', bps: 170 },
      ])
      expect((await interest.removeRate(id, '2027-01-01')).rates).toEqual([])
      await expect(interest.removeRate(id, '2027-01-01')).rejects.toThrow(
        NotFoundException,
      )
    }))

  it('refuses another kind of account and a day that is not one', () =>
    inRollback(async ({ interest, account }) => {
      const checking = await account('checking')
      await expect(interest.interest(checking)).rejects.toThrow(
        BadRequestException,
      )
      await expect(
        interest.setRate(checking, '2027-01-01', 170),
      ).rejects.toThrow(BadRequestException)
      const savings = await account('savings')
      await expect(
        interest.setRate(savings, '2027-02-30', 170),
      ).rejects.toThrow(BadRequestException)
    }))

  it.each([
    ['another kind of account', 'checking', 170, 'savings_rates_only_savings'],
    ['a rate under zero', 'savings', -1, 'savings_rates_bps_range'],
    ['a rate over 20 %', 'savings', 2_001, 'savings_rates_bps_range'],
  ] as const)('the database refuses %s', (_, type, bps, constraint) =>
    inRollback(async ({ tx, account }) => {
      const accountId = await account(type)
      await expect(
        tx.transaction((inner) =>
          inner
            .insert(savingsRatesTable)
            .values({ accountId, effectiveFrom: '2027-01-01', bps }),
        ),
      ).rejects.toMatchObject({ cause: { constraint_name: constraint } })
    }),
  )

  it('the database refuses two rates on one day', () =>
    inRollback(async ({ tx, account }) => {
      const accountId = await account('savings')
      const row = { accountId, effectiveFrom: '2027-01-01', bps: 170 }
      await tx.insert(savingsRatesTable).values(row)
      await expect(
        tx.transaction((inner) => inner.insert(savingsRatesTable).values(row)),
      ).rejects.toMatchObject({
        cause: { constraint_name: 'savings_rates_account_day_unique' },
      })
    }))
})
