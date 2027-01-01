import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'
import { currentMonth } from '@capi/shared/calendar'
import { groupByDay } from '@capi/shared/transaction-changes'
import type { DayGroup } from '@capi/shared/transaction-changes'
import { activeFilterCount, toFilters } from '@capi/shared/transaction-search'
import type { TransactionsSearch } from '@capi/shared/transaction-search'
import type { TransactionDto } from '#/api/types.gen'
import {
  accountsQuery,
  categoriesQuery,
  reviewCountQuery,
  useModules,
} from '#/lib/queries'
import type { RowsLook } from './OperationsList'
import { coverageQuery, operationsQuery, operationsSumQuery } from './queries'

/** By amount: one card, each row says its day. */
const oneCard = (items: TransactionDto[]): DayGroup<TransactionDto>[] =>
  items.length > 0 ? [{ date: '', items, totalCents: 0, hasTotal: false }] : []

/**
 * What Opérations reads for a search: the month it shows (without one
 * chosen, the month the data stops in, the coverage rule), its rows by day,
 * and the sum of a search or a filter (#434; transfers count in neither, so
 * a list of them has none).
 */
export function useOperations(search: TransactionsSearch) {
  const isOn = useModules()
  const coverage = useQuery(coverageQuery)
  const today = currentMonth()
  const shownMonth = coverage.isError
    ? today
    : (coverage.data?.defaultMonth ?? today)
  const monthKnown = search.month !== undefined || !coverage.isPending
  const filters = useMemo(
    () => toFilters(search, shownMonth),
    [search, shownMonth],
  )
  const sort = search.sort ?? 'date_desc'
  const byDay = sort === 'date_desc' || sort === 'date_asc'
  const month = filters.month ?? null
  const reviewing = search.review === true
  const filtered = activeFilterCount(search) > 0

  const categories = useQuery(categoriesQuery).data
  const accounts = useQuery(accountsQuery).data
  const reviewCount = useQuery(reviewCountQuery).data?.count ?? null
  const list = useInfiniteQuery({
    ...operationsQuery(filters, sort),
    enabled: monthKnown,
  })
  const sum = useQuery({
    ...operationsSumQuery(filters),
    enabled: monthKnown && filtered && !reviewing && search.kind !== 'transfer',
  })

  const items = useMemo(
    () => list.data?.pages.flatMap((page) => page.items) ?? [],
    [list.data],
  )
  const groups = useMemo(
    () => (byDay ? groupByDay(items) : oneCard(items)),
    [items, byDay],
  )
  const look: RowsLook = useMemo(
    () => ({
      reviewing,
      manyMonths: month === null,
      dated: !byDay,
      accountTypes: new Map((accounts ?? []).map(({ id, type }) => [id, type])),
      isOn,
    }),
    [reviewing, month, byDay, accounts, isOn],
  )
  return {
    today,
    shownMonth,
    month,
    months: coverage.data?.months ?? [],
    dataMonth: coverage.data?.defaultMonth,
    reviewing,
    filtered,
    /** Only « À revoir » is on, besides the month: its own empty state. */
    reviewOnly: reviewing && activeFilterCount(search) === 1,
    categories,
    reviewCount,
    list,
    sum: sum.data,
    items,
    total: list.data?.pages.at(-1)?.total ?? 0,
    groups,
    look,
  }
}

export type Operations = ReturnType<typeof useOperations>
