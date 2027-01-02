import { asSpecOwner } from '#/database/testing/spec-owner'
import '#/load-env'
import { eq, sql } from 'drizzle-orm'
import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { AccountsService } from '#/accounts/accounts.service'
import { switchEveryModuleOn } from '#/database/request-scope/module-switches'
import * as schema from '#/database/schema'
import {
  accountsTable,
  announcedDividendsTable,
  dividendRefusalsTable,
  dividendsTable,
  securitiesTable,
  userModulesTable,
} from '#/database/schema'
import type { AccountType } from '#/database/schema/domain-enums'
import { InvestmentsService } from '#/investments/investments.service'
import { DividendProposalsService } from './dividend-proposals.service'
import { DividendsService } from './dividends.service'
import { PositionsService } from './positions.service'

/**
 * The dividends proposed (#1658) against the test database: synthetic
 * securities and amounts, every test rolled back.
 */
type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

const ROLLBACK = Symbol('rollback')
const NOW = new Date('2026-11-05T10:00:00Z')
const WORLD = 'ZZ00MSCIWD03'

describe.skipIf(!process.env.DATABASE_URL)('dividend proposals', () => {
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
    proposals: DividendProposalsService
    dividends: DividendsService
    investments: InvestmentsService
    account: (type?: AccountType) => Promise<string>
    /** Holds so many of the world ETF since a day. */
    hold: (accountId: string, day: string, quantity: string) => Promise<unknown>
    announce: (
      over?: Partial<typeof announcedDividendsTable.$inferInsert>,
    ) => Promise<string>
  }

  async function inRollback(fn: (f: Fixture) => Promise<void>) {
    await db
      .transaction(async (tx) => {
        await asSpecOwner(tx)
        await switchEveryModuleOn(tx)
        const database = { db: tx } as never
        const accounts = new AccountsService(database)
        const positions = new PositionsService(database, accounts)
        const [security] = await tx
          .insert(securitiesTable)
          .values({ isin: WORLD, name: 'ETF Monde fictif' })
          .returning({ id: securitiesTable.id })
        await fn({
          tx,
          proposals: new DividendProposalsService(database, accounts),
          dividends: new DividendsService(database, accounts),
          investments: new InvestmentsService(database, accounts),
          account: async (type = 'brokerage') => {
            const [created] = await tx
              .insert(accountsTable)
              .values({ name: 'Titres fictifs', type })
              .returning({ id: accountsTable.id })
            return created.id
          },
          hold: (accountId, day, quantity) =>
            positions.putStatement(
              accountId,
              day,
              {
                cashCents: 0,
                lines: [
                  {
                    isin: WORLD,
                    name: 'ETF Monde fictif',
                    quantity,
                    priceEur: '100',
                  },
                ],
              },
              'typed',
              NOW,
            ),
          announce: async (over = {}) => {
            const [row] = await tx
              .insert(announcedDividendsTable)
              .values({
                securityId: security.id,
                exDay: '2026-10-12',
                paidOn: '2026-10-15',
                amountPerShare: '5.5',
                currency: 'EUR',
                ...over,
              })
              .returning({ id: announcedDividendsTable.id })
            return row.id
          },
        })
        throw ROLLBACK
      })
      .catch((error: unknown) => {
        if (error !== ROLLBACK) throw error
      })
  }

  it('proposes what was held the day before the ex-dividend day, on each account', () =>
    inRollback(async ({ proposals, account, hold, announce }) => {
      const pea = await account()
      const cto = await account('securities')
      await hold(pea, '2026-10-11', '3')
      await hold(pea, '2026-10-12', '8')
      // Bought on the ex-dividend day: paid nothing.
      await hold(cto, '2026-10-12', '5')
      const announcedId = await announce()
      expect(await proposals.list(NOW)).toEqual([
        {
          announcedId,
          accountId: pea,
          accountName: 'Titres fictifs',
          isin: WORLD,
          securityName: 'ETF Monde fictif',
          exDay: '2026-10-12',
          paidOn: '2026-10-15',
          quantity: '3',
          amountPerShare: '5.5',
          currency: 'EUR',
          amountCents: 1_650,
        },
      ])
      await hold(cto, '2026-10-01', '2')
      expect(
        (await proposals.list(NOW)).map((p) => [p.accountId, p.amountCents]),
      ).toEqual(
        expect.arrayContaining([
          [pea, 1_650],
          [cto, 1_100],
        ]),
      )
    }))

  it('says no amount in another currency, rounds half to even in euros', () =>
    inRollback(async ({ proposals, account, hold, announce }) => {
      await hold(await account(), '2026-01-31', '2.5')
      await announce({ currency: 'USD' })
      // 2.5 × 0.25 = 0.625 €.
      await announce({
        exDay: '2026-06-10',
        paidOn: '2026-06-15',
        amountPerShare: '0.25',
      })
      expect(
        (await proposals.list(NOW)).map((p) => [p.currency, p.amountCents]),
      ).toEqual([
        ['USD', null],
        ['EUR', 62],
      ])
    }))

  it('leaves the ones to come, those older than a year and the accounts hidden', () =>
    inRollback(async ({ tx, proposals, account, hold, announce }) => {
      const pea = await account()
      await hold(pea, '2025-01-31', '3')
      await announce({ exDay: '2026-11-04', paidOn: '2026-11-06' })
      await announce({ exDay: '2025-11-03', paidOn: '2025-11-05' })
      expect(await proposals.list(NOW)).toEqual([])
      await announce()
      expect(await proposals.list(NOW)).toHaveLength(1)
      await tx
        .update(userModulesTable)
        .set({ enabled: false })
        .where(eq(userModulesTable.module, 'pea'))
      expect(await proposals.list(NOW)).toEqual([])
      await tx
        .update(userModulesTable)
        .set({ enabled: true })
        .where(eq(userModulesTable.module, 'pea'))
      await tx
        .update(accountsTable)
        .set({ archivedAt: NOW })
        .where(eq(accountsTable.id, pea))
      expect(await proposals.list(NOW)).toEqual([])
    }))

  it('is written once when confirmed, corrected after tax, and asked no more', () =>
    inRollback(
      async ({
        proposals,
        dividends,
        investments,
        account,
        hold,
        announce,
      }) => {
        const pea = await account()
        await hold(pea, '2026-01-31', '3')
        const before = await investments.summary(NOW)
        const announcedId = await announce()
        // Found, it counts nowhere.
        expect(await investments.summary(NOW)).toEqual(before)
        expect((await dividends.list(pea, NOW)).totalCents).toBe(0)
        const confirm = () =>
          dividends.create(
            pea,
            // Paid later than announced: still this one.
            { paidOn: '2026-11-04', amountCents: 1_155, announcedId },
            NOW,
          )
        await confirm()
        const { dividends: kept } = await confirm()
        expect(kept).toEqual([
          expect.objectContaining({
            paidOn: '2026-11-04',
            amountCents: 1_155,
            isin: WORLD,
          }),
        ])
        expect(await proposals.list(NOW)).toEqual([])
        await dividends.remove(pea, kept[0].id, NOW)
        expect(await proposals.list(NOW)).toHaveLength(1)
      },
    ))

  it('does not ask for one already typed around its payment day', () =>
    inRollback(async ({ proposals, dividends, account, hold, announce }) => {
      const cto = await account('securities')
      await hold(cto, '2026-01-31', '3')
      await announce()
      const type = (paidOn: string, isin: string | null) =>
        dividends.create(cto, { paidOn, amountCents: 1_200, isin }, NOW)
      await type('2026-10-15', null)
      await type('2026-09-30', WORLD)
      expect(await proposals.list(NOW)).toHaveLength(1)
      await type('2026-10-29', WORLD)
      expect(await proposals.list(NOW)).toEqual([])
    }))

  it('remembers « Pas reçu » on that account alone, until taken back', () =>
    inRollback(async ({ proposals, account, hold, announce }) => {
      const pea = await account()
      const cto = await account('securities')
      await hold(pea, '2026-01-31', '3')
      await hold(cto, '2026-01-31', '3')
      const announcedId = await announce()
      await proposals.refuse(pea, announcedId)
      await proposals.refuse(pea, announcedId)
      expect((await proposals.list(NOW)).map((p) => p.accountId)).toEqual([cto])
      await proposals.takeBack(pea, announcedId)
      expect(await proposals.list(NOW)).toHaveLength(2)
    }))

  it('refuses an account without titles and a proposal it does not know', () =>
    inRollback(async ({ proposals, dividends, account, announce }) => {
      const announcedId = await announce()
      const unknown = '00000000-0000-4000-8000-000000000000'
      await expect(
        proposals.refuse(await account('savings'), announcedId),
      ).rejects.toThrow('Only a PEA or a compte-titres')
      const pea = await account()
      await expect(proposals.refuse(pea, unknown)).rejects.toThrow('not found')
      await expect(
        dividends.create(
          pea,
          { paidOn: '2026-10-15', amountCents: 1, announcedId: unknown },
          NOW,
        ),
      ).rejects.toThrow('not found')
    }))

  describe('database rules', () => {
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

    it('keeps what was announced whole, once a day for a security', () =>
      inRollback(async ({ announce, tx }) => {
        await announce()
        for (const [constraint, over] of [
          ['announced_dividends_user_security_day_unique', {}],
          [
            'announced_dividends_amount_positive',
            { exDay: '2026-01-02', amountPerShare: '0' },
          ],
          [
            'announced_dividends_days',
            { exDay: '2026-10-13', paidOn: '2026-10-12' },
          ],
          [
            'announced_dividends_currency',
            { exDay: '2026-01-02', currency: 'eur' },
          ],
        ] as const) {
          await refused(tx, constraint, (nested) =>
            nested.insert(announcedDividendsTable).values({
              securityId: sql`(select id from securities where isin = ${WORLD})`,
              exDay: '2026-10-12',
              paidOn: '2026-10-15',
              amountPerShare: '5.5',
              currency: 'EUR',
              ...over,
            } as never),
          )
        }
      }))

    it('links a dividend and a refusal once, on an account with titles', () =>
      inRollback(async ({ tx, account, announce }) => {
        const announcedId = await announce()
        const pea = await account()
        const savings = await account('savings')
        const r = dividendRefusalsTable
        await refused(tx, 'dividends_account_type', (nested) =>
          nested.insert(r).values({ accountId: savings, announcedId }),
        )
        await tx.insert(r).values({ accountId: pea, announcedId })
        await refused(tx, 'dividend_refusals_once', (nested) =>
          nested.insert(r).values({ accountId: pea, announcedId }),
        )
        const dividend = {
          accountId: pea,
          paidOn: '2026-10-15',
          amountCents: 1,
          announcedId,
        }
        await tx.insert(dividendsTable).values(dividend)
        await refused(tx, 'dividends_announced_once', (nested) =>
          nested.insert(dividendsTable).values(dividend),
        )
        // The announcement gone, what was received stays.
        await tx.delete(announcedDividendsTable)
        expect(await tx.select().from(r)).toEqual([])
        expect(await tx.select().from(dividendsTable)).toEqual([
          expect.objectContaining({ announcedId: null, amountCents: 1 }),
        ])
      }))
  })
})
