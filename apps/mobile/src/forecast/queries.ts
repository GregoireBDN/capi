import { keepPreviousData, queryOptions } from '@tanstack/react-query'
import { forecastControllerForecast } from '#/api'
import { dataOf } from '#/lib/queries'

export interface ForecastParams {
  accountIds: readonly string[] | undefined
  thresholdCents: number
  includeVariable: boolean
}

/**
 * The month-end projection (today and the month in Europe/Paris, decided by
 * the API). Under the dashboard's keys: an import, a typed expense or a
 * confirmed subscription reads it again. The projection before stays on
 * screen while a new setting loads.
 */
export const forecastQuery = ({
  accountIds,
  thresholdCents,
  includeVariable,
}: ForecastParams) =>
  queryOptions({
    queryKey: [
      'dashboard',
      'forecast',
      accountIds ? [...accountIds].sort().join(',') : 'default',
      thresholdCents,
      includeVariable,
    ] as const,
    queryFn: () =>
      dataOf(
        forecastControllerForecast<true>({
          query: {
            accountIds: accountIds?.join(','),
            threshold: thresholdCents,
            includeVariable,
          },
        }),
      ),
    staleTime: 0,
    placeholderData: keepPreviousData,
  })
