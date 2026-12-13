import { and, asc, eq, inArray } from 'drizzle-orm'
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import { addMonths } from '#/common/calendar'
import type * as schema from '#/database/schema'
import {
  carsTable,
  fuelAwayMonthsTable,
  fuelHabitsTable,
  fuelTripExtrasTable,
} from '#/database/schema'
import type { FuelDriver } from '#/database/schema'
import {
  costPerKm,
  type Habit,
  type KmByCar,
  monthKm,
  monthTolls,
  weights,
} from './per-km'

type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]
type Executor = Db | Tx

/**
 * « Au km » (#964) read from the database: a share's habits, a month's
 * exceptions, each car's cost over the window and each one's weight.
 * Never logs a name or a km.
 */

/** Months (the one split and those before) a car's cost is measured on. */
export const COST_WINDOW_MONTHS = 3

/** A fill as the cost reads it. */
export interface WindowFill {
  bookingDate: string
  amountCents: number
  carId: string | null
}

export interface MonthExceptionRows {
  extras: { id: string; habitId: string; carId: string | null }[]
  away: { id: string; driver: FuelDriver }[]
}

/** The share's habitual trips. */
export async function shareHabits(
  executor: Executor,
  shareId: string,
): Promise<(Habit & { name: string; tollCents: number | null })[]> {
  const h = fuelHabitsTable
  return executor
    .select({
      id: h.id,
      name: h.name,
      driver: h.driver,
      carId: h.carId,
      km: h.km,
      timesPerMonth: h.timesPerMonth,
      tollCents: h.tollCents,
    })
    .from(h)
    .where(eq(h.shareId, shareId))
    .orderBy(asc(h.createdAt), asc(h.id))
}

/** The exceptions of the given months (first days), by month. */
export async function monthExceptions(
  executor: Executor,
  shareId: string,
  months: readonly string[],
): Promise<Map<string, MonthExceptionRows>> {
  const [extras, away] = await Promise.all([
    executor
      .select({
        id: fuelTripExtrasTable.id,
        month: fuelTripExtrasTable.month,
        habitId: fuelTripExtrasTable.habitId,
        carId: fuelTripExtrasTable.carId,
      })
      .from(fuelTripExtrasTable)
      .where(
        and(
          eq(fuelTripExtrasTable.shareId, shareId),
          inArray(fuelTripExtrasTable.month, [...months]),
        ),
      )
      .orderBy(asc(fuelTripExtrasTable.createdAt), asc(fuelTripExtrasTable.id)),
    executor
      .select({
        id: fuelAwayMonthsTable.id,
        month: fuelAwayMonthsTable.month,
        driver: fuelAwayMonthsTable.driver,
      })
      .from(fuelAwayMonthsTable)
      .where(
        and(
          eq(fuelAwayMonthsTable.shareId, shareId),
          inArray(fuelAwayMonthsTable.month, [...months]),
        ),
      )
      .orderBy(asc(fuelAwayMonthsTable.driver)),
  ])
  return new Map(
    months.map((month) => [
      month,
      {
        extras: extras
          .filter((row) => row.month === month)
          .map(({ id, habitId, carId }) => ({ id, habitId, carId })),
        away: away
          .filter((row) => row.month === month)
          .map(({ id, driver }) => ({ id, driver })),
      },
    ]),
  )
}

/** The first day of each month of the window ending with `month`. */
export function windowMonths(month: string): string[] {
  const first = `${month}-01`
  return Array.from({ length: COST_WINDOW_MONTHS }, (_, i) =>
    addMonths(first, i - (COST_WINDOW_MONTHS - 1)),
  )
}

function sumKm(into: Map<string, number>, km: KmByCar) {
  for (const [carId, row] of km) {
    into.set(carId, (into.get(carId) ?? 0) + row.me + row.contact)
  }
}

/** What an « Au km » month reads. */
export interface PerKmMonth {
  km: KmByCar
  costs: Map<string, { value: number | null; measured: boolean }>
  weight: Record<FuelDriver, bigint>
  exceptions: MonthExceptionRows
}

/**
 * `month` (YYYY-MM) « Au km »: each one's km in each car, each car's cost
 * (its fills of the window ÷ the km declared in it over the window, else
 * the typed cost) and the weights. `windowFills` are the pot's fills of
 * the window's months, each with its car.
 */
export async function perKmMonth(
  executor: Executor,
  {
    shareId,
    month,
    windowFills,
  }: { shareId: string; month: string; windowFills: readonly WindowFill[] },
): Promise<PerKmMonth> {
  const months = windowMonths(month)
  const [habits, exceptions, cars] = await Promise.all([
    shareHabits(executor, shareId),
    monthExceptions(executor, shareId, months),
    executor
      .select({
        id: carsTable.id,
        costPerKm: carsTable.costPerKm,
        wearPerKm: carsTable.wearPerKm,
      })
      .from(carsTable)
      .where(eq(carsTable.shareId, shareId)),
  ])
  const empty: MonthExceptionRows = { extras: [], away: [] }
  const exceptionsOf = (first: string) => {
    const rows = exceptions.get(first) ?? empty
    return { extras: rows.extras, away: rows.away.map((row) => row.driver) }
  }
  const kmOf = (first: string) => monthKm(habits, exceptionsOf(first))
  const windowKm = new Map<string, number>()
  for (const first of months) sumKm(windowKm, kmOf(first))
  const costs = new Map(
    cars.map((car) => {
      const fills = windowFills.filter((fill) => fill.carId === car.id)
      return [
        car.id,
        costPerKm({
          fillsCents: fills.reduce((sum, fill) => sum + fill.amountCents, 0),
          fillCount: fills.length,
          km: windowKm.get(car.id) ?? 0,
          typed: car.costPerKm,
        }),
      ]
    }),
  )
  const km = kmOf(`${month}-01`)
  return {
    km,
    costs,
    weight: weights(
      km,
      new Map([...costs].map(([id, cost]) => [id, cost.value])),
      {
        wear: new Map(cars.map((car) => [car.id, car.wearPerKm])),
        tolls: monthTolls(habits, exceptionsOf(`${month}-01`)),
      },
    ),
    exceptions: exceptions.get(`${month}-01`) ?? empty,
  }
}

/** Each one's km of the month, all cars. */
export function kmOf(km: KmByCar): Record<FuelDriver, number> {
  let me = 0
  let contact = 0
  for (const row of km.values()) {
    me += row.me
    contact += row.contact
  }
  return { me, contact }
}
