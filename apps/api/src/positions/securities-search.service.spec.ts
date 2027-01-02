import { asSpecOwner } from '#/database/testing/spec-owner'
import '#/load-env'
import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { AccountsService } from '#/accounts/accounts.service'
import * as schema from '#/database/schema'
import { accountsTable } from '#/database/schema'
import { PositionsService } from './positions.service'
import {
  FOUND_PAGE,
  SecuritiesSearchService,
} from './securities-search.service'

const ROLLBACK = Symbol('rollback')
const NOW = new Date('2026-11-05T10:00:00Z')
/** A synthetic one, in no list. */
const OWN = 'ZZ00MSCIWD03'
const LVMH = 'FR0000121014'

describe.skipIf(!process.env.DATABASE_URL)('securities by name (#1955)', () => {
  let client: postgres.Sql
  let db: PostgresJsDatabase<typeof schema>

  beforeAll(() => {
    client = postgres(process.env.DATABASE_URL!, { max: 1 })
    db = drizzle(client, { schema })
  })
  afterAll(() => client.end())

  /** A user who holds `held`, each under the name they gave it. */
  async function holding(
    held: Record<string, { name: string; priceEur?: string }>,
    check: (search: SecuritiesSearchService) => Promise<void>,
  ) {
    await db
      .transaction(async (tx) => {
        await asSpecOwner(tx)
        const database = { db: tx } as never
        const positions = new PositionsService(
          database,
          new AccountsService(database),
        )
        const [pea] = await tx
          .insert(accountsTable)
          .values({ name: 'PEA fictif', type: 'brokerage' })
          .returning({ id: accountsTable.id })
        for (const [isin, line] of Object.entries(held))
          await positions.upsertLine(
            pea.id,
            isin,
            { ...line, quantity: '1' },
            NOW,
          )
        await check(new SecuritiesSearchService(database))
        throw ROLLBACK
      })
      .catch((error: unknown) => {
        if (error !== ROLLBACK) throw error
      })
  }

  it('offers the common ones before anything is typed', async () => {
    await holding({}, async (search) => {
      const { items } = await search.search('', 1, NOW)
      expect(items[0]).toEqual({
        isin: 'FR001400U5Q4',
        name: 'Amundi PEA Monde',
        ticker: 'DCAM',
        kind: 'etf',
        priceEur: null,
        priceDay: null,
      })
    })
  })

  it('finds the user’s own first, under their name and with their price', async () => {
    await holding(
      {
        [OWN]: { name: 'Fonds du Monde fictif', priceEur: '12.5' },
        [LVMH]: { name: 'Mes sacs' },
      },
      async (search) => {
        expect((await search.search('monde', 1, NOW)).items[0]).toEqual({
          isin: OWN,
          name: 'Fonds du Monde fictif',
          ticker: null,
          kind: null,
          priceEur: '12.5',
          priceDay: '2026-11-05',
        })
        // Found by the list's name too, once, and said as the user says it.
        const { items: lvmh } = await search.search('lvmh', 1, NOW)
        expect(
          lvmh.map(({ isin, name, ticker }) => ({ isin, name, ticker })),
        ).toEqual([{ isin: LVMH, name: 'Mes sacs', ticker: 'MC' }])
      },
    )
  })

  it('finds nothing for a name nobody knows', async () => {
    await holding({}, async (search) => {
      const none = { items: [], nextPage: null }
      expect(await search.search('zzzz', 1, NOW)).toEqual(none)
    })
  })

  it.each(['', 'amundi'])(
    'goes to the end of « %s » a page at a time, each once',
    async (typed) => {
      await holding({ [LVMH]: { name: 'Mes sacs' } }, async (search) => {
        const first = await search.search(typed, 1, NOW)
        expect(first).toMatchObject({ nextPage: 2 })
        expect(first.items).toHaveLength(FOUND_PAGE)
        const isins: string[] = []
        for (let page: number | null = 1; page; ) {
          const found = await search.search(typed, page, NOW)
          isins.push(...found.items.map(({ isin }) => isin))
          page = found.nextPage
        }
        expect(new Set(isins).size).toBe(isins.length)
        expect(isins.length).toBeGreaterThan(2 * FOUND_PAGE)
      })
    },
  )
})
