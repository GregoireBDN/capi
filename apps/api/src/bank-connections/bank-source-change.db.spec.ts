import '#/load-env'
import { eq } from 'drizzle-orm'
import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import * as schema from '#/database/schema'
import { importsTable, transactionsTable } from '#/database/schema'
import { cicCsv, withBalances } from '#/imports/testing/cic-csv-fixture'
import {
  NOW,
  operation,
  type SyncFixture,
  withSync,
  YESTERDAY,
} from './testing/sync-fixture'

/**
 * An account beside its new source, when it changes (#1526), on the test
 * database. Synthetic data only, each test rolled back.
 */
describe.skipIf(!process.env.DATABASE_URL)('A change of source (#1526)', () => {
  let client: postgres.Sql
  let db: PostgresJsDatabase<typeof schema>

  beforeAll(() => {
    client = postgres(process.env.DATABASE_URL!, { max: 1 })
    db = drizzle(client, { schema })
  })
  afterAll(async () => {
    await client.end()
  })

  const run = (fn: (f: SyncFixture) => Promise<void>) => withSync(db, fn)

  type Line = [date: string, amountCents: number, label: string]

  const upload = (f: SyncFixture, lines: Line[], opening = 100_000) =>
    f.imports.preview({
      accountId: f.accountId,
      fileName: 'export.csv',
      buffer: cicCsv(
        withBalances(
          opening,
          lines.map(([date, amountCents, label]) => ({
            date,
            amountCents,
            label,
          })),
        ),
      ),
    })

  async function imported(f: SyncFixture, lines: Line[]) {
    const { id } = await upload(f, lines)
    await f.imports.commit(id, {})
    // Committed now, by the real clock: the day the days imported stop at.
    await f.tx.update(importsTable).set({ committedAt: NOW })
  }

  const typed = async (f: SyncFixture, ...[day, cents, label]: Line) => {
    const [entry] = await f.tx
      .insert(transactionsTable)
      .values({
        accountId: f.accountId,
        bookingDate: day,
        amountCents: cents,
        rawLabel: label,
        kind: 'expense',
        manual: true,
        dedupeHash: `manual:${day}:${label}`,
      })
      .returning()
    return entry
  }

  /** A file of November and December, two entries typed by hand. */
  async function heldAccount(f: SyncFixture) {
    await imported(f, [
      ['2026-11-12', -3_000, 'PAIEMENT CB 1211 VILLE LIBRAIRIE INVENTEE'],
      ['2026-11-20', -1_500, 'PAIEMENT CB 2011 VILLE CINEMA INVENTE'],
      ['2026-12-01', -2_500, 'PAIEMENT CB 0112 VILLE MARCHE INVENTE'],
    ])
    const matched = await typed(f, '2026-12-08', -1_200, 'Pizza')
    const alone = await typed(f, '2026-12-09', -700, 'Marché')
    f.bank.operations = [
      // Before anything Capi holds: not asked for.
      operation('2026-10-30', -999, 'AVANT'),
      operation('2026-11-12', -3_000, 'ACHAT 88 ZZ'),
      operation('2026-11-25', -4_000, 'ACHAT 89 ZZ'),
      operation('2026-12-01', -2_500, 'ACHAT 90 ZZ'),
      operation('2026-12-10', -1_200, 'ACHAT 91 ZZ'),
      operation('2026-12-15', -5_000, 'ACHAT 92 ZZ'),
    ]
    return { matched, alone }
  }

  it('counts, per month, both sides, the bank alone and Capi alone', () =>
    run(async (f) => {
      const { alone } = await heldAccount(f)
      const { import: pending } = await f.sync()
      expect(f.bank.read).toEqual({ from: '2026-11-12', to: YESTERDAY })
      const comparison = pending!.preview!.comparison!
      expect(comparison.months).toEqual([
        // The pizza typed is the bank's; the 5 000 is new.
        expect.objectContaining({
          month: '2026-12',
          both: 2,
          onlyInSource: 1,
          onlyInCapi: 1,
        }),
        {
          month: '2026-11',
          both: 1,
          onlyInSource: 1,
          onlyInCapi: 1,
          // The file's balances stop on the 20th: they agree up to there.
          balanceGapCents: 0,
        },
      ])
      expect(comparison.onlyInCapi).toMatchObject([
        { id: alone.id, amountCents: -700, origin: 'typed', label: 'Marché' },
        { bookingDate: '2026-11-20', amountCents: -1_500, origin: 'imported' },
      ])
      // The 25 November payment is at the bank, not in the file's balances.
      expect(comparison.months[0].balanceGapCents).toBe(4_000)
    }))

  it('writes nothing, and loses nothing when abandoned', () =>
    run(async (f) => {
      await heldAccount(f)
      const before = await f.stored()
      const { import: pending } = await f.sync()
      expect(await f.stored()).toEqual(before)
      expect(await f.lastReadOn()).toBeNull()

      await f.imports.remove(pending!.id)
      expect(await f.stored()).toEqual(before)
      expect(await f.lastReadOn()).toBeNull()
      const { import: again } = await f.sync()
      expect(again!.preview!.comparison).toEqual(pending!.preview!.comparison)
    }))

  it('logs no label, amount or balance', () =>
    run(async (f) => {
      await heldAccount(f)
      // Nest's logger and the console both end on the process's streams.
      const streams = [process.stdout, process.stderr].map((stream) =>
        vi.spyOn(stream, 'write').mockReturnValue(true),
      )
      const consoles = (['log', 'warn', 'error'] as const).map((level) =>
        vi.spyOn(console, level).mockReturnValue(undefined),
      )
      await f.sync()
      const written = JSON.stringify(
        [...streams, ...consoles].flatMap((spy) => spy.mock.calls),
      )
      vi.restoreAllMocks()
      expect(written).not.toMatch(/ACHAT|INVENTE|Pizza|Marché|700|4.?000/)
    }))

  it('keeps what only Capi has, once confirmed', () =>
    run(async (f) => {
      const { alone } = await heldAccount(f)
      const { import: pending } = await f.sync()
      await f.imports.commit(pending!.id, {})
      const stored = await f.stored()
      const { onlyInCapi } = pending!.preview!.comparison!
      expect(stored.map(({ id }) => id)).toEqual(
        expect.arrayContaining(onlyInCapi.map(({ id }) => id)),
      )
      expect(stored.find(({ id }) => id === alone.id)).toMatchObject({
        amountCents: alone.amountCents,
        rawLabel: alone.rawLabel,
        bookingDate: alone.bookingDate,
        manual: true,
      })
      // The next read is an ordinary one.
      f.bank.operations.push(operation('2026-12-20', -100, 'ACHAT 93 ZZ'))
      const { import: next } = await f.sync()
      expect(next!.preview!.comparison).toBeNull()
    }))

  it('is kept when a line is typed in the preview', () =>
    run(async (f) => {
      await heldAccount(f)
      f.bank.unreadable = { amount: 1 }
      const { import: pending } = await f.sync()
      const fixed = await f.imports.fixLine(pending!.id, 6, {
        bookingDate: '2026-11-20',
        amountCents: -1_500,
        rawLabel: 'CINEMA',
      })
      expect(fixed.preview!.comparison!.months[1]).toMatchObject({
        both: 2,
        onlyInCapi: 0,
      })
    }))

  it('shows what only Capi has even when the bank brings nothing new', () =>
    run(async (f) => {
      f.bank.operations = [operation('2026-12-18', -2_000, 'FAUXMARCHE LYON')]
      await imported(f, [
        ['2026-12-17', -800, 'KIOSQUE INVENTE'],
        ['2026-12-18', -2_000, 'FAUXMARCHE LYON'],
      ])
      const { state, import: pending } = await f.sync()
      expect(state).toBe('to_confirm')
      expect(pending!.counts).toMatchObject({ new: 0 })
      expect(pending!.preview!.comparison!.onlyInCapi).toHaveLength(1)
    }))

  it('says nothing of an account that held nothing', () =>
    run(async (f) => {
      const { import: pending } = await f.sync()
      expect(pending!.preview!.comparison).toBeNull()
    }))

  describe('the other way, a file after the bank', () => {
    const FILE: Line[] = [
      ['2026-12-18', -2_000, 'PAIEMENT CB 1812 VILLE FAUXMARCHE'],
      ['2026-12-19', -300, 'PAIEMENT CB 1912 VILLE KIOSQUE'],
      ['2026-12-21', 150_000, 'VIR SALAIRE SOCIETE FICTIVE'],
    ]
    const unlink = (f: SyncFixture) =>
      f.feeds.set(f.ids.connectionId, f.ids.connectedAccountId, null)

    it('compares the first file only', () =>
      run(async (f) => {
        await f.syncAndCommit()
        await unlink(f)
        const file = await upload(f, FILE)
        const { months, onlyInCapi } = file.preview!.comparison!
        // Two bakery payments the file does not have.
        expect(months).toEqual([
          {
            month: '2026-12',
            both: 2,
            onlyInSource: 1,
            onlyInCapi: 2,
            balanceGapCents: 900,
          },
        ])
        expect(onlyInCapi).toMatchObject([
          { amountCents: -450, origin: 'imported' },
          { amountCents: -450, origin: 'imported' },
        ])

        await f.imports.commit(file.id, {})
        await f.tx
          .update(importsTable)
          .set({ committedAt: new Date() })
          .where(eq(importsTable.id, file.id))
        const second = await upload(f, FILE)
        expect(second.preview!.comparison).toBeNull()
      }))

    it('compares nothing while the bank still feeds the account', () =>
      run(async (f) => {
        await f.syncAndCommit()
        const file = await upload(f, FILE)
        expect(file.preview!.comparison).toBeNull()
      }))
  })
})
