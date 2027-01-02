import '#/load-env'
import { eq, sql } from 'drizzle-orm'
import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { AccountsService } from '#/accounts/accounts.service'
import { CryptoPricesService } from '#/crypto/crypto-prices.service'
import * as schema from '#/database/schema'
import {
  accountsTable,
  cryptoAssetAliasesTable,
  cryptoPriceHistoryTable,
  cryptoPricesTable,
  securitiesTable,
  securityPricesTable,
} from '#/database/schema'
import { setOwner } from '#/database/owner-scope'
import { asPriceFeed } from '#/database/price-feed'
import { asSpecOwner } from '#/database/testing/spec-owner'
import { acceptedTerms, usersTable } from '#/user/user.schema'
import { DividendsService } from './dividends.service'
import { PositionsService } from './positions.service'
import { ManualPricesService } from './prices/manual-prices.service'

/**
 * #821, #822 (API pentest #573): the reference data every user reads
 * (securities, crypto prices) is never changed by one user's request, and
 * what a user types — a security's name, a manual price, a ticker's price
 * id — changes their own figures only. Two synthetic users, synthetic ISINs
 * and amounts; every test is rolled back.
 */

type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

const ROLLBACK = Symbol('rollback')
const NOW = new Date('2026-11-05T10:00:00Z')
const WORLD = 'ZZ00MSCIWD03'

