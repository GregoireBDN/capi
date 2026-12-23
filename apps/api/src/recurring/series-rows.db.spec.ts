import { asSpecOwner } from '#/database/testing/spec-owner'
import '#/load-env'
import { eq } from 'drizzle-orm'
import { drizzle, PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { addMonths } from '#/common/calendar'
import * as schema from '#/database/schema'
import {
  accountsTable,
  recurringItemsTable,
  seriesRowsTable,
  transactionsTable,
} from '#/database/schema'
import { bankRows } from '#/transactions/testing/bank-rows'
import { readItems, readStoredItems } from './recurring-items'
import { RecurringService } from './recurring.service'
import { keepSeriesRows } from './series-rows'

/**
 * The item each row's label names, kept for the jobs (#1376): kept by a
 * detection run, read back without a label with the answer the labels
 * give, and the database's own rules on the table. Synthetic rows only,
 * each test rolled back.
 */

type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

const ROLLBACK = Symbol('rollback')
const TODAY = '2026-12-10'
const LABEL = 'PRLV SEPA SALLEFAKEZ MENSUEL'

interface Fixture {
  tx: Tx
  accountId: string
  recurring: RecurringService
  /** Bank rows of `label` on the account, by booking date and amount. */
  bank: (
    rows: readonly [bookingDate: string, amountCents: number][],
    label?: string,
  ) => Promise<string[]>
  kept: () => Promise<{ transactionId: string; itemId: string }[]>
  refused: (statement: () => Promise<unknown>) => Promise<string>
}

describe.skipIf(!process.env.DATABASE_URL)(
  'Series rows, kept for the jobs (#1376)',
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

    let hashes = 0
    async function withFixture(fn: (f: Fixture) => Promise<void>) {
      await db
        .transaction(async (tx) => {
          await asSpecOwner(tx)
          const [account] = await tx
            .insert(accountsTable)
            .values({ name: 'Compte test', type: 'checking' })
            .returning({ id: accountsTable.id })
          await fn({
            tx,
            accountId: account.id,
            recurring: new RecurringService({ db: tx } as never),
            bank: async (rows, label = LABEL) =>
              (
                await tx
                  .insert(transactionsTable)
                  .values(
                    await bankRows(
                      tx,
                      rows.map(([bookingDate, amountCents]) => ({
                        accountId: account.id,
                        bookingDate,
                        amountCents,
                        rawLabel: label,
                        kind: 'expense' as const,
                        dedupeHash: `series-rows-${++hashes}`,
                      })),
                    ),
                  )
                  .returning({ id: transactionsTable.id })
              ).map((row) => row.id),
            kept: () =>
              tx
                .select({
                  transactionId: seriesRowsTable.transactionId,
                  itemId: seriesRowsTable.itemId,
                })
                .from(seriesRowsTable),
            refused: async (statement) => {
              try {
                await tx.transaction(async () => {
                  await statement()
                })
              } catch (error) {
                const cause = (error as { cause?: { message?: string } }).cause
                return cause?.message ?? (error as Error).message
              }
              throw new Error('expected the database to refuse it')
            },
          })
          throw ROLLBACK
        })
        .catch((error) => {
          if (error !== ROLLBACK) throw error
        })
    }

    /** Five monthly charges up to December 8, the last two at a new price. */
    const charges = (f: Fixture) =>
      f.bank(
        Array.from({ length: 5 }, (_, i) => [
          addMonths('2026-12-08', i - 4),
          i < 3 ? -2_099 : -2_499,
        ]),
      )

    it('a detection run keeps each row of a series, and drops what left it', () =>
      withFixture(async (f) => {
        const ids = await charges(f)
        const [other] = await f.bank(
          [['2026-12-02', -4_200]],
          'CARTE MAGASINFAKEZ',
        )
        await f.recurring.detect(TODAY)
        const [item] = await f.recurring.list('suggested', TODAY)
        expect(
          (await f.kept()).map((row) => row.transactionId).sort(),
        ).toEqual([...ids].sort())
        expect(new Set((await f.kept()).map((row) => row.itemId))).toEqual(
          new Set([item.id]),
        )
        expect(ids).not.toContain(other)

        // Nothing new: nothing written again.
        expect(await keepSeriesRows(f.tx)).toBe(0)

        // A row deleted goes with its link; the item deleted, all of them.
        await f.tx
          .delete(transactionsTable)
          .where(eq(transactionsTable.id, ids[0]))
        expect(await f.kept()).toHaveLength(4)
        await f.tx
          .delete(recurringItemsTable)
          .where(eq(recurringItemsTable.id, item.id))
        expect(await f.kept()).toEqual([])
      }))

    it('a series followed by hand has its rows kept at once', () =>
      withFixture(async (f) => {
        const [id] = await f.bank([['2026-12-08', -2_099]])
        await f.recurring.followTransaction(
          { transactionId: id, cadence: 'monthly' },
          TODAY,
        )
        const [item] = await f.recurring.list('confirmed', TODAY)
        expect(await f.kept()).toEqual([
          { transactionId: id, itemId: item.id },
        ])
      }))

    it('read without a label, a series says what its labels say', () =>
      withFixture(async (f) => {
        await charges(f)
        await f.recurring.detect(TODAY)
        const [item] = await f.recurring.list('suggested', TODAY)
        await f.recurring.confirm([item.id], TODAY)
        // A one-off and a transfer of the same label never count.
        const [oneOff, transfer] = await f.bank([
          ['2026-12-09', -9_900],
          ['2026-12-09', -8_800],
        ])
        await f.tx
          .update(transactionsTable)
          .set({ isOneOff: true })
          .where(eq(transactionsTable.id, oneOff))
        await f.tx
          .update(transactionsTable)
          .set({ kind: 'transfer' })
          .where(eq(transactionsTable.id, transfer))
        await f.recurring.detect(TODAY)

        const [read] = await readItems(f.tx, undefined, TODAY)
        const [stored] = await readStoredItems(f.tx, undefined, TODAY)
        expect(read.priceChangedOn).toBe('2026-11-08')
        const figures = (dto: typeof read) => ({
          priceChangedOn: dto.priceChangedOn,
          priceChangeCents: dto.priceChangeCents,
          previousAmountCents: dto.previousAmountCents,
          typicalAmountCents: dto.typicalAmountCents,
          latestAmountCents: dto.latestAmountCents,
          lastSeenDate: dto.lastSeenDate,
          nextExpectedDate: dto.nextExpectedDate,
          active: dto.active,
          occurrences: dto.occurrences,
          amountRuns: dto.amountRuns,
        })
        expect(figures(stored)).toEqual(figures(read))
        expect(stored.name).toBe('')
      }))

    it('an item with no row kept stands as its detection stored it', () =>
      withFixture(async (f) => {
        await charges(f)
        await f.recurring.detect(TODAY)
        await f.tx.delete(seriesRowsTable)
        const [stored] = await readStoredItems(f.tx, undefined, TODAY)
        expect(stored).toMatchObject({
          lastSeenDate: '2026-12-08',
          typicalAmountCents: 2_499,
          priceChangedOn: null,
          occurrenceCount: 0,
        })
      }))

    it('the database refuses a row kept twice, or to a series of another account', () =>
      withFixture(async (f) => {
        const [id] = await charges(f)
        await f.recurring.detect(TODAY)
        const [item] = await f.recurring.list('suggested', TODAY)
        expect(
          await f.refused(() =>
            f.tx
              .insert(seriesRowsTable)
              .values({ transactionId: id, itemId: item.id }),
          ),
        ).toMatch(/series_rows_once/)

        const [elsewhere] = await f.tx
          .insert(accountsTable)
          .values({ name: 'Autre compte', type: 'checking' })
          .returning({ id: accountsTable.id })
        const [row] = await f.tx
          .insert(transactionsTable)
          .values(
            await bankRows(f.tx, [
              {
                accountId: elsewhere.id,
                bookingDate: '2026-12-08',
                amountCents: -2_099,
                rawLabel: LABEL,
                kind: 'expense' as const,
                dedupeHash: 'series-rows-elsewhere',
              },
            ]),
          )
          .returning({ id: transactionsTable.id })
        expect(
          await f.refused(() =>
            f.tx
              .insert(seriesRowsTable)
              .values({ transactionId: row.id, itemId: item.id }),
          ),
        ).toMatch(/of its own account only/)
      }))
  },
)
