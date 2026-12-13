import { eq } from 'drizzle-orm'
import { addMonths, parisToday } from '#/common/calendar'
import { fuelSharesTable } from '#/database/schema'
import type { FuelShareMode } from '#/database/schema'
import type { CarDto } from './dto/fuel.dto'
import type { CarOdometerDto } from './odometer/odometer.dto'
import type { PerKmDto } from './dto/per-km.dto'
import { computeMonth, type Executor } from './month-end'
import { kmOf, type PerKmMonth } from './per-km-month'

/**
 * What the screens show of « Au km » (#964): each car's cost now, and a
 * month's km and exceptions. Never logs a km or an amount.
 */

/**
 * Each car's cost « Au km » uses now: measured on the window ending last
 * month (Europe/Paris), this one being partial.
 */
export async function costsNow(
  executor: Executor,
  shareId: string,
  now: Date,
): Promise<PerKmMonth['costs']> {
  const [share] = await executor
    .select({
      id: fuelSharesTable.id,
      odometerCheck: fuelSharesTable.odometerCheck,
    })
    .from(fuelSharesTable)
    .where(eq(fuelSharesTable.id, shareId))
  if (!share) return new Map()
  const month = previousMonth(parisToday(now).slice(0, 7))
  const computed = await computeMonth(
    executor,
    { ...share, mode: 'per_km', contactBps: null },
    month,
  )
  return computed.perKm?.costs ?? new Map()
}

/** A car with the cost « Au km » uses now and its readings (#965). */
export function withCostNow(
  car: Omit<CarDto, 'costNow' | 'costMeasured' | 'costRead' | 'odometer'>,
  costs: PerKmMonth['costs'],
  odometers: ReadonlyMap<string, CarOdometerDto> = new Map(),
): CarDto {
  const cost = costs.get(car.id)
  return {
    ...car,
    costNow: cost?.value ?? car.costPerKm,
    costMeasured: cost?.measured ?? false,
    costRead: cost?.odometer ?? false,
    odometer: odometers.get(car.id) ?? null,
  }
}

/** The contact's part of `month`'s pot « Au km ». */
export async function perKmContactCents(
  executor: Executor,
  share: { id: string; odometerCheck: boolean },
  month: string,
): Promise<number> {
  const computed = await computeMonth(
    executor,
    { ...share, mode: 'per_km', contactBps: null },
    month,
  )
  return computed.contactCents
}

/** A month's km and exceptions for the person's page. */
export function perKmView(perKm: PerKmMonth | null): PerKmDto | null {
  if (!perKm) return null
  const km = kmOf(perKm.km)
  return {
    ownerKm: km.me,
    contactKm: km.contact,
    undeclaredKm: [...perKm.undeclared.values()].reduce((a, b) => a + b, 0),
    extras: perKm.exceptions.extras,
    away: perKm.exceptions.away,
  }
}

/** The month before `month` (YYYY-MM). */
export function previousMonth(month: string): string {
  return addMonths(`${month}-01`, -1).slice(0, 7)
}

/** A month's share as it was written, « Vérifier au compteur » included (#965). */
export function monthShare<T extends { odometerCheck: boolean }>(
  share: T,
  mode: FuelShareMode,
  written: { odometerCheck: boolean } | undefined,
): T & { mode: FuelShareMode } {
  return {
    ...share,
    mode,
    odometerCheck: written?.odometerCheck ?? share.odometerCheck,
  }
}
