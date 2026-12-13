import '#/load-env'
import { eq } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import * as schema from '#/database/schema'
import {
  fuelFillCarsTable,
  fuelOdometerReadingsTable,
  transactionsTable,
} from '#/database/schema'
import {
  type Db,
  type Fixture,
  NOW,
  withFuelFixture,
} from '../testing/fuel-fixture'

/**
 * « Compteur » (#965): readings typed at fills, the order the database
 * keeps, and « Vérifier au compteur » on « Au km ». Synthetic km and
 * amounts only.
 */
describe.skipIf(!process.env.DATABASE_URL)('Fuel odometer (#965)', () => {
  let client: postgres.Sql
  let db: Db

  beforeAll(() => {
    client = postgres(process.env.DATABASE_URL!, { max: 1 })
    db = drizzle(client, { schema })
  })

  afterAll(async () => {
    await client.end()
  })

  /** « Au km » from November: his Scénic, her Clio, typed costs. */
  async function perKmShare(f: Fixture, odometerCheck: boolean) {
    const share = await f.fuel.create(
      {
        contactId: f.contactId,
        categoryIds: [f.fuelCategory],
        mode: 'per_km',
        startsIn: '2026-11',
      },
      new Date('2026-11-01T10:00:00Z'),
    )
    const scenic = await f.fuel.addCar(share.id, {
      name: 'Scénic',
      driver: 'me',
      costPerKm: 100,
    })
    const clio = await f.fuel.addCar(share.id, {
      name: 'Clio',
      driver: 'contact',
      costPerKm: 50,
    })
    await f.perKm.addHabit(share.id, {
      name: 'Boulot',
      driver: 'me',
      carId: scenic.id,
      km: 20,
      timesPerMonth: 10,
    })
    await f.perKm.addHabit(share.id, {
      name: 'Week-end',
      driver: 'contact',
      carId: clio.id,
      km: 100,
      timesPerMonth: 2,
    })
    if (odometerCheck) await f.fuel.update(share.id, { odometerCheck }, NOW)
    return { share, scenic, clio }
  }

  /** A fill in a car, with its odometer. */
  async function fill(
    f: Fixture,
    {
      date,
      cents,
      carId,
      km,
    }: { date: string; cents: number; carId: string; km?: number },
  ) {
    const id = await f.row(date, -cents, f.fuelCategory)
    await f.fuel.setFillCar(id, carId)
    if (km !== undefined) await f.odometer.set(id, km)
    return id
  }

  it('refuses a reading lower than an earlier one of the same car', async () => {
    await withFuelFixture(db, async (f) => {
      const { scenic, clio } = await perKmShare(f, false)
      await fill(f, {
        date: '2026-10-22',
        cents: 3_000,
        carId: clio.id,
        km: 10_000,
      })
      const later = await fill(f, {
        date: '2026-11-24',
        cents: 4_000,
        carId: clio.id,
      })
      await expect(f.odometer.set(later, 9_999)).rejects.toThrow(
        'Lower than an earlier reading',
      )
      // Another car has its own odometer.
      const other = await fill(f, {
        date: '2026-11-25',
        cents: 4_000,
        carId: scenic.id,
      })
      expect((await f.odometer.set(other, 500)).km).toBe(500)
      // The database itself refuses it, earlier or later.
      expect(
        await f.refused(() =>
          f.tx.insert(fuelOdometerReadingsTable).values({
            transactionId: later,
            carId: clio.id,
            km: 9_000,
            readOn: '1970-01-01',
          }),
        ),
      ).toContain('lower than an earlier one')
      const earlier = await fill(f, {
        date: '2026-10-01',
        cents: 3_000,
        carId: clio.id,
      })
      expect(
        await f.refused(() =>
          f.tx.insert(fuelOdometerReadingsTable).values({
            transactionId: earlier,
            carId: clio.id,
            km: 12_000,
            readOn: '1970-01-01',
          }),
        ),
      ).toContain('lower than an earlier one')
      // The reading takes its fill's date, and follows it (an expense
      // typed by hand can move; a bank row keeps its date).
      const ok = await f.odometer.set(later, 10_600)
      expect(ok).toMatchObject({
        km: 10_600,
        carId: clio.id,
        previousKm: 10_000,
      })
      const [{ accountId }] = await f.tx
        .select({ accountId: transactionsTable.accountId })
        .from(transactionsTable)
        .where(eq(transactionsTable.id, later))
      const [typed] = await f.tx
        .insert(transactionsTable)
        .values({
          accountId,
          manual: true,
          bookingDate: '2026-11-26',
          amountCents: -2_000,
          rawLabel: 'PLEIN FICTIF',
          kind: 'expense',
          categoryId: f.fuelCategory,
          dedupeHash: 'manual:odometer-spec-typed',
        })
        .returning({ id: transactionsTable.id })
      await f.tx.insert(fuelOdometerReadingsTable).values({
        transactionId: typed.id,
        carId: clio.id,
        km: 10_800,
        readOn: '1970-01-01',
      })
      const readOn = async () =>
        (
          await f.tx
            .select({ readOn: fuelOdometerReadingsTable.readOn })
            .from(fuelOdometerReadingsTable)
            .where(eq(fuelOdometerReadingsTable.transactionId, typed.id))
        )[0].readOn
      expect(await readOn()).toBe('2026-11-26')
      await f.tx
        .update(transactionsTable)
        .set({ bookingDate: '2026-11-27' })
        .where(eq(transactionsTable.id, typed.id))
      expect(await readOn()).toBe('2026-11-27')
      // Moved before the 10 600 reading: out of order, refused.
      expect(
        await f.refused(() =>
          f.tx
            .update(transactionsTable)
            .set({ bookingDate: '2026-11-01' })
            .where(eq(transactionsTable.id, typed.id)),
        ),
      ).toContain('lower than an earlier one')
    })
  })

  it('pins the fill’s car and follows a change of car', async () => {
    await withFuelFixture(db, async (f) => {
      const { scenic, clio } = await perKmShare(f, false)
      await fill(f, {
        date: '2026-10-22',
        cents: 3_000,
        carId: clio.id,
        km: 10_000,
      })
      const id = await f.row('2026-11-24', -4_000, f.fuelCategory)
      const saved = await f.odometer.set(id, 500)
      const [pinned] = await f.tx
        .select({ carId: fuelFillCarsTable.carId })
        .from(fuelFillCarsTable)
        .where(eq(fuelFillCarsTable.transactionId, id))
      expect(pinned.carId).toBe(saved.carId)
      // 500 km in the Scénic is fine; in the Clio it is below 10 000.
      await f.fuel.setFillCar(id, scenic.id)
      await expect(f.fuel.setFillCar(id, clio.id)).rejects.toThrow(
        'Lower than an earlier reading',
      )
      // Taken away: none left.
      expect((await f.odometer.set(id, null)).km).toBeNull()
      // Never asked: a fill without a reading reads null, nothing else.
      expect(await f.odometer.get(id)).toMatchObject({ km: null })
    })
  })

  it('splits the km read but not declared half and half', async () => {
    await withFuelFixture(db, async (f) => {
      const { share, scenic, clio } = await perKmShare(f, true)
      await fill(f, {
        date: '2026-10-22',
        cents: 3_000,
        carId: clio.id,
        km: 10_000,
      })
      await fill(f, {
        date: '2026-11-24',
        cents: 4_000,
        carId: clio.id,
        km: 10_500,
      })
      const months = await f.fuel.months(share.id, NOW)
      const november = months.find((m) => m.month === '2026-11')
      // Her Clio: 500 km read, 200 declared → 300 more, 150 each.
      expect(november?.perKm).toMatchObject({
        ownerKm: 350,
        contactKm: 350,
        undeclaredKm: 300,
      })
      // Clio read at 40 € ÷ 500 km = 80; Scénic typed 100.
      // Him 200 × 100 + 150 × 80 = 32 000; her 350 × 80 = 28 000.
      expect(november?.contactCents).toBe(1_867)
      const { shares } = await f.fuel.list(NOW)
      const car = shares[0].cars.find((c) => c.id === clio.id)
      expect(car).toMatchObject({
        costNow: 80,
        costRead: true,
        odometer: {
          km: 500,
          costPerKm: 80,
          fromOn: '2026-10-22',
          toOn: '2026-11-24',
        },
      })
      expect(
        shares[0].cars.find((c) => c.id === scenic.id)?.odometer,
      ).toBeNull()
    })
  })

  it('falls back to the declared km without two readings or when off', async () => {
    await withFuelFixture(db, async (f) => {
      const { share, clio } = await perKmShare(f, true)
      await fill(f, {
        date: '2026-11-24',
        cents: 4_000,
        carId: clio.id,
        km: 10_500,
      })
      const months = await f.fuel.months(share.id, NOW)
      expect(months.find((m) => m.month === '2026-11')?.perKm).toMatchObject({
        ownerKm: 200,
        contactKm: 200,
        undeclaredKm: 0,
      })
    })
    await withFuelFixture(db, async (f) => {
      const { share, clio } = await perKmShare(f, false)
      await fill(f, {
        date: '2026-10-22',
        cents: 3_000,
        carId: clio.id,
        km: 10_000,
      })
      await fill(f, {
        date: '2026-11-24',
        cents: 4_000,
        carId: clio.id,
        km: 10_500,
      })
      const months = await f.fuel.months(share.id, NOW)
      expect(months.find((m) => m.month === '2026-11')?.perKm).toMatchObject({
        ownerKm: 200,
        contactKm: 200,
        undeclaredKm: 0,
      })
    })
  })
})
