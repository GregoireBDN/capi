import { queryOptions } from '@tanstack/react-query'
import type { QueryClient } from '@tanstack/react-query'
import {
  reservesControllerPlan,
  reservesControllerSetAllocation,
  reservesControllerSetCushion,
  reservesControllerSetOrder,
} from '#/api'
import { afterEnvelopesChanged } from '#/components/envelopes/queries'
import { afterSavingsChanged } from '#/components/savings/queries'
import { unwrap } from '#/lib/queries'

/**
 * Réserves (#996): under the envelopes' key, so every envelope change
 * refetches the plan.
 */
export const reservesKey = ['envelopes', 'reserves'] as const

export const reservesQuery = queryOptions({
  queryKey: reservesKey,
  queryFn: () => unwrap(reservesControllerPlan({ throwOnError: false })),
})

export function setReservesOrder(envelopeIds: string[]) {
  return unwrap(
    reservesControllerSetOrder({ body: { envelopeIds }, throwOnError: false }),
  )
}

export function setReservesCushion(envelopeId: string | null) {
  return unwrap(
    reservesControllerSetCushion({ body: { envelopeId }, throwOnError: false }),
  )
}

export function setReserveAllocation(
  envelopeId: string,
  monthlyCents: number | null,
) {
  return unwrap(
    reservesControllerSetAllocation({
      body: { envelopeId, monthlyCents },
      throwOnError: false,
    }),
  )
}

/** The monthly amount is the savings target: both views refetch. */
export function afterReservesChanged(queryClient: QueryClient) {
  return Promise.all([
    afterEnvelopesChanged(queryClient),
    afterSavingsChanged(queryClient),
  ])
}
