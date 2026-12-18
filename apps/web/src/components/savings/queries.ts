import type { QueryClient } from '@tanstack/react-query'
import { savingsControllerSetTarget } from '#/api'
import { unwrap } from '#/lib/queries'

export const savingsKeys = {
  all: ['savings'] as const,
  overview: (months: number, month: string | null) =>
    ['savings', 'overview', months, month] as const,
}

/** Sets the monthly savings target (null clears it). */
export function saveTarget(monthlyTargetCents: number | null) {
  return unwrap(
    savingsControllerSetTarget({
      body: { monthlyTargetCents },
      throwOnError: false,
    }),
  )
}

/** The target feeds every savings view: refetch them all. */
export function afterSavingsChanged(queryClient: QueryClient) {
  return queryClient.invalidateQueries({ queryKey: savingsKeys.all })
}
