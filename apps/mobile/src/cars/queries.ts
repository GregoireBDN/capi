import { queryOptions, useQuery } from '@tanstack/react-query'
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
  CreateFuelShareDto,
  ExtraTripInputDto,
  FuelMonthDto,
  FuelShareDto,
  HabitInputDto,
  PointDto,
  TripInputDto,
  UpdateCarDto,
  UpdateFuelShareDto,
  UpdateHabitDto,
} from '#/api/types.gen'
import { dataOf, useModules } from '#/lib/queries'

/**
 * « Voitures » (#963): fuel shared with a contact. Its month ends are
 * « Dépenses partagées », so its settings, a person's page and a fill's
 * rows read the same queries, under `fuel` (read again by `refreshAll`).
 */

const sharesQuery = queryOptions({
  queryKey: ['fuel', 'shares'],
  queryFn: () => dataOf(fuelControllerList<true>()),
})

const monthsQuery = (shareId: string) =>
  queryOptions({
    queryKey: ['fuel', 'months', shareId],
    queryFn: () =>
      dataOf(fuelControllerMonths<true>({ path: { id: shareId } })),
  })

/** The fuel shares; never asked while « Essence » is off. */
export function useFuelShares() {
  const on = useModules()('fuel')
  return useQuery({ ...sharesQuery, enabled: on })
}

/** A share's months, newest first; none without a share. */
export function useFuelMonths(shareId: string | null): {
  months: FuelMonthDto[]
  loading: boolean
} {
  const on = useModules()('fuel')
  const months = useQuery({
    ...monthsQuery(shareId ?? ''),
    enabled: on && shareId !== null,
  })
  return { months: months.data?.months ?? [], loading: months.isLoading }
}

/** Fuel shared with one person and its months, while the module is on. */
export function useContactFuel(contactId: string): {
  share: FuelShareDto | null
  months: FuelMonthDto[]
  /** Not read yet: nothing to say about a month. */
  loading: boolean
} {
  const shares = useFuelShares()
  const share =
    shares.data?.shares.find((row) => row.contactId === contactId) ?? null
  const { months, loading } = useFuelMonths(share?.id ?? null)
  return { share, months, loading: shares.isLoading || loading }
}

/** « Compteur » of a fill (#965) and its car's reading before it. */
export const odometerQuery = (transactionId: string) =>
  queryOptions({
    queryKey: ['fuel', 'odometer', transactionId],
    queryFn: () =>
      dataOf(odometerControllerGet<true>({ path: { transactionId } })),
  })

/** Types (or takes away, null) the odometer read at a fill (#965). */
export const setOdometer = (transactionId: string, km: number | null) =>
  dataOf(odometerControllerSet<true>({ path: { transactionId }, body: { km } }))

export const createFuelShare = (body: CreateFuelShareDto) =>
  dataOf(fuelControllerCreate<true>({ body }))

export const updateFuelShare = (id: string, body: UpdateFuelShareDto) =>
  dataOf(fuelControllerUpdate<true>({ path: { id }, body }))

export const removeFuelShare = (id: string) =>
  dataOf(fuelControllerRemove<true>({ path: { id } }))

export const addCar = (shareId: string, body: CarInputDto) =>
  dataOf(fuelControllerAddCar<true>({ path: { id: shareId }, body }))

export const updateCar = (id: string, body: UpdateCarDto) =>
  dataOf(fuelControllerUpdateCar<true>({ path: { id }, body }))

export const removeCar = (id: string) =>
  dataOf(fuelControllerRemoveCar<true>({ path: { id } }))

/** « J’ai pris l’autre voiture » (« Chacun sa voiture »). */
export const addTrip = (shareId: string, body: TripInputDto) =>
  dataOf(fuelControllerAddTrip<true>({ path: { id: shareId }, body }))

export const removeTrip = (id: string) =>
  dataOf(fuelControllerRemoveTrip<true>({ path: { id } }))

export const setFillCar = (transactionId: string, carId: string | null) =>
  dataOf(
    fuelControllerSetFillCar<true>({
      path: { transactionId },
      body: { carId },
    }),
  )

export const addHabit = (shareId: string, body: HabitInputDto) =>
  dataOf(perKmControllerAddHabit<true>({ path: { id: shareId }, body }))

export const updateHabit = (id: string, body: UpdateHabitDto) =>
  dataOf(perKmControllerUpdateHabit<true>({ path: { id }, body }))

export const removeHabit = (id: string) =>
  dataOf(perKmControllerRemoveHabit<true>({ path: { id } }))

export const addExtraTrip = (shareId: string, body: ExtraTripInputDto) =>
  dataOf(perKmControllerAddExtra<true>({ path: { id: shareId }, body }))

export const removeExtraTrip = (id: string) =>
  dataOf(perKmControllerRemoveExtra<true>({ path: { id } }))

export const addAway = (shareId: string, body: AwayInputDto) =>
  dataOf(perKmControllerAddAway<true>({ path: { id: shareId }, body }))

export const removeAway = (id: string) =>
  dataOf(perKmControllerRemoveAway<true>({ path: { id } }))

/** Address suggestions for a trip (#1125), asked of IGN by the API. */
export const searchPlaces = (text: string, signal?: AbortSignal) =>
  dataOf(routingControllerPlaces<true>({ body: { text }, signal }))

/** Road km between two addresses, one way; `km` null when IGN gave none. */
export const roadKm = (from: PointDto, to: PointDto) =>
  dataOf(routingControllerRoadKm<true>({ body: { from, to } }))
