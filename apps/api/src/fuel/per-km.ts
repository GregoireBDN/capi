import { divideHalfEven, divideIntHalfEven } from '#/common/decimal'
import type { FuelDriver } from '#/database/schema'

/**
 * « Au km » (#964): the pot split in proportion to each one's km × their
 * car's cost per km, from habitual trips and the month's exceptions only
 * (no trip log). Integer cents, half to even. Pure.
 */

/** A habitual trip as the month reads it. */
export interface Habit {
  id: string
  driver: FuelDriver
  carId: string
  km: number
  timesPerMonth: number
  /** The toll of one trip, in cents (#1125); null or absent: none. */
  tollCents?: number | null
}

/** « + trajet »: a habit made once more, maybe in the other car. */
export interface ExtraTrip {
  habitId: string
  carId: string | null
}

/** A month's exceptions. */
export interface MonthExceptions {
  extras: readonly ExtraTrip[]
  /** « Pas de voiture ce mois »: who made none of their habitual trips. */
  away: readonly FuelDriver[]
}

/** km driven by each one in each car. */
export type KmByCar = Map<string, Record<FuelDriver, number>>

/**
 * Each one's km in each car for a month: their habits × times (none when
 * away), plus each « + trajet » once in its car.
 */
export function monthKm(
  habits: readonly Habit[],
  { extras, away }: MonthExceptions,
): KmByCar {
  const km: KmByCar = new Map()
  const add = (carId: string, driver: FuelDriver, value: number) => {
    const row = km.get(carId) ?? { me: 0, contact: 0 }
    row[driver] += value
    km.set(carId, row)
  }
  for (const habit of habits) {
    if (away.includes(habit.driver)) continue
    add(habit.carId, habit.driver, habit.km * habit.timesPerMonth)
  }
  const byId = new Map(habits.map((habit) => [habit.id, habit]))
  for (const extra of extras) {
    const habit = byId.get(extra.habitId)
    if (habit) add(extra.carId ?? habit.carId, habit.driver, habit.km)
  }
  return km
}

/**
 * Each one's tolls for a month, in cents (#1125): their habits' toll ×
 * times (none when away), plus each « + trajet »'s toll once.
 */
export function monthTolls(
  habits: readonly Habit[],
  { extras, away }: MonthExceptions,
): Record<FuelDriver, number> {
  const tolls = { me: 0, contact: 0 }
  for (const habit of habits) {
    if (away.includes(habit.driver)) continue
    tolls[habit.driver] += (habit.tollCents ?? 0) * habit.timesPerMonth
  }
  const byId = new Map(habits.map((habit) => [habit.id, habit]))
  for (const extra of extras) {
    const habit = byId.get(extra.habitId)
    if (habit) tolls[habit.driver] += habit.tollCents ?? 0
  }
  return tolls
}

/** Fills a car needs over the window before its cost is measured. */
export const MEASURED_MIN_FILLS = 2

/**
 * A car's cost per km in tenths of a cent: measured (its fills ÷ the km
 * declared in it over the same months) once it has enough fills, else the
 * one typed, else null.
 */
export function costPerKm({
  fillsCents,
  fillCount,
  km,
  typed,
}: {
  fillsCents: number
  fillCount: number
  km: number
  typed: number | null
}): { value: number | null; measured: boolean } {
  if (fillCount >= MEASURED_MIN_FILLS && km > 0 && fillsCents > 0) {
    const value = divideIntHalfEven(fillsCents * 10, km)
    return { value: Math.max(1, value), measured: true }
  }
  return { value: typed, measured: false }
}

/** What « Au km » adds to the fuel (#1125): typed wear and tolls. */
export interface WeightExtras {
  /** Each car's wear per km, tenths of a cent; null: none. */
  wear?: ReadonlyMap<string, number | null>
  /** Each one's tolls of the month, cents. */
  tolls?: Record<FuelDriver, number>
}

/**
 * Each one's weight, in tenths of a cent: Σ km × (their car's cost + its
 * wear), plus their tolls. A car without a cost weighs the average of the
 * cars that have one; when none has, every km weighs the same and wear
 * and tolls are left out (they would weigh against nothing).
 */
export function weights(
  km: KmByCar,
  costs: ReadonlyMap<string, number | null>,
  { wear, tolls }: WeightExtras = {},
): Record<FuelDriver, bigint> {
  const known = [...costs.values()].filter((v): v is number => v !== null)
  const weight = { me: 0n, contact: 0n }
  if (known.length === 0) {
    for (const row of km.values()) {
      weight.me += BigInt(row.me)
      weight.contact += BigInt(row.contact)
    }
    return weight
  }
  const fallback = Math.max(
    1,
    divideIntHalfEven(
      known.reduce((a, b) => a + b, 0),
      known.length,
    ),
  )
  for (const [carId, row] of km) {
    const cost = BigInt(
      (costs.get(carId) ?? fallback) + (wear?.get(carId) ?? 0),
    )
    weight.me += BigInt(row.me) * cost
    weight.contact += BigInt(row.contact) * cost
  }
  weight.me += BigInt(tolls?.me ?? 0) * 10n
  weight.contact += BigInt(tolls?.contact ?? 0) * 10n
  return weight
}

/**
 * What the contact owes for the month: pot × their weight ÷ the total,
 * half to even. Without any km (nobody declared, or both away) the pot is
 * split in half.
 */
export function perKmContactPart(
  pot: number,
  weight: Record<FuelDriver, bigint>,
): number {
  const total = weight.me + weight.contact
  if (total === 0n) return divideIntHalfEven(pot, 2)
  return Number(divideHalfEven(BigInt(pot) * weight.contact, total))
}
