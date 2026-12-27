import { asSpecOwner } from '#/database/testing/spec-owner'
import '#/load-env'
import { and, asc, eq, isNotNull } from 'drizzle-orm'
import { drizzle, PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { CategorizationRulesService } from '#/categories/categorization-rules.service'
import * as schema from '#/database/schema'
import {
  accountsTable,
  categoriesTable,
  categorizationRulesTable,
  contactsTable,
  receivablePaymentsTable,
  receivablesTable,
  recurringItemsTable,
  transactionsTable,
} from '#/database/schema'
import { ImportProfilesService } from '#/imports/profiles/import-profiles.service'
import { ImportsService } from '#/imports/imports.service'
import {
  type CicRow,
  cicCsv,
  withBalances,
} from '#/imports/testing/cic-csv-fixture'
import { bankRows } from '#/transactions/testing/bank-rows'
import { recurringShareHooks } from '#/owed'
import { RecurringService } from './recurring.service'
import { addMonths } from '#/common/calendar'

/**
 * Expected charges (#661) against the migrated test database: created on
 * their day, once; replaced by their bank row on import, at any price; asked
 * about when the statement has none. Every test runs in a transaction that
 * is rolled back. Synthetic data only.
 */

type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

const ROLLBACK = Symbol('rollback')
const LABEL = 'PRLV SEPA STREAMFAKE ABONNEMENT'
const SALARY = 'VIR SEPA SALAIRE SOCIETE FICTIVE'
const BAR = 'PAIEMENT CB 2012 VILLE-EXEMPLE BAR IMAGINAIRE CARTE 1234 ABCD'
/** The charge day of the subscription. */
const DAY = '2026-12-05'

interface Fixture {
  tx: Tx
  recurring: RecurringService
  imports: ImportsService
  accountId: string
  itemId: string
  category: string
  /** The expected charges of the account. */
  expected: () => Promise<(typeof transactionsTable.$inferSelect)[]>
  /** Previews `rows` of December; returns the pending import. */
  preview: (
    rows: Omit<CicRow, 'balanceCents'>[],
  ) => ReturnType<ImportsService['preview']>
}

describe.skipIf(!process.env.DATABASE_URL)(
  'Expected charges (database, #661)',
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

    async function withFixture(fn: (f: Fixture) => Promise<void>) {
      await db
        .transaction(async (tx) => {
          await asSpecOwner(tx)
          await tx.delete(categorizationRulesTable)
          await tx.delete(recurringItemsTable)
          const [account] = await tx
            .insert(accountsTable)
            .values({ name: 'Test checking', type: 'checking' })
            .returning()
          const [category] = await tx
            .insert(categoriesTable)
            .values({
              slug: 'expected_test_streaming',
              name: 'Streaming test',
              kind: 'expense',
            })
            .returning()
          // Five monthly charges up to November 5.
          await tx.insert(transactionsTable).values(
            await bankRows(
              tx,
              Array.from({ length: 5 }, (_, i) => ({
                accountId: account.id,
                bookingDate: addMonths('2026-11-05', i - 4),
                amountCents: -1_099,
                rawLabel: LABEL,
                kind: 'expense' as const,
                categoryId: category.id,
                dedupeHash: `expected-spec-${i}`,
              })),
            ),
          )
          const database = { db: tx } as never
          const recurring = new RecurringService(database, recurringShareHooks)
          await recurring.detect('2026-11-06')
          const [item] = await recurring.list('suggested', '2026-11-06')
          // Confirmed before its day: nothing to create yet.
          await recurring.confirm([item.id], '2026-11-06')
          const imports = new ImportsService(
            database,
            new CategorizationRulesService(database),
            new ImportProfilesService(database),
          )
          await fn({
            tx,
            recurring,
            imports,
            accountId: account.id,
            itemId: item.id,
            category: category.id,
            expected: () =>
              tx
                .select()
                .from(transactionsTable)
                .where(
                  and(
                    eq(transactionsTable.accountId, account.id),
                    isNotNull(transactionsTable.expectedRecurringItemId),
                  ),
                )
                .orderBy(asc(transactionsTable.bookingDate)),
            preview: (rows) =>
              imports.preview({
                accountId: account.id,
                fileName: 'export.csv',
                buffer: cicCsv(withBalances(10_000, rows)),
              }),
          })
          throw ROLLBACK
        })
        .catch((error: unknown) => {
          if (error !== ROLLBACK) throw error
        })
    }

    const december = (amountCents: number | null) =>
      [
        { date: '2026-12-01', amountCents: 200_000, label: SALARY },
        ...(amountCents === null
          ? []
          : [{ date: '2026-12-06', amountCents, label: LABEL }]),
        { date: '2026-12-20', amountCents: -2_000, label: BAR },
      ] satisfies Omit<CicRow, 'balanceCents'>[]

    it('creates exactly one charge on its day, never before', async () => {
      await withFixture(async ({ recurring, expected, itemId, category }) => {
        expect(await recurring.createExpectedCharges('2026-12-04')).toBe(0)
        expect(await recurring.createExpectedCharges(DAY)).toBe(1)
        // Run again, a detection run, the next day: still one.
        expect(await recurring.createExpectedCharges(DAY)).toBe(0)
        await recurring.detect('2026-12-06')
        expect(await recurring.createExpectedCharges('2026-12-06')).toBe(0)
        const rows = await expected()
        expect(rows).toHaveLength(1)
        expect(rows[0]).toMatchObject({
          bookingDate: DAY,
          expectedOn: DAY,
          expectedRecurringItemId: itemId,
          amountCents: -1_099,
          categoryId: category,
          kind: 'expense',
          manual: true,
        })
        // The charge is the occurrence: the series expects the next month.
        const [item] = await recurring.list('confirmed', '2026-12-06')
        expect(item.nextExpectedDate).toBe('2027-01-05')
        expect(item.active).toBe(true)
      })
    })

    /** A confirmed monthly salary of 2 000 € on the 1st, half shared. */
    async function sharedSalary({ tx, recurring, accountId }: Fixture) {
      const [salaries] = await tx
        .insert(categoriesTable)
        .values({
          slug: 'expected_test_salary',
          name: 'Salaire test',
          kind: 'income',
        })
        .returning()
      await tx.insert(transactionsTable).values(
        await bankRows(
          tx,
          Array.from({ length: 5 }, (_, i) => ({
            accountId,
            bookingDate: addMonths('2026-11-01', i - 4),
            amountCents: 200_000,
            rawLabel: SALARY,
            kind: 'income' as const,
            categoryId: salaries.id,
            dedupeHash: `expected-income-spec-${i}`,
          })),
        ),
      )
      await recurring.detect('2026-11-06')
      const salary = (await recurring.list('suggested', '2026-11-06')).find(
        (item) => item.direction === 'credit',
      )!
      await recurring.confirm([salary.id], '2026-11-06')
      // Renamed: its income is still its occurrence, and shared.
      await recurring.update(salary.id, { name: 'Paie' }, '2026-11-06')
      const [person] = await tx
        .insert(contactsTable)
        .values({ name: 'Contact fictif' })
        .returning()
      await tx
        .update(recurringItemsTable)
        .set({
          shareContactId: person.id,
          shareBps: 5_000,
          shareFrom: '2026-12-01',
        })
        .where(eq(recurringItemsTable.id, salary.id))
      return {
        salary,
        salaries,
        contact: person,
        incomes: () =>
          tx
            .select()
            .from(transactionsTable)
            .where(eq(transactionsTable.expectedRecurringItemId, salary.id)),
        shares: () =>
          tx
            .select()
            .from(receivablesTable)
            .where(eq(receivablesTable.contactId, person.id)),
      }
    }

    it('creates a confirmed monthly income on its day, shared at once, replaced at import at another amount (#967)', async () => {
      await withFixture(async (f) => {
        const { tx, recurring, imports, preview } = f
        const { salaries, incomes, shares } = await sharedSalary(f)
        expect(await recurring.createExpectedCharges('2026-11-30')).toBe(0)
        // December 1: the income only (the subscription comes on the 5th).
        expect(await recurring.createExpectedCharges('2026-12-01')).toBe(1)
        const [income] = await incomes()
        expect(income).toMatchObject({
          bookingDate: '2026-12-01',
          expectedOn: '2026-12-01',
          amountCents: 200_000,
          categoryId: salaries.id,
          kind: 'income',
          manual: true,
        })
        // Its share is made at once, by the nightly run itself.
        expect(await shares()).toMatchObject([
          {
            transactionId: income.id,
            direction: 'i_owe',
            amountCents: 100_000,
            origin: 'recurring',
          },
        ])

        // The statement brings 2 015,00 €: it replaces the expected one.
        const previewed = await preview([
          { date: '2026-12-02', amountCents: 201_500, label: SALARY },
          { date: '2026-12-20', amountCents: -2_000, label: BAR },
        ])
        expect(previewed.preview!.rows[0].manualMatch).toMatchObject({
          id: income.id,
          amountCents: 200_000,
          expected: { on: '2026-12-01' },
        })
        await imports.commit(previewed.id, {})
        await recurring.detect('2026-12-21')
        expect(await incomes()).toEqual([])
        const [bank] = await tx
          .select()
          .from(transactionsTable)
          .where(eq(transactionsTable.bookingDate, '2026-12-02'))
        expect(bank).toMatchObject({
          manual: false,
          amountCents: 201_500,
          categoryId: salaries.id,
        })
        // The share moved with it: one, never two.
        const moved = await shares()
        expect(moved).toHaveLength(1)
        expect(moved[0].transactionId).toBe(bank.id)
      })
    })

    it('keeps a missing expected income whose share was partly repaid, even when dropped (#967, #438)', async () => {
      await withFixture(async (f) => {
        const { tx, recurring, imports, preview } = f
        const { incomes, shares } = await sharedSalary(f)
        await recurring.createExpectedCharges('2026-12-01')
        const [income] = await incomes()
        const share = (await shares()).find(
          (r) => r.transactionId === income.id,
        )!
        // 30 € of her part settled « Réglé autrement ».
        await tx.insert(receivablePaymentsTable).values({
          receivableId: share.id,
          amountCents: 3_000,
          paidOn: '2026-12-02',
        })

        // The statement has no salary; the owner chose « Supprimer ».
        const previewed = await preview([
          { date: '2026-11-25', amountCents: -1_500, label: BAR },
          { date: '2026-12-20', amountCents: -2_000, label: BAR },
        ])
        expect(previewed.preview!.missingExpected.map((m) => m.id)).toContain(
          income.id,
        )
        await imports.commit(previewed.id, {
          expectedDecisions: [{ transactionId: income.id, action: 'delete' }],
        })
        const [kept] = await incomes()
        expect(kept).toMatchObject({ id: income.id, needsReview: true })
      })
    })

    it('never brings back a charge deleted by hand', async () => {
      await withFixture(async ({ tx, recurring, expected }) => {
        await recurring.createExpectedCharges(DAY)
        const [row] = await expected()
        await tx
          .delete(transactionsTable)
          .where(eq(transactionsTable.id, row.id))
        expect(await recurring.createExpectedCharges('2026-12-06')).toBe(0)
        expect(await expected()).toEqual([])
      })
    })

    it('creates nothing with the switch off or after the end date', async () => {
      await withFixture(async ({ recurring, expected, itemId }) => {
        await recurring.update(itemId, { createsExpected: false }, '2026-11-06')
        expect(await recurring.createExpectedCharges(DAY)).toBe(0)
        await recurring.update(
          itemId,
          { createsExpected: true, endedOn: DAY },
          '2026-11-06',
        )
        expect(await recurring.createExpectedCharges(DAY)).toBe(0)
        expect(await expected()).toEqual([])
        const [item] = await recurring.list('confirmed', '2026-11-06')
        expect(item.createsExpected).toBe(true)
      })
    })

    it('is replaced by its bank row, then put back by undoing the import', async () => {
      await withFixture(
        async ({ tx, recurring, imports, expected, preview, category }) => {
          await recurring.createExpectedCharges(DAY)
          const [charge] = await expected()
          await tx
            .update(transactionsTable)
            .set({ note: 'Famille' })
            .where(eq(transactionsTable.id, charge.id))
          const previewed = await preview(december(-1_099))
          const row = previewed.preview!.rows[1]
          expect(row.manualMatch).toMatchObject({
            id: charge.id,
            amountCents: -1_099,
            expected: { on: DAY },
          })
          expect(previewed.preview!.missingExpected).toEqual([])
          await imports.commit(previewed.id, {})
          expect(await expected()).toEqual([])
          const [bank] = await tx
            .select()
            .from(transactionsTable)
            .where(eq(transactionsTable.bookingDate, '2026-12-06'))
          expect(bank).toMatchObject({
            manual: false,
            categoryId: category,
            note: 'Famille',
            amountCents: -1_099,
          })

          await imports.remove(previewed.id)
          const [back] = await expected()
          expect(back).toMatchObject({
            bookingDate: DAY,
            expectedOn: DAY,
            amountCents: -1_099,
            note: 'Famille',
          })
        },
      )
    })

    it('is replaced by a row the bank words otherwise, which stays its charge (#1522)', async () => {
      await withFixture(
        async ({ tx, recurring, imports, expected, preview, itemId }) => {
          await recurring.createExpectedCharges(DAY)
          const [charge] = await expected()
          // A bank read puts the mandate reference after the creditor.
          const read =
            'PRLV SEPA STREAMFAKE 100000000000000000000000000001 ABONNEMENT (FACTURE: 1234567890)'
          const previewed = await preview([
            { date: '2026-12-06', amountCents: -1_349, label: read },
            { date: '2026-12-20', amountCents: -2_000, label: BAR },
          ])
          expect(previewed.preview!.rows[0].manualMatch).toMatchObject({
            id: charge.id,
            expected: { on: DAY },
          })
          expect(previewed.preview!.missingExpected).toEqual([])
          await imports.commit(previewed.id, {})
          expect(await expected()).toEqual([])
          const [bank] = await tx
            .select()
            .from(transactionsTable)
            .where(eq(transactionsTable.bookingDate, '2026-12-06'))
          expect(bank).toMatchObject({ manual: false, seriesItemId: itemId })

          // Its series counts it: next month expected, no second series.
          await recurring.detect('2026-12-21')
          const [item] = await recurring.list('confirmed', '2026-12-21')
          expect(item).toMatchObject({
            id: itemId,
            lastSeenDate: '2026-12-06',
            nextExpectedDate: '2027-01-05',
          })
          expect(await recurring.list('suggested', '2026-12-21')).toEqual([])

          await imports.remove(previewed.id)
          expect((await expected())[0]).toMatchObject({ expectedOn: DAY })
        },
      )
    })

    it('leaves a row of its very key out of the series by hand', async () => {
      await withFixture(async ({ tx, recurring, imports, preview }) => {
        await recurring.createExpectedCharges(DAY)
        const previewed = await preview(december(-1_099))
        await imports.commit(previewed.id, {})
        const [bank] = await tx
          .select()
          .from(transactionsTable)
          .where(eq(transactionsTable.bookingDate, '2026-12-06'))
        expect(bank.seriesItemId).toBeNull()
      })
    })

    it('matches a new price and shows both amounts', async () => {
      await withFixture(async ({ recurring, imports, expected, preview }) => {
        await recurring.createExpectedCharges(DAY)
        const [charge] = await expected()
        const previewed = await preview(december(-1_349))
        const row = previewed.preview!.rows[1]
        expect(row.amountCents).toBe(-1_349)
        expect(row.manualMatch).toMatchObject({
          id: charge.id,
          amountCents: -1_099,
        })
        await imports.commit(previewed.id, {})
        expect(await expected()).toEqual([])
        // Undoing puts the charge back at its own amount.
        await imports.remove(previewed.id)
        expect((await expected())[0].amountCents).toBe(-1_099)
      })
    })

    it('asks about a missing charge: kept and flagged by default', async () => {
      await withFixture(async ({ recurring, imports, expected, preview }) => {
        await recurring.createExpectedCharges(DAY)
        const [charge] = await expected()
        const previewed = await preview(december(null))
        expect(previewed.preview!.missingExpected.map((m) => m.id)).toEqual([
          charge.id,
        ])
        expect(previewed.preview!.unmatchedManual).toEqual([])
        await imports.commit(previewed.id, {})
        const [kept] = await expected()
        expect(kept.needsReview).toBe(true)
      })
    })

    it('« Résilier » ends the subscription on the day and removes the charge', async () => {
      await withFixture(
        async ({ tx, recurring, imports, expected, preview, itemId }) => {
          await recurring.createExpectedCharges(DAY)
          const [charge] = await expected()
          const previewed = await preview(december(null))
          // Nothing changes before the commit.
          const [before] = await tx
            .select()
            .from(recurringItemsTable)
            .where(eq(recurringItemsTable.id, itemId))
          expect(before.endedOn).toBeNull()
          await imports.commit(previewed.id, {
            expectedDecisions: [{ transactionId: charge.id, action: 'end' }],
          })
          expect(await expected()).toEqual([])
          const [after] = await tx
            .select()
            .from(recurringItemsTable)
            .where(eq(recurringItemsTable.id, itemId))
          expect(after.endedOn).toBe(DAY)
        },
      )
    })
  },
)
