import { divideIntHalfEven } from '#/common/decimal'
import type { FuelDriver } from '#/database/schema'
import type { KmByCar } from '../per-km'

/**
 * « Compteur » (#965): odometer readings typed at fills, never asked. They
 * give each car's real km and cost per km, and, with « Vérifier au
 * compteur » on an « Au km » share, the km read but not declared are split
 * half and half. Integer km and tenths of a cent. Pure.
 */

/** A reading as the month reads it, its date the fill's. */
export interface Reading {
  transactionId: string
  carId: string
  readOn: string
  km: number
}

/** Two readings of a car and what lies between them. */
export interface ReadSpan {
  from: Reading
  to: Reading
  /** km between the two readings. */
  km: number
}

/** A car's readings, oldest first (same day: lowest km first). */
export function sortReadings(readings: readonly Reading[]): Reading[] {
  return [...readings].sort(
    (a, b) => a.readOn.localeCompare(b.readOn) || a.km - b.km,
  )
}

/**
 * The span a month is checked on for one car: from its last reading
 * before the month (no older than `since`, the window's first day) to its
 * last reading in the month. Null when either is missing: the month keeps
 * its declared km.
 */
export function monthSpan(
  readings: readonly Reading[],
  { first, next, since }: { first: string; next: string; since: string },
): ReadSpan | null {
  const sorted = sortReadings(readings)
  const before = sorted.filter((r) => r.readOn >= since && r.readOn < first)
  const inMonth = sorted.filter((r) => r.readOn >= first && r.readOn < next)
  const from = before.at(-1)
  const to = inMonth.at(-1)
  if (!from || !to) return null
  return { from, to, km: Math.max(0, to.km - from.km) }
}

/** A car's last two readings (the latest span), or null. */
export function latestSpan(readings: readonly Reading[]): ReadSpan | null {
  const sorted = sortReadings(readings)
  const to = sorted.at(-1)
  const from = sorted.at(-2)
  if (!from || !to) return null
  return { from, to, km: Math.max(0, to.km - from.km) }
}

/** A fill as the real cost reads it. */
export interface SpanFill {
  bookingDate: string
  amountCents: number
  carId: string | null
}

/**
 * A car's real cost per km over a span, in tenths of a cent: its fills
 * after the first reading's day up to the second's (the full tank method:
 * what was put back in for the km driven) ÷ the km read. Null without km
 * or fills.
 */
export function spanCostPerKm(
  span: ReadSpan,
  fills: readonly SpanFill[],
): number | null {
  if (span.km <= 0) return null
  const cents = fills
    .filter(
      (fill) =>
        fill.carId === span.to.carId &&
        fill.bookingDate > span.from.readOn &&
        fill.bookingDate <= span.to.readOn,
    )
    .reduce((sum, fill) => sum + fill.amountCents, 0)
  if (cents <= 0) return null
  return Math.max(1, divideIntHalfEven(cents * 10, span.km))
}

/**
 * The km read but not declared in each car: the span's km minus the km
 * declared in the car over the months the span covers (never below zero:
 * a declared km is never taken back).
 */
export function undeclaredKm(
  spans: ReadonlyMap<string, ReadSpan>,
  declared: ReadonlyMap<string, number>,
): Map<string, number> {
  const gaps = new Map<string, number>()
  for (const [carId, span] of spans) {
    const gap = span.km - (declared.get(carId) ?? 0)
    if (gap > 0) gaps.set(carId, gap)
  }
  return gaps
}

/**
 * The month's km with each car's undeclared km split half and half; an odd
 * km goes to the car's usual driver.
 */
export function withUndeclaredKm(
  km: KmByCar,
  gaps: ReadonlyMap<string, number>,
  driverOf: ReadonlyMap<string, FuelDriver>,
): KmByCar {
  const out: KmByCar = new Map(
    [...km].map(([carId, row]) => [carId, { ...row }]),
  )
  for (const [carId, gap] of gaps) {
    const row = out.get(carId) ?? { me: 0, contact: 0 }
    const half = Math.floor(gap / 2)
    const driver = driverOf.get(carId) ?? 'me'
    const other: FuelDriver = driver === 'me' ? 'contact' : 'me'
    row[driver] += gap - half
    row[other] += half
    out.set(carId, row)
  }
  return out
}
