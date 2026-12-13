import { queryOptions } from '@tanstack/react-query'
import type { QueryClient } from '@tanstack/react-query'
import {
  fuelControllerAddCar,
  fuelControllerAddTrip,
  fuelControllerCreate,
  fuelControllerList,
  fuelControllerMonths,
  fuelControllerRemove,
  fuelControllerRemoveCar,
  fuelControllerRemoveTrip,
  fuelControllerSetFillCar,
  fuelControllerUpdate,
  fuelControllerUpdateCar,
  odometerControllerGet,
  odometerControllerSet,
  perKmControllerAddAway,
  perKmControllerAddExtra,
  perKmControllerAddHabit,
  perKmControllerRemoveAway,
  perKmControllerRemoveExtra,
  perKmControllerRemoveHabit,
  perKmControllerUpdateHabit,
  routingControllerPlaces,
  routingControllerRoadKm,
} from '#/api'
import type {
  AwayInputDto,
  CarInputDto,
  ExtraTripInputDto,
  HabitInputDto,
  UpdateHabitDto,
  CreateFuelShareDto,
  FuelMonthDto,
  FuelShareDto,
  FuelShareMode,
  PointDto,
  TripInputDto,
  UpdateCarDto,
  UpdateFuelShareDto,
} from '#/api/types.gen'
import { useModuleQuery } from '#/lib/modules'
import { unwrap } from '#/lib/queries'
import { afterOwedChanged } from './queries'

/**
 * « Essence » (#963): fuel shared with a contact. Its month ends are
 * « Dépenses partagées », so its settings and the person's page read the
 * same queries.
 */

export const fuelKeys = {
  all: ['fuel'] as const,
  shares: ['fuel', 'shares'] as const,
  months: (shareId: string) => ['fuel', 'months', shareId] as const,
  odometer: (transactionId: string) =>
    ['fuel', 'odometer', transactionId] as const,
}

/** « Compteur » of a fill (#965) and its car's reading before it. */
export function odometerQuery(transactionId: string) {
  return queryOptions({
    queryKey: fuelKeys.odometer(transactionId),
    queryFn: () =>
      unwrap(
        odometerControllerGet({
          path: { transactionId },
          throwOnError: false,
        }),
      ),
  })
}

/** Types (or takes away, null) the odometer read at a fill (#965). */
export function setOdometer(transactionId: string, km: number | null) {
  return unwrap(
    odometerControllerSet({
      path: { transactionId },
      body: { km },
      throwOnError: false,
    }),
  )
}

export const fuelSharesQuery = queryOptions({
  queryKey: fuelKeys.shares,
  queryFn: () => unwrap(fuelControllerList({ throwOnError: false })),
})

export function fuelMonthsQuery(shareId: string) {
  return queryOptions({
    queryKey: fuelKeys.months(shareId),
    queryFn: () =>
      unwrap(
        fuelControllerMonths({ path: { id: shareId }, throwOnError: false }),
      ),
  })
}

/** The fuel shares, none while « Essence » is off. */
export function useFuelShares() {
  return useModuleQuery('fuel', fuelSharesQuery)
}

/** Fuel shared with one person and its months, while the module is on. */
export function useContactFuel(contactId: string): {
  share: FuelShareDto | null
  months: FuelMonthDto[]
} {
  const shares = useFuelShares()
  const share =
    shares.data?.shares.find((row) => row.contactId === contactId) ?? null
  const months = useModuleQuery('fuel', {
    ...fuelMonthsQuery(share?.id ?? ''),
    enabled: share !== null,
  })
  return { share, months: months.data?.months ?? [] }
}

/** Everything a fuel change can move: the shares, months and money owed. */
export function afterFuelChanged(queryClient: QueryClient) {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: fuelKeys.all }),
    afterOwedChanged(queryClient),
  ])
}

export const createFuelShare = (body: CreateFuelShareDto) =>
  unwrap(fuelControllerCreate({ body, throwOnError: false }))

