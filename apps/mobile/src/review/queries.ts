import { keepPreviousData, queryOptions } from '@tanstack/react-query'
import {
  integrityControllerCheck,
  monthCloseControllerClose,
  monthCloseControllerGet,
  monthCloseControllerReopen,
  monthCloseControllerUpdate,
  yearReviewControllerReview,
} from '#/api'
import type { MonthCloseDto, UpdateMonthCloseDto } from '#/api/types.gen'
import { dataOf, queryClient, refreshAll } from '#/lib/queries'

/**
 * Under the dashboard's keys: what reads the dashboard again after an
 * import, a correction or a typed value reads the month's steps again too.
 */
const monthKey = (month: string) => ['dashboard', 'month-close', month] as const

/** Steps, progress and report of `month`. Read again each time it shows. */
export const monthCloseQuery = (month: string) =>
  queryOptions({
    queryKey: monthKey(month),
    queryFn: () => dataOf(monthCloseControllerGet<true>({ path: { month } })),
    staleTime: 0,
  })

/**
 * The consistency checks of `month` (#427), read on their own: a slow or
 * failed check never holds the other steps back.
 */
export const integrityQuery = (month: string) =>
  queryOptions({
    queryKey: ['dashboard', 'integrity', month] as const,
    queryFn: () => dataOf(integrityControllerCheck<true>({ query: { month } })),
    staleTime: 0,
  })

/** The month as the API just answered it, without reading it again. */
export function storeMonth(data: MonthCloseDto) {
  queryClient.setQueryData(monthKey(data.month), data)
}

export const updateMonthClose = (month: string, body: UpdateMonthCloseDto) =>
  dataOf(monthCloseControllerUpdate<true>({ path: { month }, body }))

/** Freezes the month's report, with its note. */
export async function closeMonth(month: string, notes: string | null) {
  const data = await dataOf(
    monthCloseControllerClose<true>({ path: { month }, body: { notes } }),
  )
  storeMonth(data)
  void refreshAll()
  return data
}

export async function reopenMonth(month: string) {
  const data = await dataOf(
    monthCloseControllerReopen<true>({ path: { month } }),
  )
  storeMonth(data)
  void refreshAll()
  return data
}

/**
 * « Bilan de l'année » of `year`; without it, the year the API picks (the
 * current one when it has data, else the year the data stops in).
 */
export const yearReviewQuery = (year?: number) =>
  queryOptions({
    queryKey: ['dashboard', 'year-review', year ?? 'default'] as const,
    queryFn: () =>
      dataOf(yearReviewControllerReview<true>(year ? { query: { year } } : {})),
    staleTime: 0,
    // Another year keeps the page in place until its figures arrive.
    placeholderData: keepPreviousData,
  })
