import { asSpecOwner } from '#/database/testing/spec-owner'
import '#/load-env'
import { ForbiddenException } from '@nestjs/common'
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
import { randomBytes } from 'node:crypto'
import { withTextKeys } from '#/common/encryption/user-text'

/**
 * A subscription added by hand before its first charge, its credit left and
 * a plan change (#914), against the migrated test database. Every test runs
 * in a transaction that is rolled back. Synthetic data only.
 */

type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

const ROLLBACK = Symbol('rollback')
const TODAY = '2026-12-09'
const DAY = '2026-12-14'
const BANK_LABEL = 'PAIEMENT CB 1312 FAKEAI SAN FRANCISCO CARTE 1234 ABCD'
const SALARY = 'VIR SEPA SALAIRE SOCIETE FICTIVE'
const STREAM = 'PRLV SEPA STREAMFAKE ABONNEMENT'

interface Fixture {
  tx: Tx
  userId: string
  recurring: RecurringService
  imports: ImportsService
  accountId: string
  category: string
  expected: () => Promise<(typeof transactionsTable.$inferSelect)[]>
  item: (id: string) => Promise<typeof recurringItemsTable.$inferSelect>
  preview: (
    rows: Omit<CicRow, 'balanceCents'>[],
  ) => ReturnType<ImportsService['preview']>
}

