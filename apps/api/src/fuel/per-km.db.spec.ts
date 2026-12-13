import '#/load-env'
import { eq } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import * as schema from '#/database/schema'
import {
  carsTable,
  contactsTable,
  fuelAwayMonthsTable,
  fuelHabitsTable,
  fuelMonthsTable,
  fuelSharesTable,
  fuelTripExtrasTable,
} from '#/database/schema'
import {
  type Db,
  type Fixture,
  NOW,
  withFuelFixture,
} from './testing/fuel-fixture'

/**
 * « Au km » (#964): habitual trips × each car's cost, the month's
 * exceptions, and the rules the database keeps. Synthetic names and
 * amounts only.
 */
describe.skipIf(!process.env.DATABASE_URL)('Fuel « Au km » (#964)', () => {
  let client: postgres.Sql
  let db: Db

  beforeAll(() => {
    client = postgres(process.env.DATABASE_URL!, { max: 1 })
    db = drizzle(client, { schema })
  })

  afterAll(async () => {
    await client.end()
  })

  const sumOf = (rows: { amountCents: number }[]) =>
    rows.reduce((sum, row) => sum + row.amountCents, 0)

  /** A share « Au km » from November: his Scénic, her Clio, typed costs. */
  async function perKmShare(f: Fixture) {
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
    return { share, scenic, clio }
  }

  it('splits by km × each car’s cost, with the month’s exceptions', async () => {
    await withFuelFixture(db, async (f) => {
      const { share, scenic, clio } = await perKmShare(f)
      await f.perKm.addHabit(share.id, {
        name: 'Boulot',
        driver: 'me',
        carId: scenic.id,
        km: 20,
        timesPerMonth: 10,
      })
      const weekEnd = await f.perKm.addHabit(share.id, {
        name: 'Week-end',
        driver: 'contact',
        carId: clio.id,
        km: 100,
        timesPerMonth: 2,
      })
      // One fill only: the typed costs count (not enough to measure).
      await f.row('2026-11-04', -10_000, f.fuelCategory)
      // « + trajet »: one more week-end, in his Scénic.
      const months = await f.perKm.addExtra(
        share.id,
        { habitId: weekEnd.id, month: '2026-11', carId: scenic.id },
        NOW,
      )
      const november = months.find((m) => m.month === '2026-11')
      // Him 200 km × 10 = 2 000; her 200 km × 5 + 100 km × 10 = 2 000.
      expect(november?.perKm).toMatchObject({ ownerKm: 200, contactKm: 300 })
      expect(november?.contactCents).toBe(5_000)
      await f.row('2026-12-01', -1_000, f.food)
      expect(await f.monthEnds()).toBe(1)
      expect(sumOf(await f.fuelReceivables())).toBe(5_000)
      // The month is shared out: its exceptions stay as they are.
      await expect(
        f.perKm.addAway(share.id, { month: '2026-11', driver: 'me' }, NOW),
      ).rejects.toThrow('already shared out')
      await expect(
        f.perKm.removeExtra(november!.perKm!.extras[0].id),
      ).rejects.toThrow('already shared out')
    })
  })

  it('counts typed tolls and wear in the split (#1125)', async () => {
    await withFuelFixture(db, async (f) => {
      const { share, scenic, clio } = await perKmShare(f)
      await f.perKm.addHabit(share.id, {
        name: 'Boulot',
        driver: 'me',
        carId: scenic.id,
        km: 20,
        timesPerMonth: 10,
      })
      const weekEnd = await f.perKm.addHabit(share.id, {
        name: 'Week-end',
        driver: 'contact',
        carId: clio.id,
        km: 100,
        timesPerMonth: 2,
        tollCents: 500,
      })
      expect(weekEnd.tollCents).toBe(500)
      const car = await f.fuel.updateCar(clio.id, { wearPerKm: 50 })
      expect(car.wearPerKm).toBe(50)
      await f.row('2026-11-04', -10_000, f.fuelCategory)
      const months = await f.fuel.months(share.id, NOW)
      const november = months.find((m) => m.month === '2026-11')
      // Him 200 × 100 = 20 000; her 200 × (50 + 50) + 2 × 500 × 10 = 30 000.
      expect(november?.contactCents).toBe(6_000)
      // Without the toll: 20 000 against 20 000.
      await f.perKm.updateHabit(weekEnd.id, { tollCents: null })
      const halved = await f.fuel.months(share.id, NOW)
      expect(halved.find((m) => m.month === '2026-11')?.contactCents).toBe(
        5_000,
      )
    })
  })

  it('gives the whole pot to the one who drove when the other was away', async () => {
    await withFuelFixture(db, async (f) => {
      const { share, scenic, clio } = await perKmShare(f)
      await f.perKm.addHabit(share.id, {
        name: 'Boulot',
        driver: 'me',
        carId: scenic.id,
        km: 20,
        timesPerMonth: 10,
      })
      await f.perKm.addHabit(share.id, {
        name: 'Boulot',
        driver: 'contact',
        carId: clio.id,
        km: 30,
        timesPerMonth: 10,
      })
      await f.row('2026-11-04', -8_001, f.fuelCategory)
      const months = await f.perKm.addAway(
        share.id,
        { month: '2026-11', driver: 'me' },
        NOW,
      )
      const november = months.find((m) => m.month === '2026-11')
      expect(november?.contactCents).toBe(8_001)
      expect(november?.perKm?.away).toMatchObject([{ driver: 'me' }])
      // The current month shows « Au km » before its first fill.
      expect(months[0]).toMatchObject({ month: '2026-12', potCents: 0 })
      // Twice is once.
      await f.perKm.addAway(share.id, { month: '2026-11', driver: 'me' }, NOW)
      const away = await f.tx.select().from(fuelAwayMonthsTable)
      expect(away).toHaveLength(1)
    })
  })

  it('measures a car’s cost from its fills once there are enough', async () => {
    await withFuelFixture(db, async (f) => {
      const { share, scenic } = await perKmShare(f)
      await f.perKm.addHabit(share.id, {
        name: 'Boulot',
        driver: 'me',
        carId: scenic.id,
        km: 50,
        timesPerMonth: 10,
      })
      const a = await f.row('2026-11-03', -3_000, f.fuelCategory)
      const b = await f.row('2026-11-08', -3_001, f.fuelCategory)
      await f.fuel.setFillCar(a, scenic.id)
      await f.fuel.setFillCar(b, scenic.id)
      const { shares } = await f.fuel.list(NOW)
      const car = shares[0].cars.find((row) => row.id === scenic.id)
      // 60.01 € over the window's declared km (500 km × Sep, Oct, Nov; December is partial):
      // 4.0006 cts/km → 40 tenths of a cent.
      expect(car).toMatchObject({ costNow: 40, costMeasured: true })
      expect(shares[0].habits).toHaveLength(1)
    })
  })

  it('refuses what breaks its rules', async () => {
    await withFuelFixture(db, async (f) => {
      const [share] = await f.tx
        .insert(fuelSharesTable)
        .values({ contactId: f.contactId, startsOn: '2026-11-01' })
        .returning()
      const [car] = await f.tx
        .insert(carsTable)
        .values({ shareId: share.id, name: 'Clio', driver: 'me' })
        .returning()
      const habit = {
        shareId: share.id,
        name: 'Boulot',
        driver: 'me' as const,
        carId: car.id,
        km: 10,
        timesPerMonth: 4,
      }
      expect(
        await f.refused(() =>
          f.tx.insert(fuelHabitsTable).values({ ...habit, km: 0 }),
        ),
      ).toContain('fuel_habits_km_range')
      expect(
        await f.refused(() =>
          f.tx.insert(fuelHabitsTable).values({ ...habit, timesPerMonth: -1 }),
        ),
      ).toContain('fuel_habits_times_range')
      // #1125: a toll and a wear are never negative.
      expect(
        await f.refused(() =>
          f.tx.insert(fuelHabitsTable).values({ ...habit, tollCents: -1 }),
        ),
      ).toContain('fuel_habits_toll_range')
      expect(
        await f.refused(() =>
          f.tx
            .update(carsTable)
            .set({ wearPerKm: -1 })
            .where(eq(carsTable.id, car.id)),
        ),
      ).toContain('cars_wear_per_km_range')
      // A habit, an extra and their cars belong to one share.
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
          f.tx
            .insert(fuelHabitsTable)
            .values({ ...habit, shareId: otherShare.id }),
        ),
      ).toContain('fuel_habits_car_of_share_fk')
      const [made] = await f.tx
        .insert(fuelHabitsTable)
        .values(habit)
        .returning()
      expect(
        await f.refused(() =>
          f.tx.insert(fuelTripExtrasTable).values({
            shareId: otherShare.id,
            habitId: made.id,
            month: '2026-11-01',
          }),
        ),
      ).toContain('fuel_trip_extras_habit_of_share_fk')
      expect(
        await f.refused(() =>
          f.tx.insert(fuelAwayMonthsTable).values({
            shareId: share.id,
            month: '2026-11-02',
            driver: 'me',
          }),
        ),
      ).toContain('fuel_away_months_first_day')
      // A month shared out keeps its exceptions; removing the share still
      // takes them along.
      const [extra] = await f.tx
        .insert(fuelTripExtrasTable)
        .values({ shareId: share.id, habitId: made.id, month: '2026-11-01' })
        .returning()
      await f.tx.insert(fuelMonthsTable).values({
        shareId: share.id,
        month: '2026-11-01',
        mode: 'per_km',
        potCents: 0,
        contactCents: 0,
      })
      expect(
        await f.refused(() =>
          f.tx
            .delete(fuelTripExtrasTable)
            .where(eq(fuelTripExtrasTable.id, extra.id)),
        ),
      ).toContain('already shared out')
      expect(
        await f.refused(() =>
          f.tx.insert(fuelAwayMonthsTable).values({
            shareId: share.id,
            month: '2026-11-01',
            driver: 'contact',
          }),
        ),
      ).toContain('already shared out')
      await f.tx.delete(fuelHabitsTable).where(eq(fuelHabitsTable.id, made.id))
      await f.tx.delete(fuelSharesTable).where(eq(fuelSharesTable.id, share.id))
      expect(await f.tx.select().from(fuelTripExtrasTable)).toHaveLength(0)
    })
  })
})