export const updateFuelShare = (id: string, body: UpdateFuelShareDto) =>
  unwrap(fuelControllerUpdate({ path: { id }, body, throwOnError: false }))

export const removeFuelShare = (id: string) =>
  unwrap(fuelControllerRemove({ path: { id }, throwOnError: false }))

export const addCar = (shareId: string, body: CarInputDto) =>
  unwrap(
    fuelControllerAddCar({ path: { id: shareId }, body, throwOnError: false }),
  )

export const updateCar = (id: string, body: UpdateCarDto) =>
  unwrap(fuelControllerUpdateCar({ path: { id }, body, throwOnError: false }))

export const removeCar = (id: string) =>
  unwrap(fuelControllerRemoveCar({ path: { id }, throwOnError: false }))

export const addTrip = (shareId: string, body: TripInputDto) =>
  unwrap(
    fuelControllerAddTrip({ path: { id: shareId }, body, throwOnError: false }),
  )

export const removeTrip = (id: string) =>
  unwrap(fuelControllerRemoveTrip({ path: { id }, throwOnError: false }))

export const setFillCar = (transactionId: string, carId: string | null) =>
  unwrap(
    fuelControllerSetFillCar({
      path: { transactionId },
      body: { carId },
      throwOnError: false,
    }),
  )

export const addHabit = (shareId: string, body: HabitInputDto) =>
  unwrap(
    perKmControllerAddHabit({
      path: { id: shareId },
      body,
      throwOnError: false,
    }),
  )

export const updateHabit = (id: string, body: UpdateHabitDto) =>
  unwrap(
    perKmControllerUpdateHabit({ path: { id }, body, throwOnError: false }),
  )

export const removeHabit = (id: string) =>
  unwrap(perKmControllerRemoveHabit({ path: { id }, throwOnError: false }))

export const addExtraTrip = (shareId: string, body: ExtraTripInputDto) =>
  unwrap(
    perKmControllerAddExtra({
      path: { id: shareId },
      body,
      throwOnError: false,
    }),
  )

export const removeExtraTrip = (id: string) =>
  unwrap(perKmControllerRemoveExtra({ path: { id }, throwOnError: false }))

export const addAway = (shareId: string, body: AwayInputDto) =>
  unwrap(
    perKmControllerAddAway({
      path: { id: shareId },
      body,
      throwOnError: false,
    }),
  )

export const removeAway = (id: string) =>
  unwrap(perKmControllerRemoveAway({ path: { id }, throwOnError: false }))

/** Half to even, as the API rounds. */
function halfEven(numerator: number, denominator: number): number {
  const quotient = Math.floor(numerator / denominator)
  const remainder = numerator - quotient * denominator
  if (remainder * 2 > denominator) return quotient + 1
  if (remainder * 2 < denominator) return quotient
  return quotient % 2 === 0 ? quotient : quotient + 1
}

/**
 * The contact's part of a pot for a mode, as the API's month end splits it
 * (`fuel/split.ts`): Réglages › Voitures redraws its bar with each mode.
 */
export function contactPartOf(
  pot: NonNullable<FuelShareDto['lastPot']>,
  mode: FuelShareMode,
  contactBps: number | null,
): number {
  if (mode === 'half') return halfEven(pot.potCents, 2)
  if (mode === 'per_km') return pot.perKmContactCents
  if (mode === 'percent') {
    return halfEven(pot.potCents * (contactBps ?? 5_000), 10_000)
  }
  return Math.min(
    pot.potCents,
    pot.contactCarCents + pot.contactTripsCents - pot.ownerTripsCents,
  )
}

/** Address suggestions for a trip (#1125), asked of IGN by the API. */
export const searchPlaces = (text: string, signal?: AbortSignal) =>
  unwrap(
    routingControllerPlaces({ body: { text }, signal, throwOnError: false }),
  )

/** Road km between two addresses, one way; `km` null when IGN gave none. */
export const roadKm = (from: PointDto, to: PointDto) =>
  unwrap(routingControllerRoadKm({ body: { from, to }, throwOnError: false }))
