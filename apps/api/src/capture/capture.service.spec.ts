import { asSpecOwner } from '#/database/testing/spec-owner'
import '#/load-env'
import { BadRequestException, NotFoundException } from '@nestjs/common'
import { eq } from 'drizzle-orm'
import { drizzle, PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { CategorizationRulesService } from '#/categories/categorization-rules.service'
import * as schema from '#/database/schema'
import {
  accountsTable,
  categoriesTable,
  categorizationRulesTable,
  transactionsTable,
} from '#/database/schema'
import { CaptureService } from './capture.service'
import type { CaptureLineDto } from './dto/capture.dto'

/**
 * Payments captured on the phone (#1017), against the migrated test
 * database. Every test runs in a transaction that is rolled back. Synthetic
 * data only.
 */

type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

const ROLLBACK = Symbol('rollback')

/** 23:30 UTC on Oct 31 = 00:30 on Nov 1 in Paris. */
const NOW = new Date('2026-10-31T23:30:00Z')

interface Fixture {
  tx: Tx
  service: CaptureService
  checking: string
  groceries: string
  outings: string
}

const line = (overrides: Partial<CaptureLineDto> = {}): CaptureLineDto => ({
  amount: '12,40',
  merchant: 'Boulangerie Test',
  source: 'apple_pay',
  key: 'shortcut-0001',
  ...overrides,
})

describe.skipIf(!process.env.DATABASE_URL)('CaptureService (database)', () => {
  let client: postgres.Sql
  let db: Db

  beforeAll(() => {
    client = postgres(process.env.DATABASE_URL!, { max: 1 })
    db = drizzle(client, { schema })
  })

  afterAll(async () => {
    await client.end()
  })

  async function withFixture(fn: (f: Fixture) => Promise<void>) {
    await db
      .transaction(async (tx) => {
        await asSpecOwner(tx)
        const [checking] = await tx
          .insert(accountsTable)
          .values({ name: 'Checking', type: 'checking' })
          .returning()
        const [groceries, outings] = await tx
          .insert(categoriesTable)
          .values([
            {
              slug: 'capture_test_groceries',
              name: 'Courses test',
              kind: 'expense',
            },
            {
              slug: 'capture_test_outings',
              name: 'Sorties test',
              kind: 'expense',
            },
          ])
          .returning()
        await tx.insert(categorizationRulesTable).values({
          position: 0,
          labelPattern: 'boulangerie',
          categoryId: groceries.id,
        })
        const database = { db: tx } as never
        await fn({
          tx,
          service: new CaptureService(
            database,
            new CategorizationRulesService(database),
          ),
          checking: checking.id,
          groceries: groceries.id,
          outings: outings.id,
        })
        throw ROLLBACK
      })
      .catch((error: unknown) => {
        if (error !== ROLLBACK) throw error
      })
  }

  async function row(tx: Tx, id: string) {
    const [stored] = await tx
      .select()
      .from(transactionsTable)
      .where(eq(transactionsTable.id, id))
    return stored
  }

  async function captured(tx: Tx) {
    return tx
      .select()
      .from(transactionsTable)
      .where(eq(transactionsTable.toConfirm, true))
  }

  it('writes a manual line « à confirmer », today in Paris, filed by the matching rule', async () => {
    await withFixture(async ({ tx, service, checking, groceries }) => {
      const result = await service.capture(
        { lines: [line({ card: 'Carte test' })] },
        NOW,
      )
      expect(result.lines).toEqual([{ id: expect.any(String), created: true }])
      expect(await row(tx, result.lines[0].id)).toMatchObject({
        accountId: checking,
        bookingDate: '2026-11-01',
        amountCents: -1_240,
        rawLabel: 'Boulangerie Test',
        kind: 'expense',
        categoryId: groceries,
        needsReview: false,
        manual: true,
        importId: null,
        captureSource: 'apple_pay',
        toConfirm: true,
        captureKey: 'shortcut-0001',
        captureCard: 'Carte test',
        capturedAmount: null,
        capturedCurrency: null,
      })
    })
  })

  it.each([
    ['12,40', -1_240],
    ['12.40', -1_240],
    ['1 234,56', -123_456],
    ['1 234,56', -123_456],
    ['-8', 800],
    ['0,05', -5],
  ])('reads %s as %i cents exactly', async (amount, cents) => {
    await withFixture(async ({ tx, service }) => {
      const result = await service.capture(
        { lines: [line({ amount, merchant: 'Magasin' })] },
        NOW,
      )
      const stored = await row(tx, result.lines[0].id)
      expect(stored.amountCents).toBe(cents)
      expect(stored.kind).toBe(cents > 0 ? 'income' : 'expense')
      expect(stored.needsReview).toBe(true)
    })
  })

  it.each(['12,4,0', 'douze', '12.345', '0', '', '1e3', '2 000 000,00'])(
    'refuses %j with 400 and writes no line, not even the valid ones',
    async (amount) => {
      await withFixture(async ({ tx, service }) => {
        await expect(
          service.capture(
            {
              lines: [line(), line({ amount, key: 'shortcut-0002' })],
            },
            NOW,
          ),
        ).rejects.toBeInstanceOf(BadRequestException)
        expect(await captured(tx)).toEqual([])
      })
    },
  )

  it('refuses a day in the future (Paris) and writes nothing', async () => {
    await withFixture(async ({ tx, service }) => {
      await expect(
        service.capture({ lines: [line({ day: '2026-11-02' })] }, NOW),
      ).rejects.toBeInstanceOf(BadRequestException)
      expect(await captured(tx)).toEqual([])
    })
  })

  it('creates one line when the same key is sent twice', async () => {
    await withFixture(async ({ tx, service }) => {
      const first = await service.capture({ lines: [line()] }, NOW)
      const again = await service.capture(
        { lines: [line({ amount: '99,00' }), line({ key: 'shortcut-0003' })] },
        NOW,
      )
      expect(again.lines[0]).toEqual({ id: first.lines[0].id, created: false })
      expect(again.lines[1].created).toBe(true)
      const rows = await captured(tx)
      expect(rows).toHaveLength(2)
      expect((await row(tx, first.lines[0].id)).amountCents).toBe(-1_240)
    })
  })

  it('keeps a foreign amount as typed and holds 0 € until it is confirmed', async () => {
    await withFixture(async ({ tx, service }) => {
      const result = await service.capture(
        {
          lines: [line({ amount: '15.50', currency: 'USD', merchant: 'Shop' })],
        },
        NOW,
      )
      expect(await row(tx, result.lines[0].id)).toMatchObject({
        amountCents: 0,
        kind: 'expense',
        capturedAmount: '-15.500',
        capturedCurrency: 'USD',
      })
    })
  })

  it('lists the inbox and confirms a line into a category', async () => {
    await withFixture(async ({ tx, service, outings }) => {
      const { lines } = await service.capture(
        {
          lines: [
            line({ merchant: 'Cinéma', day: '2026-10-30' }),
            line({ key: 'shortcut-0002', day: '2026-10-29' }),
          ],
        },
        NOW,
      )
      const inbox = await service.inbox()
      expect(inbox.lines.map((l) => l.id)).toEqual([lines[1].id, lines[0].id])
      expect(inbox.lines[1]).toMatchObject({
        day: '2026-10-30',
        amountCents: -1_240,
        merchant: 'Cinéma',
        source: 'apple_pay',
        categoryId: null,
      })

      await service.confirm(lines[0].id, { categoryId: outings })
      expect(await row(tx, lines[0].id)).toMatchObject({
        toConfirm: false,
        categoryId: outings,
        kind: 'expense',
        needsReview: false,
        captureSource: 'apple_pay',
      })
      expect((await service.inbox()).lines).toHaveLength(1)
      await expect(service.confirm(lines[0].id, {})).rejects.toBeInstanceOf(
        NotFoundException,
      )
    })
  })

  it('refuses an unknown category on confirm', async () => {
    await withFixture(async ({ service }) => {
      const { lines } = await service.capture({ lines: [line()] }, NOW)
      await expect(
        service.confirm(lines[0].id, {
          categoryId: '00000000-0000-4000-8000-000000000000',
        }),
      ).rejects.toBeInstanceOf(BadRequestException)
    })
  })

  describe('a payment maybe declined (#1865)', () => {
    const pay = (key: string, overrides: Partial<CaptureLineDto> = {}) => ({
      lines: [line({ key, ...overrides })],
    })
    const doubts = async ({ service }: Fixture) =>
      (await service.inbox()).lines.map(({ id, doubt }) => ({ id, doubt }))

    it('marks the first of two same Apple Pay payments, whatever the card, and keeps both', async () => {
      await withFixture(async (f) => {
        const first = await f.service.capture(pay('shortcut-0001'), NOW)
        const second = await f.service.capture(
          pay('shortcut-0002', {
            card: 'Visa Test',
            merchant: 'BOULANGERIE  test',
          }),
          NOW,
        )
        expect(await doubts(f)).toEqual(
          expect.arrayContaining([
            { id: first.lines[0].id, doubt: 'paid_again' },
            { id: second.lines[0].id, doubt: null },
          ]),
        )
      })
    })

    it('marks nothing for another amount, merchant or way, nor the same key again', async () => {
      await withFixture(async (f) => {
        await f.service.capture(pay('shortcut-0001'), NOW)
        await f.service.capture(pay('shortcut-0001'), NOW)
        await f.service.capture(pay('shortcut-0002', { amount: '12,50' }), NOW)
        await f.service.capture(pay('shortcut-0003', { merchant: 'Café' }), NOW)
        await f.service.capture(
          pay('shortcut-0004', { source: 'dictation' }),
          NOW,
        )
        expect((await doubts(f)).filter(({ doubt }) => doubt)).toEqual([])
      })
    })

    it('marks nothing once five minutes have passed', async () => {
      await withFixture(async (f) => {
        await f.service.capture(pay('shortcut-0001'), NOW)
        await f.tx
          .update(transactionsTable)
          .set({ createdAt: new Date(Date.now() - 10 * 60_000) })
          .where(eq(transactionsTable.captureKey, 'shortcut-0001'))
        await f.service.capture(pay('shortcut-0002'), NOW)
        expect((await doubts(f)).filter(({ doubt }) => doubt)).toEqual([])
      })
    })

    it('keeps it for good: the line stays to file, and no later payment marks it again', async () => {
      await withFixture(async (f) => {
        const { lines } = await f.service.capture(pay('shortcut-0001'), NOW)
        await f.service.capture(pay('shortcut-0002'), NOW)
        await f.service.keep(lines[0].id)
        await expect(f.service.keep(lines[0].id)).rejects.toThrow(
          NotFoundException,
        )
        await f.service.capture(pay('shortcut-0003'), NOW)
        expect(await doubts(f)).toContainEqual({
          id: lines[0].id,
          doubt: null,
        })
      })
    })

    it('asks about a line already filed, and filing it answers too', async () => {
      await withFixture(async (f) => {
        const { lines } = await f.service.capture(pay('shortcut-0001'), NOW)
        const { id } = lines[0]
        await f.service.confirm(id, {})
        await f.service.capture(pay('shortcut-0002'), NOW)
        expect(await doubts(f)).toContainEqual({ id, doubt: 'paid_again' })
        await f.service.confirm(id, {})
        const [row] = await f.tx
          .select()
          .from(transactionsTable)
          .where(eq(transactionsTable.id, id))
        expect(row).toMatchObject({ toConfirm: false, declinedDoubt: 'kept' })
      })
    })
  })

  describe('database rules', () => {
    async function breaks(
      tx: Tx,
      values: Partial<typeof transactionsTable.$inferInsert>,
      constraint: string,
    ) {
      await expect(
        tx.transaction(async (inner) => {
          await inner.insert(transactionsTable).values({
            accountId: values.accountId!,
            bookingDate: '2026-10-01',
            amountCents: -100,
            rawLabel: 'Synthetic',
            kind: 'expense',
            manual: true,
            dedupeHash: `manual:${crypto.randomUUID()}`,
            ...values,
          })
        }),
      ).rejects.toMatchObject({ cause: { constraint_name: constraint } })
    }

    it('keeps capture columns to captured manual lines', async () => {
      await withFixture(async ({ tx, checking }) => {
        await breaks(
          tx,
          { accountId: checking, toConfirm: true },
          'transactions_to_confirm_only_captured',
        )
        // Only a captured payment may have been declined (#1865).
        await breaks(
          tx,
          { accountId: checking, declinedDoubt: 'not_at_bank' },
          'transactions_declined_doubt_only_captured',
        )
        await breaks(
          tx,
          { accountId: checking, captureKey: 'bad key!' },
          'transactions_capture_key_form',
        )
        // Never on a bank row: only what was entered by hand has one.
        await breaks(
          tx,
          { accountId: checking, manual: false, captureKey: 'shortcut-0009' },
          'transactions_capture_key_form',
        )
        await breaks(
          tx,
          {
            accountId: checking,
            captureSource: 'photo',
            captureKey: 'bad key!',
          },
          'transactions_capture_key_form',
        )
        await breaks(
          tx,
          {
            accountId: checking,
            captureSource: 'photo',
            capturedAmount: '1.00',
          },
          'transactions_captured_foreign_complete',
        )
        await breaks(
          tx,
          {
            accountId: checking,
            captureSource: 'photo',
            capturedAmount: '1.00',
            capturedCurrency: 'EUR',
          },
          'transactions_captured_foreign_form',
        )
        await breaks(
          tx,
          {
            accountId: checking,
            capturedAmount: '1.00',
            capturedCurrency: 'USD',
          },
          'transactions_captured_foreign_form',
        )
      })
    })

    it('refuses a second line with the same key', async () => {
      await withFixture(async ({ tx, checking }) => {
        const captureLine = {
          accountId: checking,
          captureSource: 'dictation' as const,
          captureKey: 'shortcut-0010',
        }
        await tx.insert(transactionsTable).values({
          bookingDate: '2026-10-01',
          amountCents: -100,
          rawLabel: 'Synthetic',
          kind: 'expense',
          manual: true,
          dedupeHash: `manual:${crypto.randomUUID()}`,
          ...captureLine,
        })
        await breaks(tx, captureLine, 'transactions_capture_key_unique')
      })
    })
  })
})
