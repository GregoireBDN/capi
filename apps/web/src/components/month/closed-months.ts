import { queryOptions } from '@tanstack/react-query'
import { monthCloseControllerList } from '#/api'
import { unwrap } from '#/lib/queries'

/** Under the dashboard keys, like every month close query. */
export const CLOSED_MONTHS_KEY = ['dashboard', 'closed-months'] as const

/** Every closed month, for the month bar's state (#505). */
export const closedMonthsQuery = queryOptions({
  queryKey: CLOSED_MONTHS_KEY,
  queryFn: () => unwrap(monthCloseControllerList({ throwOnError: false })),
})
