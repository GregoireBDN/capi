import { SegmentedControl, SegmentedControlItem } from '@capi/ui'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { CarFrontIcon } from 'lucide-react'
import { toast } from 'sonner'
import type { TransactionDto } from '#/api/types.gen'
import {
  afterFuelChanged,
  fuelMonthsQuery,
  owedErrorMessage,
  setFillCar,
  useFuelShares,
} from '#/components/owed'
import { useModuleQuery } from '#/lib/modules'

/**
 * « Voiture » of a fuel fill in the editor (#963): the car Capi guessed, a
 * tap on the other one picks it, at once. Only for an expense of a pot
 * that has two cars or more; nothing while « Essence » is off.
 */
export function FillCarRow({ item }: { item: TransactionDto }) {
  const queryClient = useQueryClient()
  const shares = useFuelShares()
  const share =
    item.amountCents < 0
      ? (shares.data?.shares.find(
          (row) =>
            row.cars.length >= 2 &&
            item.categoryId !== null &&
            row.categoryIds.includes(item.categoryId),
        ) ?? null)
      : null
  const months = useModuleQuery('fuel', {
    ...fuelMonthsQuery(share?.id ?? ''),
    enabled: share !== null,
  })
  const fill = months.data?.months
    .flatMap((month) => month.fills)
    .find((row) => row.transactionId === item.id)
  const pick = useMutation({
    mutationFn: (carId: string) => setFillCar(item.id, carId),
    onSuccess: () => afterFuelChanged(queryClient),
    onError: (error) => toast.error(owedErrorMessage(error)),
  })
  if (!share || !fill) return null
  return (
    <div className="flex min-h-9 w-full items-center gap-3 px-3 py-1 text-sm">
      <CarFrontIcon
        className="text-muted-foreground size-[0.8rem] shrink-0"
        aria-hidden="true"
      />
      <span className="shrink-0">Voiture</span>
      <SegmentedControl
        aria-label="Voiture"
        className="ml-auto"
        value={pick.variables ?? fill.carId ?? ''}
        onValueChange={(carId) => carId && pick.mutate(carId)}
      >
        {share.cars.map((car) => (
          <SegmentedControlItem key={car.id} value={car.id}>
            {car.name}
          </SegmentedControlItem>
        ))}
      </SegmentedControl>
    </div>
  )
}
