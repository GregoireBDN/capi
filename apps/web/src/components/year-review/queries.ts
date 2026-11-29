import { keepPreviousData, queryOptions } from '@tanstack/react-query'
import { yearReviewControllerReview } from '#/api'
import { unwrap } from '#/lib/queries'

export const yearReviewKeys = {
  all: ['year-review'] as const,
  year: (year: number | undefined) =>
    ['year-review', year ?? 'default'] as const,
}

/**
 * « Bilan de l'année » of `year`; without it, the year the API picks (the
 * current one when it has data, else the year the data stops in).
 */
export function yearReviewQuery(year?: number) {
  return queryOptions({
    queryKey: yearReviewKeys.year(year),
    queryFn: () =>
      unwrap(
        yearReviewControllerReview({
          ...(year ? { query: { year } } : {}),
          throwOnError: false,
        }),
      ),
    staleTime: 0,
    // Switching year keeps the page in place until the new figures arrive.
    placeholderData: keepPreviousData,
  })
}
