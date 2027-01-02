import '#/load-env'
import { Logger } from '@nestjs/common'
import { asc, eq } from 'drizzle-orm'
import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from 'vitest'
import { AccountsService } from '#/accounts/accounts.service'
import {
  DatabaseService,
  type DatabaseTransaction,
} from '#/database/database.service'
import { setOwner } from '#/database/owner-scope'
import * as schema from '#/database/schema'
import {
  accountsTable,
  balanceSnapshotsTable,
  securityPricesTable,
} from '#/database/schema'
import { asSpecOwner } from '#/database/testing/spec-owner'
import { acceptedTerms, usersTable } from '#/user/user.schema'
import { PositionsService } from '../positions.service'
import { ManualPricesService } from './manual-prices.service'
import {
  type ClosingPrice,
  SecurityPriceError,
} from './security-price-provider'
import { SecurityPricesJob } from './security-prices.job'

/**
 * The closing prices (#1656) against the test database, with a fake source:
 * synthetic securities and amounts, every test rolled back.
 */
const ROLLBACK = Symbol('rollback')
/** Thursday 5 November 2026, mid-morning in Paris. */
const NOW = new Date('2026-11-05T10:00:00Z')
const TOMORROW = new Date('2026-11-06T10:00:00Z')
const WORLD = 'ZZ00MSCIWD03'
const EMERGING = 'ZZ00EMMKT008'

