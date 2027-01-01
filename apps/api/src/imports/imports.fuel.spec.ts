import '#/load-env'
import { asc, eq } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { CategorizationRulesService } from '#/categories/categorization-rules.service'
import { reattach } from '#/database/reattach'
import * as schema from '#/database/schema'
import {
  accountsTable,
  categorizationRulesTable,
  fuelFillCarsTable,
  fuelOdometerReadingsTable,
  transactionsTable,
} from '#/database/schema'
import {
  type Db,
  type Fixture,
  NOW,
  withFuelFixture,
} from '#/fuel/testing/fuel-fixture'
import { ImportProfilesService } from '#/imports/profiles/import-profiles.service'
import { cicCsv, withBalances } from '#/imports/testing/cic-csv-fixture'
import { ManualTransactionsService } from '#/transactions/manual-transactions.service'
import { TransactionsService } from '#/transactions/transactions.service'
import { ImportsService } from './imports.service'

/**
 * What the owner said of a fuel fill typed by hand, its car and its
 * « Compteur », follows the bank row that replaces it (#1915). Synthetic km
 * and amounts only.
 */
describe.skipIf(!process.env.DATABASE_URL)('Fuel fills at import', () => {
  let client: postgres.Sql
  let db: Db

  beforeAll(() => {
    client = postgres(process.env.DATABASE_URL!, { max: 1 })
    db = drizzle(client, { schema })
  })

  afterAll(async () => {
    await client.end()
  })

  interface Scene extends Fixture {
    scenic: string
    clio: string
    /** A fill typed by hand, its car picked and its odometer typed. */
    typed: (fill: {
      date: string
      cents: number
      carId: string
      km: number
    }) => Promise<string>
    /** Imports bank rows (day, cents out), the import's id. */
    importRows: (rows: [string, number][]) => Promise<string>
    undo: (importId: string) => Promise<unknown>
    /** Each fill with a car or an odometer, by day. */
    fills: () => Promise<unknown[]>
  }

  async function withCars(fn: (s: Scene) => Promise<void>) {
    await withFuelFixture(db, async (f) => {
      const { tx } = f
      await tx.delete(categorizationRulesTable)
      const share = await f.fuel.create(
        {
          contactId: f.contactId,
          categoryIds: [f.fuelCategory],
          mode: 'own_car',
          startsIn: '2026-11',
        },
        new Date('2026-11-01T10:00:00Z'),
      )
      const scenic = await f.fuel.addCar(share.id, {
        name: 'Scénic',
        driver: 'me',
      })
      const clio = await f.fuel.addCar(share.id, {
        name: 'Clio',
        driver: 'contact',
      })
      const [account] = await tx
        .insert(accountsTable)
        .values({ name: 'Compte essence', type: 'checking' })
        .returning()
      const database = { db: tx } as never
      const imports = new ImportsService(
        database,
        new CategorizationRulesService(database),
        new ImportProfilesService(database),
      )
      const manual = new ManualTransactionsService(
        database,
        new TransactionsService(database),
      )
      const t = transactionsTable
      await fn({
        ...f,
        scenic: scenic.id,
        clio: clio.id,
        typed: async ({ date, cents, carId, km }) => {
          const { id } = await manual.create(
            {
              accountId: account.id,
              amountCents: cents,
              categoryId: f.fuelCategory,
              bookingDate: date,
              label: 'Plein',
            },
            NOW,
          )
          await f.fuel.setFillCar(id, carId)
          await f.odometer.set(id, km)
          return id
        },
        importRows: async (rows) => {
          const { id } = await imports.preview({
            accountId: account.id,
            fileName: 'export.csv',
            buffer: cicCsv(
              withBalances(
                100_000,
                rows.map(([date, cents]) => ({
                  date,
                  amountCents: -cents,
                  label: 'PAIEMENT CB STATION FICTIVE CARTE 1234 ABCD',
                })),
              ),
            ),
          })
          await imports.commit(id, {})
          return id
        },
        undo: (id) => imports.remove(id),
        fills: () =>
          tx
            .select({
              date: t.bookingDate,
              manual: t.manual,
              carId: fuelFillCarsTable.carId,
              km: fuelOdometerReadingsTable.km,
              readOn: fuelOdometerReadingsTable.readOn,
            })
            .from(t)
            .leftJoin(
              fuelFillCarsTable,
              eq(fuelFillCarsTable.transactionId, t.id),
            )
            .leftJoin(
              fuelOdometerReadingsTable,
              eq(fuelOdometerReadingsTable.transactionId, t.id),
            )
            .where(eq(t.accountId, account.id))
            .orderBy(asc(t.bookingDate)),
      })
    })
  }

  it('keeps the car and the odometer of a typed fill, and undoes it', async () => {
    await withCars(async (s) => {
      await s.typed({
        date: '2026-11-03',
        cents: 5_000,
        carId: s.clio,
        km: 10_000,
      })
      const importId = await s.importRows([['2026-11-05', 5_000]])
      expect(await s.fills()).toEqual([
        {
          date: '2026-11-05',
          manual: false,
          carId: s.clio,
          km: 10_000,
          readOn: '2026-11-05',
        },
      ])
      await s.undo(importId)
      expect(await s.fills()).toEqual([
        {
          date: '2026-11-03',
          manual: true,
          carId: s.clio,
          km: 10_000,
          readOn: '2026-11-03',
        },
      ])
    })
  })

  it('moves the fills of a file together, whatever day the bank gives them', async () => {
    await withCars(async (s) => {
      // The first one is booked after the day typed for the second one.
      await s.typed({
        date: '2026-11-03',
        cents: 5_000,
        carId: s.clio,
        km: 10_000,
      })
      await s.typed({
        date: '2026-11-04',
        cents: 6_000,
        carId: s.clio,
        km: 10_500,
      })
      const importId = await s.importRows([
        ['2026-11-05', 5_000],
        ['2026-11-06', 6_000],
      ])
      expect(await s.fills()).toMatchObject([
        { date: '2026-11-05', carId: s.clio, km: 10_000 },
        { date: '2026-11-06', carId: s.clio, km: 10_500 },
      ])
      await s.undo(importId)
      expect(await s.fills()).toMatchObject([
        { date: '2026-11-03', manual: true, carId: s.clio, km: 10_000 },
        { date: '2026-11-04', manual: true, carId: s.clio, km: 10_500 },
      ])
    })
  })

  it('never fails the import for an odometer out of order on the bank’s day', async () => {
    await withCars(async (s) => {
      await s.typed({
        date: '2026-11-03',
        cents: 5_000,
        carId: s.clio,
        km: 10_000,
      })
      // Not in the file yet, and before the day the first one is booked.
      await s.typed({
        date: '2026-11-04',
        cents: 6_000,
        carId: s.clio,
        km: 10_500,
      })
      await s.importRows([['2026-11-05', 5_000]])
      expect(await s.fills()).toMatchObject([
        { date: '2026-11-04', manual: true, km: 10_500 },
        { date: '2026-11-05', manual: false, carId: s.clio, km: null },
      ])
    })
  })

  it('leaves a bank row its own car and odometer', async () => {
    await withCars(async (s) => {
      const from = await s.typed({
        date: '2026-11-03',
        cents: 5_000,
        carId: s.clio,
        km: 10_000,
      })
      const bank = await s.row('2026-11-05', -5_000, s.fuelCategory)
      await s.fuel.setFillCar(bank, s.scenic)
      const ofBank = async () => ({
        cars: await s.tx
          .select({ carId: fuelFillCarsTable.carId })
          .from(fuelFillCarsTable)
          .where(eq(fuelFillCarsTable.transactionId, bank)),
        readings: await s.tx
          .select({ km: fuelOdometerReadingsTable.km })
          .from(fuelOdometerReadingsTable)
          .where(eq(fuelOdometerReadingsTable.transactionId, bank)),
      })
      // Another car's km is never put on its own car.
      await reattach(s.tx, from, bank)
      expect(await ofBank()).toEqual({
        cars: [{ carId: s.scenic }],
        readings: [],
      })
      await s.odometer.set(bank, 700)
      await reattach(s.tx, from, bank)
      expect(await ofBank()).toEqual({
        cars: [{ carId: s.scenic }],
        readings: [{ km: 700 }],
      })
    })
  })
})
