import { and, asc, eq, gte, inArray, lt, sql } from 'drizzle-orm'
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import { isJobWithoutText } from '#/common/encryption/user-text'
import { addMonths, monthOf } from '#/common/calendar'
import type * as schema from '#/database/schema'
import {
  carsTable,
  fuelAwayMonthsTable,
  fuelHabitsTable,
  fuelOdometerReadingsTable,
  fuelTripExtrasTable,
} from '#/database/schema'
import type { FuelDriver } from '#/database/schema'
import {
  monthSpan,
  type ReadSpan,
  type Reading,
  spanCostPerKm,
  undeclaredKm,
  withUndeclaredKm,
} from './odometer/odometer'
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
const COST_WINDOW_MONTHS = 3

/** A fill as the cost reads it. */
export interface WindowFill {
  bookingDate: string
  amountCents: number
  carId: string | null
}

interface MonthExceptionRows {
  extras: { id: string; habitId: string; carId: string | null }[]
  away: { id: string; driver: FuelDriver }[]
}

/** The share's habitual trips; a job cannot read their names (#1368). */
export async function shareHabits(
  executor: Executor,
  shareId: string,
): Promise<(Habit & { name: string; tollCents: number | null })[]> {
  const h = fuelHabitsTable
  return executor
    .select({
      id: h.id,
      name: isJobWithoutText() ? sql<string>`''` : h.name,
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
async function monthExceptions(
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

/** A car's cost: measured from the fills, read at the odometer, or typed. */
interface CarCost {
  value: number | null
  measured: boolean
  /** Read at the odometer (#965, « Vérifier au compteur »). */
  odometer?: boolean
}

/** What an « Au km » month reads. */
export interface PerKmMonth {
  /** Each one's km in each car, undeclared km included (#965). */
  km: KmByCar
  costs: Map<string, CarCost>
  weight: Record<FuelDriver, bigint>
  exceptions: MonthExceptionRows
  /** « Vérifier au compteur » (#965): each car's km read, not declared. */
  undeclared: Map<string, number>
}

/** The readings of the share's cars from `from` to before `to` (#965). */
export async function shareReadings(
  executor: Executor,
  shareId: string,
  { from, to }: { from: string; to: string },
): Promise<Reading[]> {
  const r = fuelOdometerReadingsTable
  return executor
    .select({
      transactionId: r.transactionId,
      carId: r.carId,
      readOn: r.readOn,
      km: r.km,
    })
    .from(r)
    .innerJoin(carsTable, eq(carsTable.id, r.carId))
    .where(
      and(
        eq(carsTable.shareId, shareId),
        gte(r.readOn, from),
        lt(r.readOn, to),
      ),
    )
    .orderBy(asc(r.readOn), asc(r.km))
}

/**
 * « Vérifier au compteur » (#965): each car's span of the month, its km
 * read but not declared over the months the span covers, and its cost
 * read at the odometer.
 */
function checkAtOdometer({
  readings,
  months,
  kmByMonth,
  windowFills,
}: {
  readings: readonly Reading[]
  months: readonly string[]
  kmByMonth: ReadonlyMap<string, KmByCar>
  windowFills: readonly WindowFill[]
}) {
  const first = months.at(-1) ?? ''
  const range = { first, next: addMonths(first, 1), since: months[0] }
  const spans = new Map<string, ReadSpan>()
  for (const carId of new Set(readings.map((r) => r.carId))) {
    const span = monthSpan(
      readings.filter((r) => r.carId === carId),
      range,
    )
    if (span) spans.set(carId, span)
  }
  const declared = new Map<string, number>()
  for (const [carId, span] of spans) {
    const fromMonth = `${monthOf(span.from.readOn)}-01`
    const covered = months.filter((m) => m > fromMonth)
    let total = 0
    for (const m of covered) {
      const row = kmByMonth.get(m)?.get(carId)
      total += (row?.me ?? 0) + (row?.contact ?? 0)
    }
    declared.set(carId, total)
  }
  const costs = new Map(
    [...spans].map(([carId, span]) => [
      carId,
      spanCostPerKm(span, windowFills),
    ]),
  )
  return { undeclared: undeclaredKm(spans, declared), costs }
}

/**
 * Each car's cost: read at the odometer (#965) when « Vérifier au
 * compteur » has a span, else measured from the window's fills, else typed.
 */
function carCosts({
  cars,
  readCosts,
  windowFills,
  windowKm,
}: {
  cars: readonly { id: string; costPerKm: number | null }[]
  readCosts: ReadonlyMap<string, number | null>
  windowFills: readonly WindowFill[]
  windowKm: ReadonlyMap<string, number>
}): Map<string, CarCost> {
  return new Map<string, CarCost>(
    cars.map((car) => {
      const read = readCosts.get(car.id) ?? null
      if (read !== null) {
        return [car.id, { value: read, measured: true, odometer: true }]
      }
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
    odometerCheck = false,
  }: {
    shareId: string
    month: string
    windowFills: readonly WindowFill[]
    odometerCheck?: boolean
  },
): Promise<PerKmMonth> {
  const months = windowMonths(month)
  const [habits, exceptions, cars, readings] = await Promise.all([
    shareHabits(executor, shareId),
    monthExceptions(executor, shareId, months),
    executor
      .select({
        id: carsTable.id,
        costPerKm: carsTable.costPerKm,
        wearPerKm: carsTable.wearPerKm,
        driver: carsTable.driver,
      })
      .from(carsTable)
      .where(eq(carsTable.shareId, shareId)),
    odometerCheck
      ? shareReadings(executor, shareId, {
          from: months[0],
          to: addMonths(`${month}-01`, 1),
        })
      : Promise.resolve([]),
  ])
  const empty: MonthExceptionRows = { extras: [], away: [] }
  const exceptionsOf = (first: string) => {
    const rows = exceptions.get(first) ?? empty
    return { extras: rows.extras, away: rows.away.map((row) => row.driver) }
  }
  const kmByMonth = new Map(
    months.map((first) => [first, monthKm(habits, exceptionsOf(first))]),
  )
  const windowKm = new Map<string, number>()
  for (const first of months) sumKm(windowKm, kmByMonth.get(first) ?? new Map())
  const odometer = checkAtOdometer({
    readings,
    months,
    kmByMonth,
    windowFills,
  })
  const costs = carCosts({
    cars,
    readCosts: odometer.costs,
    windowFills,
    windowKm,
  })
  const km = withUndeclaredKm(
    kmByMonth.get(`${month}-01`) ?? new Map(),
    odometer.undeclared,
    new Map(cars.map((car) => [car.id, car.driver])),
  )
  return {
    km,
    undeclared: odometer.undeclared,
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
