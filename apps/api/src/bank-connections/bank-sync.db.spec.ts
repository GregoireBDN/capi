import '#/load-env'
import {
  ConflictException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common'
import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { DAY_MS } from '#/common/durations'
import { dataUntil, dataUntilByAccount } from '#/coverage'
import * as schema from '#/database/schema'
import { bankConnectionsTable, importsTable } from '#/database/schema'
import type { ImportDetailDto } from '#/imports/dto/import.dto'
import { cicCsv, withBalances } from '#/imports/testing/cic-csv-fixture'
import { BankConnectorError } from './bank-connector'
import {
  NOW,
  operation,
  OPERATIONS,
  type SyncFixture,
  withSync,
  YESTERDAY,
} from './testing/sync-fixture'

/**
 * Reading a connected account into an import (#1313), on the test database,
 * the provider played in memory. Synthetic data only, each test rolled back.
 */

type Db = PostgresJsDatabase<typeof schema>

describe.skipIf(!process.env.DATABASE_URL)('Bank sync (#1313)', () => {
  let client: postgres.Sql
  let db: Db

  beforeAll(() => {
    client = postgres(process.env.DATABASE_URL!, { max: 1 })
    db = drizzle(client, { schema })
  })
  afterAll(async () => {
    await client.end()
  })

  const run = (fn: (f: SyncFixture) => Promise<void>) => withSync(db, fn)

  it('proposes what it read, and writes nothing until confirmed', () =>
    run(async (f) => {
      const result = await f.sync()
      expect(result).toMatchObject({
        state: 'to_confirm',
        import: {
          source: 'bank_connection',
          status: 'pending',
          fileName: 'Banque fictive',
          periodEnd: YESTERDAY,
          alreadyImported: null,
          counts: { rows: 4, new: 4, duplicates: 0, conflicts: 0 },
        },
      })
      // A new account: 90 whole days, today left out.
      expect(f.bank.read).toEqual({ from: '2026-09-24', to: YESTERDAY })
      expect(await f.stored()).toEqual([])
      expect(await f.lastReadOn()).toBeNull()

      await f.imports.commit(result.import!.id, {})
      expect(await f.stored()).toHaveLength(4)
      expect(await f.lastReadOn()).toBe(YESTERDAY)
    }))

  it('creates nothing the second time', () =>
    run(async (f) => {
      await f.syncAndCommit()
      expect(await f.sync()).toEqual({ state: 'up_to_date', import: null })
      // A few days before the last one read.
      expect(f.bank.read).toEqual({ from: '2026-12-15', to: YESTERDAY })
      expect(await f.stored()).toHaveLength(4)
      expect(await f.tx.select().from(importsTable)).toHaveLength(1)
    }))

  it('counts quiet days as read, for the pages that compare months', () =>
    run(async (f) => {
      await f.syncAndCommit()
      const later = new Date(NOW.getTime() + 3 * DAY_MS)
      expect((await f.sync(later)).state).toBe('up_to_date')
      expect(await f.lastReadOn()).toBe('2026-12-25')
      const { accountId } = f
      expect(await dataUntil(f.tx, { accountId, now: later })).toBe(
        '2026-12-25',
      )
      const byAccount = await dataUntilByAccount(f.tx, later)
      expect(byAccount.get(accountId)).toBe('2026-12-25')
    }))

  it('finds an operation booked after its day was read', () =>
    run(async (f) => {
      await f.syncAndCommit()
      f.bank.operations = [
        ...OPERATIONS,
        operation('2026-12-19', -999, 'LIBRAIRIE FICTIVE'),
      ]
      const { import: pending } = await f.sync()
      expect(pending!.counts).toMatchObject({ new: 1, duplicates: 4 })
    }))

  it('shows days a CSV brought as probable duplicates, never as new', () =>
    run(async (f) => {
      const csv = cicCsv(
        withBalances(100_000, [
          { date: '2026-12-10', amountCents: -700, label: 'CAFE FICTIF' },
          {
            date: '2026-12-18',
            amountCents: -2_000,
            label: 'PAIEMENT CB 1812 LYON FAUXMARCHE CARTE 1234 ABCD',
          },
          ...[1, 2].map(() => ({
            date: '2026-12-20',
            amountCents: -450,
            label: 'PAIEMENT CB 2012 PARIS BOULANGERIE FICTIVE CARTE 1234',
          })),
        ]),
      )
      const file = await f.imports.preview({
        accountId: f.accountId,
        fileName: 'export.csv',
        buffer: csv,
      })
      await f.imports.commit(file.id, {})
      // Committed now, by the real clock: the day the days imported stop at.
      await f.tx.update(importsTable).set({ committedAt: NOW })

      const { import: pending } = await f.sync()
      // The whole of what the file covers, to be compared (#1526).
      expect(f.bank.read!.from).toBe('2026-12-10')
      expect(pending!.preview!.rows.map((row) => row.status)).toEqual([
        'conflict',
        'conflict',
        'conflict',
        'new',
      ])
      // Left as they are, only the new one is written.
      const committed = await f.imports.commit(pending!.id, {})
      expect(committed.counts).toMatchObject({ inserted: 1, skipped: 3 })
      expect(await f.stored()).toHaveLength(5)
    }))

  describe('a bank read and a file of the same days (#1521)', () => {
    /** The bank's own export: none of its labels has a word of the read's. */
    const exportOf = (...payments: number[]) =>
      cicCsv(
        withBalances(
          100_000,
          payments.map((amountCents) => ({
            date: '2026-12-18',
            amountCents,
            label:
              'PAIEMENT CB 1812 VILLE-EXEMPLE LIBRAIRIE INVENTEE CARTE 1234',
          })),
        ),
      )
    const upload = (f: SyncFixture, buffer: Buffer) =>
      f.imports.preview({
        accountId: f.accountId,
        fileName: 'export.csv',
        buffer,
      })
    const statusesOn = (pending: ImportDetailDto, day: string) =>
      pending
        .preview!.rows.filter((row) => row.bookingDate === day)
        .map((row) => [row.status, row.conflictReason])

    it('matches the read after the file by day and amount, whatever the labels', () =>
      run(async (f) => {
        const file = await upload(f, exportOf(-2_000))
        await f.imports.commit(file.id, {})
        await f.tx.update(importsTable).set({ committedAt: NOW })

        const { import: pending } = await f.sync()
        expect(statusesOn(pending!, '2026-12-18')).toEqual([
          ['conflict', 'Same amount, same day'],
        ])
        // Left out by default: the payment is stored once.
        await f.imports.commit(pending!.id, {})
        const stored = await f.stored()
        expect(
          stored.filter((row) => row.bookingDate === '2026-12-18'),
        ).toHaveLength(1)
      }))

    it('matches the file after the read, one to one', () =>
      run(async (f) => {
        await f.syncAndCommit()
        // Two payments of the amount in the file, one in the read.
        const file = await upload(f, exportOf(-2_000, -2_000))
        expect(statusesOn(file, '2026-12-18')).toEqual([
          ['conflict', 'Same amount, same day'],
          ['new', null],
        ])
      }))

    it('leaves a second file to the labels', () =>
      run(async (f) => {
        const file = await upload(f, exportOf(-2_000))
        await f.imports.commit(file.id, {})
        const other = await f.imports.preview({
          accountId: f.accountId,
          fileName: 'autre.csv',
          source: 'standard_csv',
          buffer: Buffer.from(
            'date;amount;label\n2026-12-18;-20,00;FAUXMARCHE LYON\n',
          ),
        })
        expect(statusesOn(other, '2026-12-18')).toEqual([['new', null]])
      }))
  })

  it('does not skip the days after a file that holds one booked ahead', () =>
    run(async (f) => {
      const file = await f.imports.preview({
        accountId: f.accountId,
        fileName: 'export.csv',
        buffer: cicCsv(
          withBalances(100_000, [
            { date: '2026-12-10', amountCents: -700, label: 'CAFE FICTIF' },
            { date: '2026-12-21', amountCents: -900, label: 'DEBIT DIFFERE' },
          ]),
        ),
      })
      await f.imports.commit(file.id, {})
      await f.tx
        .update(importsTable)
        .set({ committedAt: new Date('2026-12-11T12:00:00Z') })
      await f.sync()
      expect(f.bank.read!.from).toBe('2026-12-04')
    }))

  it('is undone like an import, and its days read again', () =>
    run(async (f) => {
      const first = await f.syncAndCommit()
      const later = new Date(NOW.getTime() + 10 * DAY_MS)
      f.bank.operations = [
        ...OPERATIONS,
        operation('2026-12-30', -3_300, 'GARAGE FICTIF'),
      ]
      await f.syncAndCommit(later)
      expect(await f.lastReadOn()).toBe('2027-01-01')

      expect(await f.imports.remove(first.id)).toMatchObject({
        result: 'undone',
        removedTransactions: 4,
      })
      expect(await f.lastReadOn()).toBe('2026-09-23')
      const { import: again } = await f.sync(later)
      expect(again!.counts).toMatchObject({ new: 4, duplicates: 1 })
    }))

  it('replaces the preview never confirmed, and leaves a file’s', () =>
    run(async (f) => {
      const file = await f.imports.preview({
        accountId: f.accountId,
        fileName: 'export.csv',
        buffer: cicCsv(
          withBalances(0, [
            { date: '2026-12-10', amountCents: 700, label: 'REMISE FICTIVE' },
          ]),
        ),
      })
      const first = await f.sync()
      const second = await f.sync()
      expect(second.import!.counts.new).toBe(4)
      const left = await f.tx.select({ id: importsTable.id }).from(importsTable)
      expect(left.map(({ id }) => id).sort()).toEqual(
        [file.id, second.import!.id].sort(),
      )
      expect(left).not.toContainEqual({ id: first.import!.id })
    }))

  it('lists what it could not read, to be typed, on the days read', () =>
    run(async (f) => {
      f.bank.unreadable = { amount: 1, label: 1 }
      const { import: pending } = await f.sync()
      expect(pending!.preview!.issues).toMatchObject([
        { lineNumber: 5, message: 'Invalid amount' },
        { lineNumber: 6, message: 'Missing label' },
      ])
      const fixed = await f.imports.fixLine(pending!.id, 5, {
        bookingDate: '2026-12-19',
        amountCents: -1_000,
        rawLabel: 'ACHAT TAPE',
      })
      expect(fixed).toMatchObject({
        periodStart: '2026-09-24',
        periodEnd: YESTERDAY,
        counts: { new: 5, issues: 1 },
      })
    }))

  it('says the consent is over, and keeps it so until renewed', () =>
    run(async (f) => {
      f.bank.failure = new BankConnectorError('consent_ended')
      const ended = { state: 'consent_ended', import: null }
      expect(await f.sync()).toEqual(ended)
      const [stored] = await f.tx.select().from(bankConnectionsTable)
      expect(stored.state).toBe('ended')
      f.bank.failure = null
      f.bank.read = null
      expect(await f.sync()).toEqual(ended)
      expect(f.bank.read).toBeNull()
    }))

  it('reads nothing once the consent’s last day has passed', () =>
    run(async (f) => {
      const after = new Date(NOW.getTime() + 180 * DAY_MS)
      expect((await f.sync(after)).state).toBe('consent_ended')
      expect(f.bank.read).toBeNull()
    }))

  it('changes nothing when the provider does not answer', () =>
    run(async (f) => {
      const pending = await f.sync()
      f.bank.failure = new BankConnectorError('unavailable')
      await expect(f.sync()).rejects.toThrow(ServiceUnavailableException)
      f.bank.failure = new BankConnectorError('rate_limited')
      await expect(f.sync()).rejects.toThrow(ServiceUnavailableException)
      expect(await f.tx.select().from(importsTable)).toMatchObject([
        { id: pending.import!.id },
      ])
    }))

  it('is refused to a bank account that feeds none, or is not there', () =>
    run(async (f) => {
      await f.feeds.set(f.ids.connectionId, f.ids.connectedAccountId, null)
      await expect(f.sync()).rejects.toThrow(ConflictException)
      await f.service.end(f.ids.connectionId, NOW)
      await expect(f.sync()).rejects.toThrow(NotFoundException)
    }))

  it('always has its days: the database refuses one without', () =>
    run(async (f) => {
      const error: unknown = await f.tx
        .transaction((tx) =>
          tx.insert(importsTable).values({
            accountId: f.accountId,
            source: 'bank_connection',
            fileName: 'Banque fictive',
            fileHash: 'fixture',
          }),
        )
        .catch((e: unknown) => e)
      expect(
        (error as { cause?: { constraint_name?: string } }).cause
          ?.constraint_name,
      ).toBe('imports_connection_days')
    }))
})
