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

/**
 * Each one's weight: Σ km × their car's cost. A car without a cost weighs
 * the average of the cars that have one; when none has, every km weighs
 * the same.
 */
export function weights(
  km: KmByCar,
  costs: ReadonlyMap<string, number | null>,
): Record<FuelDriver, bigint> {
  const known = [...costs.values()].filter((v): v is number => v !== null)
  const fallback =
    known.length === 0
      ? 1
      : Math.max(
          1,
          divideIntHalfEven(
            known.reduce((a, b) => a + b, 0),
            known.length,
          ),
        )
  const weight = { me: 0n, contact: 0n }
  for (const [carId, row] of km) {
    const cost = BigInt(known.length === 0 ? 1 : (costs.get(carId) ?? fallback))
    weight.me += BigInt(row.me) * cost
    weight.contact += BigInt(row.contact) * cost
  }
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
