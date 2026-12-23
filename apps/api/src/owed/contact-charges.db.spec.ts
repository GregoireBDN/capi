import { asSpecOwner } from '#/database/testing/spec-owner'
import '#/load-env'
import { BadRequestException } from '@nestjs/common'
import { and, eq, isNotNull } from 'drizzle-orm'
import { drizzle, PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { TextLockedError, withTextKeys } from '#/common/encryption/user-text'
import * as schema from '#/database/schema'
import {
  categoriesTable,
  contactChargesTable,
  contactsTable,
  receivablesTable,
  transactionsTable,
} from '#/database/schema'
import { RecurringService } from '#/recurring/recurring.service'
import { TransactionsService } from '#/transactions/transactions.service'
import { ContactChargesJob } from './contact-charges.job'
import { ContactChargesService } from './contact-charges.service'
import { LinkedService } from './linked/linked.service'
import { OwedService } from './owed.service'

/**
 * A charge a contact pays every month (#1027): she pays a gym 30 € from
 * her own account, half of it is the owner's. Noted once with « Chaque
 * mois », Capi writes his 15 € debt on that day every month. Against the
 * migrated test database, each test rolled back. Synthetic names and
 * amounts only.
 */

type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

const ROLLBACK = Symbol('rollback')
const NOW = new Date('2026-10-05T10:00:00Z')

interface Fixture {
  tx: Tx
  charges: ContactChargesService
  job: ContactChargesJob
  owed: OwedService
  transactions: TransactionsService
  sport: string
  salary: string
  contactId: string
  /** The debts written for a charge, oldest first. */
  debts: (chargeId: string) => Promise<{ id: string; on: string | null }[]>
  /** Fails with the database's refusal of `statement`, in a savepoint. */
  refused: (statement: () => Promise<unknown>) => Promise<string>
}

describe.skipIf(!process.env.DATABASE_URL)(
  'Monthly charges paid by a contact (#1027)',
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
          const [sport, salary] = await tx
            .insert(categoriesTable)
            .values([
              { slug: 'cc_sport', name: 'Sport', kind: 'expense' },
              { slug: 'cc_salary', name: 'Salaire', kind: 'income' },
            ])
            .returning()
          const [contact] = await tx
            .insert(contactsTable)
            .values({ name: 'Camille Fictive' })
            .returning()
          const database = { db: tx } as never
          const linked = new LinkedService(database)
          const transactions = new TransactionsService(database)
          const owed = new OwedService(
            database,
            new RecurringService(database),
            linked,
          )
          await fn({
            tx,
            charges: new ContactChargesService(database, linked),
            job: new ContactChargesJob(database, linked),
            owed,
            transactions,
            sport: sport.id,
            salary: salary.id,
            contactId: contact.id,
            debts: (chargeId) =>
              tx
                .select({
                  id: transactionsTable.id,
                  on: transactionsTable.contactChargeOn,
                })
                .from(transactionsTable)
                .where(eq(transactionsTable.contactChargeId, chargeId))
                .orderBy(transactionsTable.bookingDate),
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

    const gym = (f: Fixture, bookingDate = '2026-10-05') =>
      f.charges.create(
        {
          contactId: f.contactId,
          billCents: 3000,
          partCents: 1500,
          categoryId: f.sport,
          bookingDate,
          label: 'Salle de sport',
        },
        NOW,
      )

    it('notes the first debt at once, as « Quelqu’un a payé pour moi »', () =>
      withFixture(async (f) => {
        const charge = await gym(f)
        expect(charge.dayOfMonth).toBe(5)
        const debts = await f.debts(charge.id)
        expect(debts).toEqual([{ id: debts[0].id, on: '2026-10-05' }])
        const [row] = await f.tx
          .select()
          .from(transactionsTable)
          .where(eq(transactionsTable.id, debts[0].id))
        expect(row).toMatchObject({
          accountId: null,
          paidByContactId: f.contactId,
          amountCents: -1500,
          kind: 'expense',
          categoryId: f.sport,
          manual: true,
          rawLabel: 'Salle de sport',
        })
        const [debt] = await f.tx
          .select()
          .from(receivablesTable)
          .where(eq(receivablesTable.transactionId, debts[0].id))
        expect(debt).toMatchObject({
          direction: 'i_owe',
          contactId: f.contactId,
          amountCents: 1500,
          billCents: 3000,
        })
        // His spending counts his part only, once.
        const stats = await f.transactions.summary({ month: '2026-10' })
        expect(Math.abs(stats.expenseCents)).toBe(1500)
      }))

    it('shows on her page, on the side the owner owes', () =>
      withFixture(async (f) => {
        const charge = await gym(f)
        const page = await f.owed.contactOwed(f.contactId, NOW)
        expect(page.iOwe.totals.openCents).toBe(1500)
        expect(page.sharedItems).toEqual([
          expect.objectContaining({
            contactChargeId: charge.id,
            recurringItemId: null,
            direction: 'credit',
            monthlyCents: 1500,
            dayOfMonth: 5,
            name: 'Salle de sport',
            share: null,
          }),
        ])
      }))

    it('a job keeps its debts when it cannot read a linked claim (#1368)', () =>
      withFixture(async (f) => {
        const charge = await gym(f)
        const linked = {
          sync: () => Promise.reject(new TextLockedError()),
        } as unknown as LinkedService
        const job = new ContactChargesJob({ db: f.tx } as never, linked)
        const run = (asJob: boolean) =>
          withTextKeys(
            { userId: 'spec', textKey: null, encrypted: false, job: asJob },
            () => job.runForOwner('2026-11-05'),
          )
        await expect(run(false)).rejects.toThrow(TextLockedError)
        expect(await run(true)).toBe(1)
        expect(await f.debts(charge.id)).toHaveLength(2)
      }))

    it('writes each month on its day, once, whatever the runs', () =>
      withFixture(async (f) => {
        const charge = await gym(f)
        expect(await f.job.runForOwner('2026-11-04')).toBe(0)
        expect(await f.job.runForOwner('2026-12-10')).toBe(2)
        expect(await f.job.runForOwner('2026-12-10')).toBe(0)
        expect((await f.debts(charge.id)).map((d) => d.on)).toEqual([
          '2026-10-05',
          '2026-11-05',
          '2026-12-05',
        ])
        const page = await f.owed.contactOwed(f.contactId, NOW)
        expect(page.iOwe.totals.openCents).toBe(4500)
      }))

    it('never writes again a debt deleted by hand', () =>
      withFixture(async (f) => {
        const charge = await gym(f)
        await f.job.runForOwner('2026-11-05')
        const [, november] = await f.debts(charge.id)
        await f.tx
          .delete(receivablesTable)
          .where(eq(receivablesTable.transactionId, november.id))
        await f.tx
          .delete(transactionsTable)
          .where(eq(transactionsTable.id, november.id))
        expect(await f.job.runForOwner('2026-11-20')).toBe(0)
        expect((await f.debts(charge.id)).map((d) => d.on)).toEqual([
          '2026-10-05',
        ])
      }))

    it('stops after today, the debts written stay', () =>
      withFixture(async (f) => {
        const charge = await gym(f)
        const stopped = await f.charges.stop(
          charge.id,
          new Date('2026-11-10T10:00:00Z'),
        )
        expect(stopped.endedOn).toBe('2026-11-11')
        expect(await f.job.runForOwner('2027-02-01')).toBe(1)
        expect((await f.debts(charge.id)).map((d) => d.on)).toEqual([
          '2026-10-05',
          '2026-11-05',
        ])
        const page = await f.owed.contactOwed(
          f.contactId,
          new Date('2026-11-12T10:00:00Z'),
        )
        expect(page.sharedItems).toEqual([])
      }))

    it('refuses a part above the bill, an income category, a day over a year ahead', () =>
      withFixture(async (f) => {
        const base = {
          contactId: f.contactId,
          billCents: 3000,
          partCents: 1500,
          categoryId: f.sport,
        }
        await expect(
          f.charges.create({ ...base, partCents: 3100 }, NOW),
        ).rejects.toThrow(BadRequestException)
        await expect(
          f.charges.create({ ...base, categoryId: f.salary }, NOW),
        ).rejects.toThrow(BadRequestException)
        await expect(
          f.charges.create({ ...base, bookingDate: '2027-10-06' }, NOW),
        ).rejects.toThrow(BadRequestException)
        // One-off « payé pour moi » stays today or earlier.
        await expect(
          f.owed.createDebt({ ...base, bookingDate: '2026-10-06' }, NOW),
        ).rejects.toThrow(BadRequestException)
      }))

    it('starts next month: nothing now, the first debt on its day (#1036)', () =>
      withFixture(async (f) => {
        const charge = await gym(f, '2026-11-01')
        expect(charge.startsOn).toBe('2026-11-01')
        expect(charge.dayOfMonth).toBe(1)
        expect(await f.debts(charge.id)).toEqual([])
        const before = await f.owed.contactOwed(f.contactId, NOW)
        expect(before.iOwe.totals.openCents).toBe(0)
        expect(before.sharedItems).toEqual([
          expect.objectContaining({
            contactChargeId: charge.id,
            startsOn: '2026-11-01',
            dayOfMonth: 1,
          }),
        ])
        expect(await f.job.runForOwner('2026-10-31')).toBe(0)
        expect(await f.job.runForOwner('2026-11-01')).toBe(1)
        expect((await f.debts(charge.id)).map((d) => d.on)).toEqual([
          '2026-11-01',
        ])
        const after = await f.owed.contactOwed(
          f.contactId,
          new Date('2026-11-01T10:00:00Z'),
        )
        expect(after.sharedItems).toEqual([
          expect.objectContaining({
            contactChargeId: charge.id,
            startsOn: null,
          }),
        ])
      }))

    it('stopped before it starts, it goes away without a debt (#1036)', () =>
      withFixture(async (f) => {
        const charge = await gym(f, '2026-11-01')
        const stopped = await f.charges.stop(charge.id, NOW)
        expect(stopped.endedOn).toBe('2026-11-01')
        expect(await f.job.runForOwner('2027-02-01')).toBe(0)
        expect(await f.debts(charge.id)).toEqual([])
        const page = await f.owed.contactOwed(f.contactId, NOW)
        expect(page.sharedItems).toEqual([])
      }))

    it('keeps the charge deleted as plain « payé pour moi »', () =>
      withFixture(async (f) => {
        const charge = await gym(f)
        await f.tx
          .delete(contactChargesTable)
          .where(eq(contactChargesTable.id, charge.id))
        const rows = await f.tx
          .select({ on: transactionsTable.contactChargeOn })
          .from(transactionsTable)
          .where(eq(transactionsTable.paidByContactId, f.contactId))
        expect(rows).toEqual([{ on: null }])
      }))

    describe('database rules', () => {
      const insertCharge = (
        f: Fixture,
        values: Partial<typeof contactChargesTable.$inferInsert> = {},
      ) =>
        f.tx.insert(contactChargesTable).values({
          contactId: f.contactId,
          name: 'Salle de sport',
          categoryId: f.sport,
          billCents: 3000,
          partCents: 1500,
          dayOfMonth: 5,
          startsOn: '2026-10-05',
          ...values,
        })

      it('refuses a bill of nothing or a part above it', () =>
        withFixture(async (f) => {
          expect(
            await f.refused(() => insertCharge(f, { billCents: 0 })),
          ).toMatch(/contact_charges_bill_positive/)
          expect(
            await f.refused(() => insertCharge(f, { partCents: 3001 })),
          ).toMatch(/contact_charges_part_within_bill/)
          expect(
            await f.refused(() => insertCharge(f, { partCents: 0 })),
          ).toMatch(/contact_charges_part_within_bill/)
        }))

      it('refuses a day outside the month', () =>
        withFixture(async (f) => {
          expect(
            await f.refused(() => insertCharge(f, { dayOfMonth: 32 })),
          ).toMatch(/contact_charges_day_range/)
          expect(
            await f.refused(() => insertCharge(f, { dayOfMonth: 0 })),
          ).toMatch(/contact_charges_day_range/)
        }))

      it('refuses an end on or before the start', () =>
        withFixture(async (f) => {
          expect(
            await f.refused(() => insertCharge(f, { endedOn: '2026-10-05' })),
          ).toMatch(/contact_charges_ends_after_start/)
        }))

      it('refuses a category that is not an expense', () =>
        withFixture(async (f) => {
          expect(
            await f.refused(() => insertCharge(f, { categoryId: f.salary })),
          ).toMatch(/expense category/)
        }))

      it('drops the category that stops being an expense', () =>
        withFixture(async (f) => {
          const [charge] = await insertCharge(f).returning()
          await f.tx
            .update(categoriesTable)
            .set({ kind: 'income' })
            .where(eq(categoriesTable.id, f.sport))
          const [row] = await f.tx
            .select({ categoryId: contactChargesTable.categoryId })
            .from(contactChargesTable)
            .where(eq(contactChargesTable.id, charge.id))
          expect(row.categoryId).toBeNull()
        }))

      it('refuses a debt of a charge without its day, or paid by another', () =>
        withFixture(async (f) => {
          const [charge] = await insertCharge(f).returning()
          const [other] = await f.tx
            .insert(contactsTable)
            .values({ name: 'Dominique Fictif' })
            .returning()
          const debt = (
            values: Partial<typeof transactionsTable.$inferInsert>,
          ) =>
            f.tx.insert(transactionsTable).values({
              accountId: null,
              paidByContactId: f.contactId,
              bookingDate: '2026-10-05',
              amountCents: -1500,
              rawLabel: 'Salle de sport',
              kind: 'expense',
              categoryId: f.sport,
              manual: true,
              dedupeHash: `manual:${crypto.randomUUID()}`,
              contactChargeId: charge.id,
              contactChargeOn: '2026-10-05',
              ...values,
            })
          expect(
            await f.refused(() => debt({ contactChargeOn: null })),
          ).toMatch(/transactions_contact_charge_complete/)
          expect(
            await f.refused(() => debt({ paidByContactId: other.id })),
          ).toMatch(/paid by its contact/)
          await debt({})
          expect(await f.refused(() => debt({}))).toMatch(
            /transactions_contact_charge_occurrence_unique/,
          )
          const linked = await f.tx
            .select({ id: transactionsTable.id })
            .from(transactionsTable)
            .where(
              and(
                eq(transactionsTable.contactChargeId, charge.id),
                isNotNull(transactionsTable.contactChargeOn),
              ),
            )
          expect(linked).toHaveLength(1)
        }))
    })
  },
)