describe.skipIf(!process.env.DATABASE_URL)(
  'shared reference data (#821)',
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
      a: string
      b: string
      as: (user: string) => Promise<void>
      positions: PositionsService
      dividends: DividendsService
      prices: CryptoPricesService
      byHand: ManualPricesService
      account: (type?: 'brokerage' | 'securities') => Promise<string>
    }

    async function inRollback(fn: (f: Fixture) => Promise<void>) {
      await db
        .transaction(async (tx) => {
          const a = await asSpecOwner(tx)
          const [other] = await tx
            .insert(usersTable)
            .values({
              email: 'spec-other@capi.test',
              name: 'Spec other',
              ...acceptedTerms(),
            })
            .returning({ id: usersTable.id })
          const database = { db: tx } as never
          const accounts = new AccountsService(database)
          await fn({
            tx,
            a,
            b: other.id,
            as: (user) => setOwner(tx, user),
            positions: new PositionsService(database, accounts),
            byHand: new ManualPricesService(database, accounts),
            dividends: new DividendsService(database, accounts),
            prices: new CryptoPricesService(database, {
              provider: null,
              ttlMs: 60_000,
            }),
            account: async (type = 'brokerage') => {
              const [created] = await tx
                .insert(accountsTable)
                .values({ name: 'Compte fictif', type })
                .returning({ id: accountsTable.id })
              return created.id
            },
          })
          throw ROLLBACK
        })
        .catch((error: unknown) => {
          if (error !== ROLLBACK) throw error
        })
    }

    /** Runs `write` in a savepoint and returns the Postgres error code. */
    async function refusal(tx: Tx, write: (nested: Tx) => Promise<unknown>) {
      try {
        await tx.transaction(async (nested) => {
          await write(nested)
        })
      } catch (error) {
        const cause = (error as { cause?: { code?: string } }).cause
        return cause?.code ?? (error as { code?: string }).code
      }
      return null
    }

    const statement = (name: string, priceEur: string) => ({
      cashCents: 0,
      lines: [
        { isin: WORLD, name, quantity: '10', unitCostEur: '100', priceEur },
      ],
    })

    it("keeps a user's security name and prices when another user types others", async () => {
      await inRollback(
        async ({ a, b, as, positions, byHand, dividends, account }) => {
          const pea = await account()
          await positions.putStatement(
            pea,
            '2026-11-01',
            statement('ETF Monde fictif', '110'),
            'typed',
            NOW,
          )
          const cto = await account('securities')
          await dividends.create(
            cto,
            { paidOn: '2026-11-02', amountCents: 500, isin: WORLD },
            NOW,
          )

          await as(b)
          const theirs = await account()
          await positions.putStatement(
            theirs,
            '2026-11-01',
            statement('ZZB renamed', '999999'),
            'typed',
            NOW,
          )
          await byHand.setPrice(
            { isin: WORLD, day: '2026-11-03', priceEur: '888888' },
            NOW,
          )
          const seenByB = await positions.get(theirs, NOW)
          expect(seenByB.lines[0]).toMatchObject({
            name: 'ZZB renamed',
            priceEur: '888888',
          })

          await as(a)
          const seenByA = await positions.get(pea, NOW)
          expect(seenByA.lines[0]).toMatchObject({
            name: 'ETF Monde fictif',
            priceEur: '110',
            valueCents: 110_000,
          })
          const theirDividends = await dividends.list(cto, NOW)
          expect(theirDividends.dividends[0].securityName).toBe(
            'ETF Monde fictif',
          )
        },
      )
    })

    it('lists only the securities a user named (#822)', async () => {
      await inRollback(async ({ b, as, positions, account }) => {
        const pea = await account()
        await positions.putStatement(
          pea,
          '2026-11-01',
          statement('ETF Monde fictif', '110'),
          'typed',
          NOW,
        )
        expect((await positions.securities()).map((s) => s.isin)).toEqual([
          WORLD,
        ])
        await as(b)
        expect(await positions.securities()).toEqual([])
      })
    })

    it("keeps a user's manual crypto price to that user", async () => {
      await inRollback(async ({ a, b, as, prices }) => {
        await prices.setManualPrice('zz-coin', '5', NOW)
        const mine = await prices.quotes(['zz-coin'], 'none', NOW)
        expect(mine.quotes.get('zz-coin')).toMatchObject({
          priceEur: '5',
          source: 'manual',
        })

        await as(b)
        await prices.setManualPrice('zz-coin', '999999', NOW)
        expect(
          (await prices.quotes(['zz-coin'], 'none', NOW)).quotes.get('zz-coin')
            ?.priceEur,
        ).toBe('999999')
        await as(a)
        expect(
          (await prices.quotes(['zz-coin'], 'none', NOW)).quotes.get('zz-coin')
            ?.priceEur,
        ).toBe('5')
      })
    })

    describe('database rules', () => {
      it('refuses a change of a security to the API, and lets it add a new one', async () => {
        await inRollback(async ({ tx }) => {
          await tx
            .insert(securitiesTable)
            .values({ isin: WORLD, name: 'Premier' })
          // `capi_app` has no UPDATE nor DELETE on securities: 42501.
          expect(
            await refusal(tx, (nested) =>
              nested
                .update(securitiesTable)
                .set({ name: 'Renommé' })
                .where(eq(securitiesTable.isin, WORLD)),
            ),
          ).toBe('42501')
          expect(
            await refusal(tx, (nested) =>
              nested
                .delete(securitiesTable)
                .where(eq(securitiesTable.isin, WORLD)),
            ),
          ).toBe('42501')
        })
      })

      it("refuses a write to the feed's prices from a user's request", async () => {
        await inRollback(async ({ tx }) => {
          const row = {
            assetId: 'zz-coin',
            priceEur: '1',
            source: 'provider' as const,
            fetchedAt: NOW,
          }
          // Row-level security: a user is named, so no write passes (42501).
          expect(
            await refusal(tx, (nested) =>
              nested.insert(cryptoPricesTable).values(row),
            ),
          ).toBe('42501')
          expect(
            await refusal(tx, (nested) =>
              nested.insert(cryptoPriceHistoryTable).values({
                assetId: 'zz-coin',
                day: '2026-11-01',
                priceEur: '1',
                source: 'provider',
              }),
            ),
          ).toBe('42501')

          // The feed (no user named) writes them; a user then changes nothing.
          await asPriceFeed(tx, (feed) =>
            feed.insert(cryptoPricesTable).values(row),
          )
          const changed = await tx
            .update(cryptoPricesTable)
            .set({ priceEur: '999999' })
            .where(eq(cryptoPricesTable.assetId, 'zz-coin'))
            .returning({ id: cryptoPricesTable.id })
          expect(changed).toEqual([])
          expect(
            await tx
              .delete(cryptoPricesTable)
              .where(eq(cryptoPricesTable.assetId, 'zz-coin'))
              .returning({ id: cryptoPricesTable.id }),
          ).toEqual([])
          const [kept] = await tx
            .select({ priceEur: cryptoPricesTable.priceEur })
            .from(cryptoPricesTable)
            .where(eq(cryptoPricesTable.assetId, 'zz-coin'))
          expect(Number(kept.priceEur)).toBe(1)
          // The user is named again after the feed's write.
          const [owner] = await tx.execute<{ id: string | null }>(
            sql`select app_user_id() as id`,
          )
          expect(owner.id).not.toBeNull()
        })
      })

      it('keeps only the feed’s prices in the shared tables', async () => {
        await inRollback(async ({ tx }) => {
          expect(
            await refusal(tx, (nested) =>
              asPriceFeed(nested, (feed) =>
                feed.insert(cryptoPricesTable).values({
                  assetId: 'zz-coin',
                  priceEur: '1',
                  source: 'manual',
                  fetchedAt: NOW,
                }),
              ),
            ),
          ).toBe('23514')
        })
      })

      it('keeps security prices and ticker aliases to their user', async () => {
        await inRollback(async ({ tx, b, as }) => {
          await tx
            .insert(securitiesTable)
            .values({ isin: WORLD, name: 'Premier' })
          const [security] = await tx
            .select({ id: securitiesTable.id })
            .from(securitiesTable)
            .where(eq(securitiesTable.isin, WORLD))
          await tx.insert(securityPricesTable).values({
            securityId: security.id,
            day: '2026-11-01',
            priceEur: '110',
            source: 'manual',
          })
          await tx.insert(cryptoAssetAliasesTable).values({
            ticker: 'ZZC',
            assetId: 'zz-coin',
            symbol: 'ZZC',
            name: 'Pièce fictive',
          })
          await as(b)
          expect(await tx.select().from(securityPricesTable)).toEqual([])
          expect(await tx.select().from(cryptoAssetAliasesTable)).toEqual([])
          // B's own alias of the same ticker is theirs alone.
          await tx.insert(cryptoAssetAliasesTable).values({
            ticker: 'ZZC',
            assetId: 'zz-other',
            symbol: 'ZZC',
            name: 'Autre',
          })
          expect(
            await tx
              .select({ assetId: cryptoAssetAliasesTable.assetId })
              .from(cryptoAssetAliasesTable),
          ).toEqual([{ assetId: 'zz-other' }])
        })
      })
    })
  },
)