describe.skipIf(!process.env.DATABASE_URL)(
  'Subscriptions added by hand (database, #914)',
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
          const userId = await asSpecOwner(tx)
          await tx.delete(categorizationRulesTable)
          await tx.delete(recurringItemsTable)
          const [account] = await tx
            .insert(accountsTable)
            .values({ name: 'Test checking', type: 'checking' })
            .returning()
          const [category] = await tx
            .insert(categoriesTable)
            .values({
              slug: 'by_hand_test_software',
              name: 'Logiciels test',
              kind: 'expense',
            })
            .returning()
          const database = { db: tx } as never
          const recurring = new RecurringService(database, recurringShareHooks)
          const imports = new ImportsService(
            database,
            new CategorizationRulesService(database),
            new ImportProfilesService(database),
          )
          await fn({
            tx,
            userId,
            recurring,
            imports,
            accountId: account.id,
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
            item: async (id) =>
              (
                await tx
                  .select()
                  .from(recurringItemsTable)
                  .where(eq(recurringItemsTable.id, id))
              )[0],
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

    /** Adds one by hand, then reads it as the API answers (#976). */
    const add = async (
      f: Fixture,
      over: Partial<Parameters<RecurringService['create']>[0]> = {},
    ) => {
      const id = await f.recurring.create(
        {
          name: 'FakeAI Max',
          accountId: f.accountId,
          categoryId: f.category,
          amountCents: 10_800,
          cadence: 'monthly',
          startsOn: DAY,
          creditCents: 4_642,
          ...over,
        },
        TODAY,
      )
      return f.recurring.findOne(id, TODAY)
    }

    it('expects its first charge, lowered by the credit, then the full price', async () => {
      await withFixture(async (f) => {
        const created = await add(f)
        expect(created).toMatchObject({
          status: 'confirmed',
          cadence: 'monthly',
          typicalAmountCents: 10_800,
          nextExpectedDate: DAY,
          active: true,
          startsOn: DAY,
          creditCents: 4_642,
          awaitingBankRow: true,
          isSubscription: true,
          isFixedCost: true,
          occurrenceCount: 0,
        })
        expect(await f.recurring.createExpectedCharges('2026-12-13')).toBe(0)
        expect(await f.recurring.createExpectedCharges(DAY)).toBe(1)
        const [first] = await f.expected()
        expect(first).toMatchObject({
          bookingDate: DAY,
          amountCents: -6_158,
          categoryId: f.category,
        })
        // The credit is used up; the next charge is the full price.
        const [item] = await f.recurring.list('confirmed', DAY)
        expect(item.creditCents).toBeNull()
        expect(item.nextExpectedDate).toBe('2027-01-14')
        expect(await f.recurring.createExpectedCharges('2027-01-14')).toBe(1)
        expect((await f.expected()).map((r) => r.amountCents)).toEqual([
          -6_158, -10_800,
        ])
      })
    })

    it('counts its expected charge as an occurrence for a user whose text is under their key (#839)', async () => {
      await withFixture(async (f) => {
        const keys = {
          userId: f.userId,
          textKey: randomBytes(32),
          encrypted: true,
        }
        await withTextKeys(keys, async () => {
          await add(f)
          expect(await f.recurring.createExpectedCharges(DAY)).toBe(1)
          const [item] = await f.recurring.list('confirmed', DAY)
          expect(item.occurrenceCount).toBe(1)
          expect(item.nextExpectedDate).toBe('2027-01-14')
        })
      })
    })

    it('dates a plan change back: the past month paid by the credit, the rest left', async () => {
      await withFixture(async (f) => {
        const created = await add(f, {
          startsOn: '2026-11-14',
          creditCents: 15_442,
        })
        // 154,42 € paid the 14/11 charge (108 €): 46,42 € left for 14/12.
        expect(created).toMatchObject({
          startsOn: DAY,
          nextExpectedDate: DAY,
          creditCents: 4_642,
        })
        expect(await f.recurring.createExpectedCharges(DAY)).toBe(1)
        expect((await f.expected())[0].amountCents).toBe(-6_158)
      })
    })

    it('skips a charge the credit covers whole and expects the next one', async () => {
      await withFixture(async (f) => {
        const created = await add(f, { amountCents: 1_000, creditCents: 1_500 })
        expect(await f.recurring.createExpectedCharges(DAY)).toBe(0)
        const stored = await f.item(created.id)
        expect(stored.creditCents).toBe(500)
        expect(stored.startsOn).toBe('2027-01-14')
        const [item] = await f.recurring.list('confirmed', DAY)
        expect(item.nextExpectedDate).toBe('2027-01-14')
        expect(await f.recurring.createExpectedCharges('2027-01-14')).toBe(1)
        expect((await f.expected())[0].amountCents).toBe(-500)
      })
    })

    it('shares its charges from the first expected one', async () => {
      await withFixture(async (f) => {
        const created = await add(f)
        const [contact] = await f.tx
          .insert(contactsTable)
          .values({ name: 'Contact fictif' })
          .returning()
        await f.tx
          .update(recurringItemsTable)
          .set({
            shareContactId: contact.id,
            shareAmountCents: 1_000,
            shareFrom: DAY,
          })
          .where(eq(recurringItemsTable.id, created.id))
        await f.recurring.createExpectedCharges(DAY)
        await f.recurring.detect(DAY)
        const [charge] = await f.expected()
        const shares = await f.tx
          .select()
          .from(receivablesTable)
          .where(eq(receivablesTable.transactionId, charge.id))
        expect(shares).toHaveLength(1)
        expect(shares[0]).toMatchObject({
          contactId: contact.id,
          amountCents: 1_000,
        })
      })
    })

    it('refuses a start too far back or ahead, a second item of the name, an account not imported', async () => {
      await withFixture(async (f) => {
        await expect(add(f, { startsOn: '2025-12-01' })).rejects.toMatchObject({
          status: 400,
        })
        await expect(add(f, { startsOn: '2028-01-01' })).rejects.toMatchObject({
          status: 400,
        })
        await add(f)
        await expect(add(f)).rejects.toMatchObject({ status: 409 })
        const [pea] = await f.tx
          .insert(accountsTable)
          .values({ name: 'PEA test', type: 'brokerage' })
          .returning()
        await expect(
          add(f, { accountId: pea.id, name: 'Autre' }),
        ).rejects.toMatchObject({ status: 400 })
      })
    })

    it('is replaced by its first bank row found by amount, and takes its merchant', async () => {
      await withFixture(async (f) => {
        const created = await add(f)
        await f.recurring.createExpectedCharges(DAY)
        const [charge] = await f.expected()
        const previewed = await f.preview([
          { date: '2026-12-01', amountCents: 200_000, label: SALARY },
          { date: '2026-12-15', amountCents: -6_158, label: BANK_LABEL },
        ])
        expect(previewed.preview!.rows[1].manualMatch).toMatchObject({
          id: charge.id,
          expected: { on: DAY },
        })
        await f.imports.commit(previewed.id, {})
        expect(await f.expected()).toEqual([])
        const stored = await f.item(created.id)
        expect(stored.awaitingBankRow).toBe(false)
        expect(stored.merchantKey).not.toBe(created.merchantKey)
        // Its bank row is now its charge: one item, the next month expected.
        await f.recurring.detect('2026-12-16')
        const items = await f.recurring.list(undefined, '2026-12-16')
        expect(items).toHaveLength(1)
        expect(items[0]).toMatchObject({
          id: created.id,
          occurrenceCount: 1,
          // From the bank row's day, like any followed series.
          nextExpectedDate: '2027-01-15',
        })
      })
    })

    it('« Changer d’offre » prices the same series anew from a day, with a credit', async () => {
      await withFixture(async (f) => {
        // Five monthly charges at 10,99 € up to November 5.
        await f.tx.insert(transactionsTable).values(
          await bankRows(
            f.tx,
            Array.from({ length: 5 }, (_, i) => ({
              accountId: f.accountId,
              bookingDate: addMonths('2026-11-05', i - 4),
              amountCents: -1_099,
              rawLabel: STREAM,
              kind: 'expense' as const,
              categoryId: f.category,
              dedupeHash: `by-hand-spec-${i}`,
            })),
          ),
        )
        await f.recurring.detect('2026-11-06')
        const [suggested] = await f.recurring.list('suggested', '2026-11-06')
        await f.recurring.update(
          suggested.id,
          { endedOn: '2026-12-01', status: 'confirmed' },
          '2026-11-06',
        )
        // An access token does not reactivate (#930): the app does.
        await expect(
          f.recurring.changePlan(
            suggested.id,
            { amountCents: 1_349, cadence: 'monthly', startsOn: DAY },
            TODAY,
            true,
          ),
        ).rejects.toBeInstanceOf(ForbiddenException)
        await f.recurring.changePlan(
          suggested.id,
          {
            amountCents: 1_349,
            cadence: 'monthly',
            startsOn: DAY,
            creditCents: 500,
            name: 'Streamfake Plus',
          },
          TODAY,
        )
        const changed = await f.recurring.findOne(suggested.id, TODAY)
        expect(changed).toMatchObject({
          name: 'Streamfake Plus',
          endedOn: null,
          typicalAmountCents: 1_349,
          nextExpectedDate: DAY,
          creditCents: 500,
          awaitingBankRow: false,
          occurrenceCount: 5,
        })
        expect(await f.recurring.createExpectedCharges(DAY)).toBe(1)
        expect((await f.expected())[0].amountCents).toBe(-849)
      })
    })

    it('« Changer d’offre » on a prepaid plan makes it monthly and unlinks its payment', async () => {
      await withFixture(async (f) => {
        const [payment] = await f.tx
          .insert(transactionsTable)
          .values(
            await bankRows(f.tx, [
              {
                accountId: f.accountId,
                bookingDate: '2026-01-14',
                amountCents: -21_600,
                rawLabel: BANK_LABEL,
                kind: 'expense' as const,
                categoryId: f.category,
                dedupeHash: 'by-hand-spec-yearly',
              },
            ]),
          )
          .returning()
        const { itemId } = await f.recurring.declarePrepaid({
          transactionId: payment.id,
          termMonths: 12,
        })
        const item = await f.recurring.findOne(itemId, TODAY)
        // Nor ends a prepaid term (#930).
        await expect(
          f.recurring.changePlan(
            item.id,
            { amountCents: 10_800, cadence: 'monthly', startsOn: DAY },
            TODAY,
            true,
          ),
        ).rejects.toBeInstanceOf(ForbiddenException)
        await f.recurring.changePlan(
          item.id,
          {
            amountCents: 10_800,
            cadence: 'monthly',
            startsOn: DAY,
            creditCents: 4_642,
          },
          TODAY,
        )
        const changed = await f.recurring.findOne(item.id, TODAY)
        expect(changed).toMatchObject({
          termMonths: null,
          cadence: 'monthly',
          nextExpectedDate: DAY,
          typicalAmountCents: 10_800,
          creditCents: 4_642,
        })
        const [unlinked] = await f.tx
          .select()
          .from(transactionsTable)
          .where(eq(transactionsTable.id, payment.id))
        expect(unlinked.prepaidItemId).toBeNull()
      })
    })

    it('refuses a credit on a prepaid item (database rule)', async () => {
      await withFixture(async (f) => {
        const created = await add(f)
        await expect(
          f.tx.transaction((inner) =>
            inner
              .update(recurringItemsTable)
              .set({ termMonths: 12, amountCents: null, startsOn: null })
              .where(eq(recurringItemsTable.id, created.id)),
          ),
        ).rejects.toThrow()
        await expect(
          f.tx.transaction((inner) =>
            inner
              .update(recurringItemsTable)
              .set({ creditCents: 0 })
              .where(eq(recurringItemsTable.id, created.id)),
          ),
        ).rejects.toThrow()
        await expect(
          f.tx.transaction((inner) =>
            inner
              .update(recurringItemsTable)
              .set({ creditCents: null, termMonths: 12, amountCents: null })
              .where(eq(recurringItemsTable.id, created.id)),
          ),
        ).rejects.toThrow()
      })
    })
  },
)
