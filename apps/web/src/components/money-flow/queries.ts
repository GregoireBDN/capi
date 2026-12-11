import { queryOptions } from '@tanstack/react-query'
import { moneyFlowControllerMonth } from '#/api'
import { unwrap } from '#/lib/queries'

/** « Où va l'argent » of a month (#998). */
export function moneyFlowQuery(month: string) {
  return queryOptions({
    queryKey: ['money-flow', month] as const,
    queryFn: () =>
      unwrap(
        moneyFlowControllerMonth({ query: { month }, throwOnError: false }),
      ),
  })
}
