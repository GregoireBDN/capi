import { queryOptions } from '@tanstack/react-query'
import { moneyFlowControllerMonth } from '#/api'
import { dataOf } from '#/lib/queries'

/**
 * « Répartition » of a month (#998). Under the dashboard's keys: a
 * correction or an import reads it again.
 */
export const moneyFlowQuery = (month: string) =>
  queryOptions({
    queryKey: ['dashboard', 'money-flow', month] as const,
    queryFn: () => dataOf(moneyFlowControllerMonth<true>({ query: { month } })),
  })
