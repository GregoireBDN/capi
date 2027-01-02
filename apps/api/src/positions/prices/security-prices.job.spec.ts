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
  announcedDividendsTable,
  balanceSnapshotsTable,
  securityPricesTable,
} from '#/database/schema'
import { asSpecOwner } from '#/database/testing/spec-owner'
import { acceptedTerms, usersTable } from '#/user/user.schema'
import { PositionsService } from '../positions.service'
import { ManualPricesService } from './manual-prices.service'
import {
  type AnnouncedDividend,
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
    dividendsAsked: string[]
    announced: () => Promise<(typeof announcedDividendsTable.$inferSelect)[]>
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
    {
      dailyCalls = 20,
      dividends = () => [],
      dividendCalls = 0,
    }: {
      dailyCalls?: number
      dividends?: (isin: string) => AnnouncedDividend[]
      dividendCalls?: number
    } = {},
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
        const dividendsAsked: string[] = []
        const job = new SecurityPricesJob(database, {
          onlyFor: 'Spec-Owner@capi.test',
          provider: {
            dailyCalls,
            latestClose: async (isin) => {
              asked.push(isin)
              return answer(isin)
            },
            dividendCalls: () => dividendCalls,
            dividends: async (isin) => {
              dividendsAsked.push(isin)
              return dividends(isin)
            },
          },
        })
        await fn({
          job,
          asked,
          dividendsAsked,
          announced: () =>
            tx
              .select()
              .from(announcedDividendsTable)
              .orderBy(asc(announcedDividendsTable.exDay)),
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
      { dailyCalls: 1 },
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

  describe('the dividends of what is held (#1658)', () => {
    const paid = (over: Partial<AnnouncedDividend> = {}) => ({
      exDay: '2026-10-12',
      paidOn: '2026-10-15',
      amountPerShare: '1.24',
      currency: 'EUR',
      ...over,
    })

    it('reads them once a week, a correction keeping the same row', () => {
      let answer = [paid(), paid({ exDay: '2026-11-20', paidOn: '2026-11-25' })]
      return inRollback(
        close,
        async ({ job, hold, dividendsAsked, announced, as }) => {
          await hold('2026-10-31', WORLD)
          await job.run(NOW)
          await job.run(TOMORROW)
          expect(dividendsAsked).toEqual([WORLD])
          await as('owner')
          // The one to come waits for a later reading.
          const [first, ...others] = await announced()
          expect(others).toEqual([])
          expect(first).toMatchObject(
            paid({ amountPerShare: '1.240000000000' }),
          )
          answer = [paid({ amountPerShare: '1.3' })]
          await job.run(new Date('2026-11-12T09:00:00Z'))
          expect(dividendsAsked).toHaveLength(2)
          await as('owner')
          expect(await announced()).toEqual([
            expect.objectContaining({
              id: first.id,
              amountPerShare: '1.300000000000',
            }),
          ])
        },
        { dividends: () => answer },
      )
    })

    it('keeps calls for them, and leaves the prices the rest', () =>
      inRollback(
        close,
        async ({ job, hold, asked, dividendsAsked }) => {
          await hold('2026-10-31', WORLD, EMERGING)
          await job.run(NOW)
          expect(asked).toHaveLength(1)
          expect(dividendsAsked).toHaveLength(2)
          // The next day, every call is for the prices.
          await job.run(TOMORROW)
          expect(asked).toHaveLength(3)
          expect(dividendsAsked).toHaveLength(2)
        },
        { dailyCalls: 5, dividendCalls: 2 },
      ))

    it('asks about a security sold since, never about another account’s', () =>
      inRollback(
        close,
        async ({ job, hold, positions, dividendsAsked, as }) => {
          const account = await hold('2026-01-31', WORLD)
          await positions.putStatement(
            account,
            '2026-06-30',
            { cashCents: 0, lines: [] },
            'typed',
            NOW,
          )
          await as('friend')
          await hold('2026-10-31', EMERGING)
          await job.run(NOW)
          expect(dividendsAsked).toEqual([WORLD])
        },
      ))

    it('stops at a failure and logs no security', () => {
      const warn = vi.spyOn(Logger.prototype, 'warn').mockReturnValue()
      warn.mockClear()
      return inRollback(
        close,
        async ({ job, hold, dividendsAsked }) => {
          await hold('2026-10-31', WORLD, EMERGING)
          await job.run(NOW)
          expect(dividendsAsked).toHaveLength(1)
          expect(warn.mock.calls.flat()).toEqual([
            'Announced dividends stopped (malformed)',
          ])
          // The other one is not held back by it.
          await job.run(NOW)
          expect(new Set(dividendsAsked)).toEqual(new Set([WORLD, EMERGING]))
        },
        {
          dividends: () => {
            throw new SecurityPriceError('malformed')
          },
        },
      )
    })
  })
})
