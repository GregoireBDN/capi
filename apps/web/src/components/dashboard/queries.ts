import { keepPreviousData, queryOptions } from '@tanstack/react-query'
import {
  dashboardControllerHistory,
  dashboardControllerOverview,
  todosControllerTodos,
} from '#/api'
import { dashboardKeys } from '#/components/shared'
import { unwrap } from '#/lib/queries'
import type { Todo } from '@capi/shared/todos'

/** Months of history shown by the charts and the net worth sparkline. */
const HISTORY_MONTHS = 12

/**
 * Net worth, accounts and `month`; without it, the month the API picks (the
 * current one when it has data, else the month the data stops in).
 * Refetched on mount: imports and corrections change it elsewhere.
 */
export function dashboardOverviewQuery(month?: string) {
  return queryOptions({
    queryKey: dashboardKeys.overview(month),
    queryFn: () =>
      unwrap(
        dashboardControllerOverview({
          ...(month ? { query: { month } } : {}),
          throwOnError: false,
        }),
      ),
    staleTime: 0,
    // Switching month keeps the page in place until the new figures arrive.
    placeholderData: keepPreviousData,
  })
}

export function dashboardHistoryQuery(months = HISTORY_MONTHS) {
  return queryOptions({
    queryKey: dashboardKeys.history(months),
    queryFn: () =>
      unwrap(
        dashboardControllerHistory({ query: { months }, throwOnError: false }),
      ),
    staleTime: 0,
  })
}

/**
 * « À faire » (#532), computed by the API for the web and the MCP alike.
 * Refetched on mount: imports, the review queue and the month close change
 * it elsewhere.
 */
export const dashboardTodosQuery = queryOptions({
  queryKey: dashboardKeys.todos,
  queryFn: async () => {
    const data = await unwrap(todosControllerTodos({ throwOnError: false }))
    // Each kind carries its own fields (`Todo`); the DTO lists them all as
    // optional.
    return data.todos as Todo[]
  },
  staleTime: 0,
})
