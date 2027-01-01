import '#/load-env'
import { eq } from 'drizzle-orm'
import { drizzle, PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import * as schema from '#/database/schema'
import {
  contactsTable,
  receivablesTable,
  recurringItemsTable,
  transactionsTable,
} from '#/database/schema'
import {
  DAY,
  type Fixture,
  withSubscription,
} from './testing/subscription-fixture'

/**
 * A bank row imported before its expected charge exists, or beside another
 * as likely. Synthetic data only.
 */

/** A bank read puts the mandate reference after the creditor (#1522). */
const READ =
  'PRLV SEPA STREAMFAKE 100000000000000000000000000001 ABONNEMENT (FACTURE: 1234567890)'
const OTHER = 'PRLV SEPA BOUTIQUE INVENTEE'

describe.skipIf(!process.env.DATABASE_URL)('claimBankRows (database)', () => {
  let client: postgres.Sql
  let db: PostgresJsDatabase<typeof schema>

  beforeAll(() => {
    client = postgres(process.env.DATABASE_URL!, { max: 1 })
    db = drizzle(client, { schema })
  })
  afterAll(async () => {
    await client.end()
  })

  const rowsOf = (...rows: [date: string, label: string, cents?: number][]) =>
    rows.map(([date, label, amountCents = -1_099]) => ({
      date,
      label,
      amountCents,
    }))

  /** Imports `rows`, then runs what follows an import, as of `today`. */
  async function importOn(
    f: Fixture,
    today: string,
    rows: ReturnType<typeof rowsOf>,
  ) {
    const previewed = await f.preview(rows)
    await f.imports.commit(previewed.id, {})
    await f.recurring.detect(today)
    return previewed
  }
  const bankOn = async (f: Fixture, day: string) =>
    (
      await f.tx
        .select()
        .from(transactionsTable)
        .where(eq(transactionsTable.bookingDate, day))
    ).filter((row) => !row.manual)

  it.each([
    ['the day before', '2026-12-04', '2026-12-04'],
    ['the day after', '2026-12-06', '2026-12-07'],
  ])(
    'a bank row booked %s and imported first is the charge, worded otherwise or not',
    async (_, day, today) => {
      await withSubscription(db, async (f) => {
        const [person] = await f.tx
          .insert(contactsTable)
          .values({ name: 'Contact fictif' })
          .returning()
        await f.tx
          .update(recurringItemsTable)
          .set({
            shareContactId: person.id,
            shareAmountCents: 300,
            shareFrom: '2026-12-01',
          })
          .where(eq(recurringItemsTable.id, f.itemId))
        await importOn(f, today, rowsOf([day, READ]))
        await f.recurring.createExpectedCharges(DAY)
        expect(await f.expected()).toEqual([])
        const [bank] = await bankOn(f, day)
        expect(bank).toMatchObject({
          seriesItemId: f.itemId,
          categoryId: f.category,
          amountCents: -1_099,
        })
        // Its share is on the bank row, once.
        expect(await f.tx.select().from(receivablesTable)).toMatchObject([
          { transactionId: bank.id, amountCents: 300 },
        ])
        // Followed next month.
        const [item] = await f.recurring.list('confirmed', '2026-12-08')
        expect(item.nextExpectedDate?.slice(0, 7)).toBe('2027-01')
        expect(await f.recurring.createExpectedCharges('2027-01-06')).toBe(1)
      })
    },
  )

  it('two rows as likely, or an unrelated name: the charge is created, the owner decides', async () => {
    for (const rows of [
      rowsOf(['2026-12-03', READ], ['2026-12-04', READ]),
      rowsOf(['2026-12-04', OTHER]),
      rowsOf(['2026-12-04', READ, -1_349]),
    ]) {
      await withSubscription(db, async (f) => {
        await importOn(f, '2026-12-04', rows)
        await f.recurring.createExpectedCharges(DAY)
        expect(await f.expected()).toHaveLength(1)
        const [bank] = await bankOn(f, '2026-12-04')
        expect(bank.seriesItemId).toBeNull()
      })
    }
  })

  it('at import, two rows as likely replace nothing and the charge is not missing', async () => {
    await withSubscription(db, async (f) => {
      await f.recurring.createExpectedCharges(DAY)
      const [charge] = await f.expected()
      const rows = rowsOf(
        ['2026-12-04', READ],
        ['2026-12-07', READ],
        ['2026-12-20', OTHER, -2_000],
      )
      const previewed = await importOn(f, '2026-12-21', rows)
      expect(previewed.preview!.rows.map((row) => row.manualMatch)).toEqual([
        null,
        null,
        null,
      ])
      expect(previewed.preview!.missingExpected).toEqual([])
      const [kept] = await f.expected()
      expect(kept).toMatchObject({ id: charge.id, needsReview: true })
      // The same statement again: nothing new, nothing replaced.
      const again = await f.preview(rows)
      expect(again.preview!.rows.map((row) => row.status)).toEqual([
        'duplicate',
        'duplicate',
        'duplicate',
      ])
      expect(again.preview!.missingExpected).toEqual([])
      await f.imports.commit(again.id, {})
      expect(await f.expected()).toEqual([kept])
    })
  })
})
