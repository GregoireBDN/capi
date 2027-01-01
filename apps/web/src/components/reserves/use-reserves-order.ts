import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from '#/lib/toast'
import type { ReserveDto, ReservesDto } from '#/api/types.gen'
import { envelopeErrorMessage } from '#/components/envelopes'
import { reorder, useSortable } from '#/components/shared'
import { reservesKey, setReservesOrder } from './queries'

const ORDER_MUTATION = ['reserves', 'order'] as const

/**
 * The order the plan fills the reserves in, changed on the page (#1274): a
 * card dragged while they are being put in order, or ↑ ↓ on it. It shows at
 * once and is saved as it lands; moves made meanwhile are sent one after
 * the other, and only the last answer is shown. The reserves without a
 * target stay last and never move (they are never full); nor is there one
 * to move alone.
 */
export function useReservesOrder(reserves: readonly ReserveDto[]) {
  const queryClient = useQueryClient()
  const [announced, setAnnounced] = useState('')
  const movable = reserves.filter((r) => r.targetCents !== null)
  const save = useMutation({
    mutationKey: ORDER_MUTATION,
    scope: { id: ORDER_MUTATION.join('-') },
    mutationFn: setReservesOrder,
    onSuccess: (plan) => {
      if (queryClient.isMutating({ mutationKey: ORDER_MUTATION }) === 1) {
        queryClient.setQueryData(reservesKey, plan)
      }
    },
    onError: (error) => {
      toast.error(envelopeErrorMessage(error))
      void queryClient.invalidateQueries({ queryKey: reservesKey })
    },
  })
  const sortable = useSortable({
    count: movable.length,
    onMove: (from, to) => {
      const next = reorder(movable, from, to)
      setAnnounced(
        `${movable[from].name} : position ${to + 1} sur ${movable.length}`,
      )
      // A plan still on its way would put the old order back.
      void queryClient.cancelQueries({ queryKey: reservesKey })
      queryClient.setQueryData<ReservesDto>(
        reservesKey,
        (plan) =>
          plan && {
            ...plan,
            reserves: [
              ...next,
              ...plan.reserves.filter((r) => r.targetCents === null),
            ],
          },
      )
      save.mutate(next.map((r) => r.envelopeId))
    },
  })
  return {
    sortable,
    announced,
    canMove: (index: number) => movable.length > 1 && index < movable.length,
  }
}