describe.skipIf(!process.env.DATABASE_URL)('SecurityPricesJob', () => {
  let client: postgres.Sql
  let db: PostgresJsDatabase<typeof schema>

  beforeAll(() => {
    client = postgres(process.env.DATABASE_URL!, { max: 1 })
    db = drizzle(client, { schema })
  })
  afterAll(async () => {
    await client.end()
  })
  afterEach(() => vi.restoreAllMocks())

  type Answer = (isin: string) => ClosingPrice | null
  interface Fixture {
    job: SecurityPricesJob
    asked: string[]
    /** Holds 10 of each ISIN since a day, priced 100 € that day. */
    hold: (day: string, ...isins: string[]) => Promise<string>
    prices: () => Promise<{ day: string; priceEur: string; source: string }[]>
    values: (accountId: string) => Promise<Record<string, number>>
    positions: PositionsService
    byHand: ManualPricesService
    as: (who: 'owner' | 'friend') => Promise<void>
  }

  async function inRollback(
    answer: Answer,
    fn: (f: Fixture) => Promise<void>,
    dailyCalls = 20,
  ) {
    await db
      .transaction(async (tx) => {
        const owner = await asSpecOwner(tx)
        const [friend] = await tx
          .insert(usersTable)
          .values({
            email: 'spec-friend@capi.test',
            name: 'Spec friend',
            ...acceptedTerms(),
          })
          .returning({ id: usersTable.id })
        const database = DatabaseService.within(tx as DatabaseTransaction)
        const accounts = new AccountsService(database)
        const positions = new PositionsService(database, accounts)
        const byHand = new ManualPricesService(database, accounts)
        const asked: string[] = []
        const job = new SecurityPricesJob(database, {
          onlyFor: 'Spec-Owner@capi.test',
          provider: {
            dailyCalls,
            latestClose: async (isin) => {
              asked.push(isin)
              return answer(isin)
            },
          },
        })
        await fn({
          job,
          asked,
          positions,
          byHand,
          as: (who) => setOwner(tx, who === 'owner' ? owner : friend.id),
          hold: async (day, ...isins) => {
            const [account] = await tx
              .insert(accountsTable)
              .values({ name: `PEA ${day} ${isins.length}`, type: 'brokerage' })
              .returning({ id: accountsTable.id })
            await positions.putStatement(
              account.id,
              day,
              {
                cashCents: 0,
                lines: isins.map((isin) => ({
                  isin,
                  name: 'Titre fictif',
                  quantity: '10',
                  priceEur: '100',
                })),
              },
              'typed',
              NOW,
            )
            return account.id
          },
          prices: () =>
            tx
              .select({
                day: securityPricesTable.day,
                priceEur: securityPricesTable.priceEur,
                source: securityPricesTable.source,
              })
              .from(securityPricesTable)
              .orderBy(asc(securityPricesTable.day)),
          values: async (accountId) => {
            const rows = await tx
              .select()
              .from(balanceSnapshotsTable)
              .where(eq(balanceSnapshotsTable.accountId, accountId))
            return Object.fromEntries(rows.map((r) => [r.date, r.valueCents]))
          },
        })
        throw ROLLBACK
      })
      .catch((error: unknown) => {
        if (error !== ROLLBACK) throw error
      })
  }

  const close: Answer = () => ({ day: '2026-11-04', priceEur: '110.505' })

  it('writes the last close and the account’s value of its day', () =>
    inRollback(close, async ({ job, hold, prices, values, as }) => {
      const account = await hold('2026-10-31', WORLD)
      expect(await job.run(NOW)).toBe(1)
      await as('owner')
      expect(await prices()).toEqual([
        {
          day: '2026-10-31',
          priceEur: '100.000000000000',
          source: 'statement',
        },
        { day: '2026-11-04', priceEur: '110.505000000000', source: 'provider' },
      ])
      expect(await values(account)).toEqual({
        '2026-10-31': 100_000,
        '2026-11-04': 110_505,
      })
    }))

  it('asks nothing when the last weekday is priced, or without a source', () =>
    inRollback(close, async ({ job, hold, asked }) => {
      await hold('2026-11-04', WORLD)
      expect(await job.run(NOW)).toBe(0)
      expect(asked).toEqual([])
      const off = new SecurityPricesJob({} as never, null)
      expect(await off.run(NOW)).toBe(0)
    }))

  it('keeps a price typed on the day of the close', () =>
    inRollback(
      () => ({ day: '2026-11-03', priceEur: '1' }),
      async ({ job, hold, byHand, prices, as }) => {
        await hold('2026-10-31', WORLD)
        await byHand.setPrice(
          { isin: WORLD, day: '2026-11-03', priceEur: '105' },
          NOW,
        )
        expect(await job.run(NOW)).toBe(0)
        await as('owner')
        expect((await prices()).at(-1)).toMatchObject({
          priceEur: '105.000000000000',
          source: 'manual',
        })
      },
    ))

  it('never asks or writes for another account than the one served', () =>
    inRollback(close, async ({ job, hold, asked, prices, as }) => {
      await as('friend')
      await hold('2026-10-31', WORLD)
      expect(await job.run(NOW)).toBe(0)
      expect(asked).toEqual([])
      await as('friend')
      expect(await prices()).toHaveLength(1)
    }))

  it('asks once a day for a security without a euro price', () =>
    inRollback(
      () => null,
      async ({ job, hold, asked }) => {
        await hold('2026-10-31', WORLD)
        await job.run(NOW)
        await job.run(NOW)
        expect(asked).toEqual([WORLD])
        await job.run(TOMORROW)
        expect(asked).toHaveLength(2)
      },
    ))

  it('stops at the daily calls, the oldest price first', () =>
    inRollback(
      close,
      async ({ job, hold, asked }) => {
        await hold('2026-11-02', WORLD)
        await hold('2026-10-31', EMERGING)
        await job.run(NOW)
        await job.run(NOW)
        expect(asked).toEqual([EMERGING])
        await job.run(TOMORROW)
        expect(asked).toEqual([EMERGING, WORLD])
      },
      1,
    ))

  it('stops at a failure, keeps the prices and logs no security', () => {
    const warn = vi.spyOn(Logger.prototype, 'warn').mockReturnValue()
    return inRollback(
      () => {
        throw new SecurityPriceError('limit_reached')
      },
      async ({ job, hold, asked, prices, as }) => {
        await hold('2026-10-31', WORLD, EMERGING)
        expect(await job.run(NOW)).toBe(0)
        expect(asked).toHaveLength(1)
        await as('owner')
        expect(await prices()).toHaveLength(2)
        expect(warn.mock.calls.flat()).toEqual([
          'Security prices stopped (limit_reached); keeping the last known prices',
        ])
      },
    )
  })

  it('refuses a day to come and waits for the morning', () =>
    inRollback(
      () => ({ day: '2026-11-09', priceEur: '1' }),
      async ({ job, hold, asked }) => {
        await hold('2026-10-31', WORLD)
        expect(await job.run(new Date('2026-11-05T04:30:00Z'))).toBe(0)
        expect(asked).toEqual([])
        expect(await job.run(NOW)).toBe(0)
        expect(asked).toEqual([WORLD])
      },
    ))
})
