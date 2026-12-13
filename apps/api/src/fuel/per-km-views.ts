import { addMonths, parisToday } from '#/common/calendar'
import type { CarDto } from './dto/fuel.dto'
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
  const month = previousMonth(parisToday(now).slice(0, 7))
  const computed = await computeMonth(
    executor,
    { id: shareId, mode: 'per_km', contactBps: null },
    month,
  )
  return computed.perKm?.costs ?? new Map()
}

/** A car with the cost « Au km » uses now. */
export function withCostNow(
  car: Omit<CarDto, 'costNow' | 'costMeasured'>,
  costs: PerKmMonth['costs'],
): CarDto {
  const cost = costs.get(car.id)
  return {
    ...car,
    costNow: cost?.value ?? car.costPerKm,
    costMeasured: cost?.measured ?? false,
  }
}

/** The contact's part of `month`'s pot « Au km ». */
export async function perKmContactCents(
  executor: Executor,
  shareId: string,
  month: string,
): Promise<number> {
  const computed = await computeMonth(
    executor,
    { id: shareId, mode: 'per_km', contactBps: null },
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
    extras: perKm.exceptions.extras,
    away: perKm.exceptions.away,
  }
}

/** The month before `month` (YYYY-MM). */
export function previousMonth(month: string): string {
  return addMonths(`${month}-01`, -1).slice(0, 7)
}
