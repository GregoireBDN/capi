import { divideIntHalfEven } from '#/common/decimal'
import type { FuelDriver, FuelShareMode } from '#/database/schema'
import { perKmContactPart } from './per-km'

/**
 * A fuel share's month (#963): what the contact owes for the pot, in
 * integer cents only, rounded half to even with the remainder on the
 * owner. Pure.
 */

/** A fill of the pot: an expense the owner paid, and the car it went in. */
export interface PotFill {
  id: string
  /** What was paid, positive cents. */
  amountCents: number
  /** Who usually drives its car; null when there is no car. */
  driver: FuelDriver | null
}

/** « J’ai pris l’autre voiture »: a trip in the car the other drives. */
export interface BorrowedTrip {
  km: number
  /** The car's cost per km, tenths of a cent; null while not typed. */
  costPerKm: number | null
  /** Who took it: the other one than its usual driver. */
  borrower: FuelDriver
}

/** How a share splits. */
export interface SplitRule {
  mode: FuelShareMode
  /** `percent` only: the contact's share in basis points. */
  contactBps: number | null
  /** `per_km` only (#964): each one's km × cost (`per-km.ts`). */
  weight?: Record<FuelDriver, bigint>
}

/** What a trip costs, in cents: km × the car's cost, half to even. */
export function tripCents(trip: BorrowedTrip): number {
  if (trip.costPerKm === null) return 0
  return divideIntHalfEven(trip.km * trip.costPerKm, 10)
}

/** The pot: every fill added up. */
export function potCents(fills: readonly PotFill[]): number {
  return fills.reduce((sum, fill) => sum + fill.amountCents, 0)
}

/**
 * What the contact owes for the month (negative: what the owner owes
 * them). Half and percent read the pot only; « Au km » (#964) its share
 * of the km × cost `weight` (`per-km.ts`); « Chacun sa voiture » gives
 * each car's fills to its usual driver, then moves each borrowed trip's
 * cost to its borrower. The contact never owes more than the pot.
 */
export function contactPart(
  rule: SplitRule,
  fills: readonly PotFill[],
  trips: readonly BorrowedTrip[] = [],
): number {
  const pot = potCents(fills)
  if (rule.mode === 'per_km') {
    return perKmContactPart(pot, rule.weight ?? { me: 0n, contact: 0n })
  }
  if (rule.mode === 'half') return divideIntHalfEven(pot, 2)
  if (rule.mode === 'percent') {
    return divideIntHalfEven(pot * (rule.contactBps ?? 0), 10_000)
  }
  const theirCar = potCents(fills.filter((fill) => fill.driver === 'contact'))
  const trip = (who: FuelDriver) =>
    trips
      .filter((t) => t.borrower === who)
      .reduce((sum, t) => sum + tripCents(t), 0)
  return Math.min(pot, theirCar + trip('contact') - trip('me'))
}

/**
 * `totalCents` (at most the pot) spread over the fills in proportion to
 * their amounts, largest remainder first, so the parts add up exactly and
 * none passes its fill. Fills that get nothing are left out.
 */
export function spreadOverFills(
  totalCents: number,
  fills: readonly PotFill[],
): { id: string; cents: number }[] {
  const pot = potCents(fills)
  if (totalCents <= 0 || pot === 0) return []
  const total = Math.min(totalCents, pot)
  const parts = fills.map((fill, index) => {
    const exact = fill.amountCents * total
    return {
      id: fill.id,
      index,
      cents: Math.floor(exact / pot),
      remainder: exact % pot,
    }
  })
  let left = total - parts.reduce((sum, part) => sum + part.cents, 0)
  const order = [...parts].sort(
    (a, b) => b.remainder - a.remainder || a.index - b.index,
  )
  for (const part of order) {
    if (left === 0) break
    part.cents += 1
    left -= 1
  }
  return parts
    .filter((part) => part.cents > 0)
    .map(({ id, cents }) => ({ id, cents }))
}

/** A car as the guess reads it. */
export interface GuessCar {
  id: string
  driver: FuelDriver
  /** Amounts of the fills the owner put in it by hand, positive cents. */
  picked: readonly number[]
}

function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)
  return sorted.length % 2 === 1
    ? sorted[middle]
    : (sorted[middle - 1] + sorted[middle]) / 2
}

/** How far from a car's usual fill an amount still points to it. */
const CLOSE_RATIO = 0.25

/**
 * The car a fill of `amountCents` most likely went in: the car whose fills
 * picked by hand are closest in amount (their median), when it is close
 * (within a quarter) or every car has some; else a car without history,
 * the owner's own first (he pays its fills). Null without cars.
 */
export function guessCar(
  amountCents: number,
  cars: readonly GuessCar[],
): string | null {
  if (cars.length === 0) return null
  const known = cars.filter((car) => car.picked.length > 0)
  const unknown = cars.filter((car) => car.picked.length === 0)
  if (known.length > 0) {
    const best = known.reduce((a, b) =>
      Math.abs(median(b.picked) - amountCents) <
      Math.abs(median(a.picked) - amountCents)
        ? b
        : a,
    )
    const usual = median(best.picked)
    if (
      unknown.length === 0 ||
      Math.abs(usual - amountCents) <= usual * CLOSE_RATIO
    ) {
      return best.id
    }
  }
  return (unknown.find((car) => car.driver === 'me') ?? unknown[0]).id
}
