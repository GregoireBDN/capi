import { asSpecOwner } from '#/database/testing/spec-owner'
import '#/load-env'
import { and, eq, sql } from 'drizzle-orm'
import { drizzle, PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import { randomUUID } from 'node:crypto'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import * as schema from '#/database/schema'
import {
  accountsTable,
  carsTable,
  categoriesTable,
  contactsTable,
  fuelMonthsTable,
  fuelShareCategoriesTable,
  fuelSharesTable,
  fuelTripsTable,
  importsTable,
  receivablesTable,
  transactionsTable,
} from '#/database/schema'
import { LinkedService } from '#/owed'
import { FuelService } from './fuel.service'

/**
 * Fuel shared with a contact (#963): the pot of a month is the owner's
 * fuel expenses, split at the month end into « Dépenses partagées ».
 * Against the migrated test database, each test rolled back. Synthetic
 * names and amounts only.
 */

type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

const ROLLBACK = Symbol('rollback')
/** 12 December 2026, Europe/Paris: November is over. */
const NOW = new Date('2026-12-12T10:00:00Z')

interface Fixture {
  tx: Tx
  fuel: FuelService
  /** The month ends due now, written; how many. */
  monthEnds: () => Promise<number>
  fuelCategory: string
  food: string
  salary: string
  contactId: string
  /** A bank row on the account, its id. */
  row: (
    date: string,
    amountCents: number,
    categoryId: string,
  ) => Promise<string>
  /** The fuel receivables of the contact, oldest first. */
  fuelReceivables: () => Promise<
    { direction: string; amountCents: number; transactionId: string }[]
  >
  refused: (statement: () => Promise<unknown>) => Promise<string>
}

describe.skipIf(!process.env.DATABASE_URL)('Fuel shared (#963)', () => {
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
        const [account] = await tx
          .insert(accountsTable)
          .values({ name: 'Compte fictif', type: 'checking' })
          .returning()
        const [bankImport] = await tx
          .insert(importsTable)
          .values({
            accountId: account.id,
            source: 'cic_csv',
            fileName: 'releve-fictif.csv',
            fileHash: 'fixture',
            committedAt: new Date('2026-12-01T09:00:00Z'),
          })
          .returning()
        const [fuelCategory, food, salary] = await tx
          .insert(categoriesTable)
          .values([
            { slug: 'fuel_spec_fuel', name: 'Carburant', kind: 'expense' },
            { slug: 'fuel_spec_food', name: 'Courses', kind: 'expense' },
            { slug: 'fuel_spec_salary', name: 'Salaire', kind: 'income' },
          ])
          .returning()
        const [contact] = await tx
          .insert(contactsTable)
          .values({ name: 'Camille Fictive' })
          .returning()
        const database = { db: tx } as never
        const linked = new LinkedService(database)
        const fuel = new FuelService(database, linked)
        const row = async (
          date: string,
          amountCents: number,
          categoryId: string,
        ) => {
          const [kind] = await tx
            .select({ kind: categoriesTable.kind })
            .from(categoriesTable)
            .where(eq(categoriesTable.id, categoryId))
          const [inserted] = await tx
            .insert(transactionsTable)
            .values({
              accountId: account.id,
              importId: bankImport.id,
              bookingDate: date,
              amountCents,
              rawLabel: 'STATION FICTIVE',
              kind: kind.kind,
              categoryId,
              dedupeHash: randomUUID().replace(/-/g, ''),
            })
            .returning({ id: transactionsTable.id })
          return inserted.id
        }
        await fn({
          tx,
          fuel,
          monthEnds: () =>
            tx.transaction((inner) => fuel.writeMonthEnds(inner, NOW)),
          fuelCategory: fuelCategory.id,
          food: food.id,
          salary: salary.id,
          contactId: contact.id,
          row,
          fuelReceivables: () =>
            tx
              .select({
                direction: receivablesTable.direction,
                amountCents: receivablesTable.amountCents,
                transactionId: receivablesTable.transactionId,
              })
              .from(receivablesTable)
              .where(
                and(
                  eq(receivablesTable.contactId, contact.id),
                  eq(receivablesTable.origin, 'fuel'),
                ),
              ),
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

  const sumOf = (rows: { amountCents: number }[]) =>
    rows.reduce((sum, row) => sum + row.amountCents, 0)

  it('splits a covered month in half at its end, once', async () => {
    await withFixture(async (f) => {
      const a = await f.row('2026-11-04', -5_801, f.fuelCategory)
      const b = await f.row('2026-11-18', -10_400, f.fuelCategory)
      await f.row('2026-11-20', -3_000, f.food) // not fuel
      await f.row('2026-12-02', -2_000, f.fuelCategory) // December, still open
      const share = await f.fuel.create(
        {
          contactId: f.contactId,
          categoryIds: [f.fuelCategory],
          startsIn: '2026-11',
        },
        NOW,
      )
      const owed = await f.fuelReceivables()
      // 162,01 € ÷ 2 = 81,005 → 81,00 (half to even), the cent on the owner.
      expect(sumOf(owed)).toBe(8_100)
      expect(owed.every((r) => r.direction === 'owed_to_me')).toBe(true)
      expect(new Set(owed.map((r) => r.transactionId))).toEqual(new Set([a, b]))
      const [month] = await f.tx
        .select()
        .from(fuelMonthsTable)
        .where(eq(fuelMonthsTable.shareId, share.id))
      expect(month).toMatchObject({
        month: '2026-11-01',
        potCents: 16_201,
        contactCents: 8_100,
        mode: 'half',
      })
      // A second run writes nothing more; a mode changed later leaves it.
      expect(await f.monthEnds()).toBe(0)
      await f.fuel.update(share.id, { mode: 'percent', contactBps: 4_000 }, NOW)
      expect(sumOf(await f.fuelReceivables())).toBe(8_100)
      // December follows the new mode, pale until its end.
      const months = await f.fuel.months(share.id, NOW)
      expect(months.map((m) => [m.month, m.written, m.contactCents])).toEqual([
        ['2026-12', false, 800],
        ['2026-11', true, 8_100],
      ])
    })
  })

  it('waits while the data stops before the month’s end', async () => {
    await withFixture(async (f) => {
      await f.row('2026-11-04', -6_000, f.fuelCategory)
      await f.row('2026-11-20', -1_000, f.food) // data until 20 Nov
      await f.fuel.create(
        {
          contactId: f.contactId,
          categoryIds: [f.fuelCategory],
          startsIn: '2026-11',
        },
        NOW,
      )
      expect(await f.fuelReceivables()).toEqual([])
      // The rest of November arrives: the month is written.
      await f.row('2026-12-01', -1_000, f.food)
      expect(await f.monthEnds()).toBe(1)
      expect(sumOf(await f.fuelReceivables())).toBe(3_000)
    })
  })

  it('gives each car’s fills to its driver and moves borrowed trips', async () => {
    await withFixture(async (f) => {
      const share = await f.fuel.create(
        {
          contactId: f.contactId,
          categoryIds: [f.fuelCategory],
          mode: 'own_car',
        },
        new Date('2026-11-01T10:00:00Z'),
      )
      const clio = await f.fuel.addCar(share.id, {
        name: 'Clio',
        driver: 'contact',
        costPerKm: 90,
      })
      const scenic = await f.fuel.addCar(share.id, {
        name: 'Scénic',
        driver: 'me',
        costPerKm: 140,
      })
      const herFill = await f.row('2026-11-04', -5_800, f.fuelCategory)
      await f.row('2026-11-18', -10_400, f.fuelCategory) // guessed: his car
      await f.fuel.setFillCar(herFill, clio.id)
      // He took her Clio for 1 000 km: 90 € his, more than her fill.
      await f.fuel.addTrip(
        share.id,
        { carId: clio.id, tripOn: '2026-11-10', km: 1_000 },
        NOW,
      )
      await f.row('2026-12-01', -1_000, f.food)
      expect(await f.monthEnds()).toBe(1)
      const owed = await f.fuelReceivables()
      // 58 € her car − 90 € his trip: he owes her 32 €, as one debt.
      expect(owed).toHaveLength(1)
      expect(owed[0]).toMatchObject({ direction: 'i_owe', amountCents: 3_200 })
      const [debt] = await f.tx
        .select()
        .from(transactionsTable)
        .where(eq(transactionsTable.id, owed[0].transactionId))
      expect(debt).toMatchObject({
        accountId: null,
        paidByContactId: f.contactId,
        bookingDate: '2026-11-30',
        amountCents: -3_200,
        categoryId: f.fuelCategory,
      })
      // The month is shared out: its trips stay as they are.
      await expect(
        f.fuel.addTrip(
          share.id,
          { carId: scenic.id, tripOn: '2026-11-12', km: 10 },
          NOW,
        ),
      ).rejects.toThrow('already shared out')
    })
  })

  it('refuses what breaks its rules', async () => {
    await withFixture(async (f) => {
      const [share] = await f.tx
        .insert(fuelSharesTable)
        .values({ contactId: f.contactId, startsOn: '2026-11-01' })
        .returning()
      expect(
        await f.refused(() =>
          f.tx
            .update(fuelSharesTable)
            .set({ mode: 'percent', contactBps: 10_001 })
            .where(eq(fuelSharesTable.id, share.id)),
        ),
      ).toContain('fuel_shares_percent_range')
      expect(
        await f.refused(() =>
          f.tx
            .update(fuelSharesTable)
            .set({ mode: 'percent' })
            .where(eq(fuelSharesTable.id, share.id)),
        ),
      ).toContain('fuel_shares_percent_set')
      expect(
        await f.refused(() =>
          f.tx
            .insert(fuelSharesTable)
            .values({ contactId: f.contactId, startsOn: '2026-12-01' }),
        ),
      ).toContain('fuel_shares_contact_unique')
      expect(
        await f.refused(() =>
          f.tx
            .update(fuelSharesTable)
            .set({ startsOn: '2026-11-15' })
            .where(eq(fuelSharesTable.id, share.id)),
        ),
      ).toContain('fuel_shares_starts_on_month')
      expect(
        await f.refused(() =>
          f.tx
            .insert(fuelShareCategoriesTable)
            .values({ shareId: share.id, categoryId: f.salary }),
        ),
      ).toContain('expense category')
      const [car] = await f.tx
        .insert(carsTable)
        .values({ shareId: share.id, name: 'Clio', driver: 'me' })
        .returning()
      expect(
        await f.refused(() =>
          f.tx
            .update(carsTable)
            .set({ costPerKm: 0 })
            .where(eq(carsTable.id, car.id)),
        ),
      ).toContain('cars_cost_per_km_range')
      expect(
        await f.refused(() =>
          f.tx
            .insert(fuelTripsTable)
            .values({
              shareId: share.id,
              carId: car.id,
              tripOn: '2026-11-02',
              km: 0,
            }),
        ),
      ).toContain('fuel_trips_km_range')
      // A trip names a car of its own share.
      const [other] = await f.tx
        .insert(contactsTable)
        .values({ name: 'Sam Fictif' })
        .returning()
      const [otherShare] = await f.tx
        .insert(fuelSharesTable)
        .values({ contactId: other.id, startsOn: '2026-11-01' })
        .returning()
      expect(
        await f.refused(() =>
          f.tx.insert(fuelTripsTable).values({
            shareId: otherShare.id,
            carId: car.id,
            tripOn: '2026-11-02',
            km: 5,
          }),
        ),
      ).toContain('fuel_trips_car_of_share_fk')
      // A category fills one pot.
      await f.tx
        .insert(fuelShareCategoriesTable)
        .values({ shareId: share.id, categoryId: f.fuelCategory })
      expect(
        await f.refused(() =>
          f.tx
            .insert(fuelShareCategoriesTable)
            .values({ shareId: otherShare.id, categoryId: f.fuelCategory }),
        ),
      ).toContain('fuel_share_categories_category_unique')
      expect(
        await f.refused(() =>
          f.tx.insert(fuelMonthsTable).values({
            shareId: share.id,
            month: '2026-11-03',
            mode: 'half',
            potCents: 0,
            contactCents: 0,
          }),
        ),
      ).toContain('fuel_months_first_day')
      // A category turned into income stops filling the pot.
      await f.tx
        .update(categoriesTable)
        .set({ kind: 'income' })
        .where(eq(categoriesTable.id, f.fuelCategory))
      const left = await f.tx
        .select({ n: sql<number>`count(*)::int` })
        .from(fuelShareCategoriesTable)
        .where(eq(fuelShareCategoriesTable.shareId, share.id))
      expect(left[0].n).toBe(0)
    })
  })
})
