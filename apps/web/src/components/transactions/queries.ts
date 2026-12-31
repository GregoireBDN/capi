import { infiniteQueryOptions, queryOptions } from '@tanstack/react-query'
import type { InfiniteData, Query, QueryClient } from '@tanstack/react-query'
import {
  transactionsControllerList,
  transactionsControllerSummary,
} from '#/api'
import type {
  TransactionDto,
  TransactionListDto,
  TransactionSort,
} from '#/api/types.gen'
import { dashboardKeys } from '#/components/shared'
import { unwrap } from '#/lib/queries'
import type { TransactionFilters } from '@capi/shared/transaction-search'

/** Transactions fetched per page (infinite scroll / "Charger plus"). */
const TRANSACTIONS_PAGE_SIZE = 50

export const transactionKeys = {
  all: ['transactions'] as const,
  lists: ['transactions', 'list'] as const,
  list: (filters: TransactionFilters, sort: TransactionSort) =>
    ['transactions', 'list', filters, sort] as const,
  summaries: ['transactions', 'summary'] as const,
  summary: (filters: TransactionFilters) =>
    ['transactions', 'summary', filters] as const,
}

/**
 * Pages of transactions for the filters. Always refetched on mount
 * (`staleTime: 0`): other pages (entry sheet, rules, imports) change
 * transactions outside this cache.
 */
export function transactionListQuery(
  filters: TransactionFilters,
  sort: TransactionSort,
) {
  return infiniteQueryOptions({
    queryKey: transactionKeys.list(filters, sort),
    queryFn: ({ pageParam }) =>
      unwrap(
        transactionsControllerList({
          query: {
            ...filters,
            sort,
            page: pageParam,
            limit: TRANSACTIONS_PAGE_SIZE,
          },
          throwOnError: false,
        }),
      ),
    initialPageParam: 1,
    getNextPageParam: (last: TransactionListDto) =>
      last.page * last.limit < last.total ? last.page + 1 : undefined,
    staleTime: 0,
  })
}

export function transactionSummaryQuery(filters: TransactionFilters) {
  return queryOptions({
    queryKey: transactionKeys.summary(filters),
    queryFn: () =>
      unwrap(
        transactionsControllerSummary({ query: filters, throwOnError: false }),
      ),
    staleTime: 0,
  })
}

/**
 * Replaces transactions in every cached list (optimistic updates, server
 * answers, undo). Lists keep their order and content otherwise: a changed
 * transaction stays where it is until the next fetch.
 */
export function patchCachedTransactions(
  queryClient: QueryClient,
  updated: readonly TransactionDto[],
) {
  const byId = new Map(updated.map((item) => [item.id, item]))
  queryClient.setQueriesData<InfiniteData<TransactionListDto>>(
    { queryKey: transactionKeys.lists },
    (data) =>
      data && {
        ...data,
        pages: data.pages.map((page) => ({
          ...page,
          items: page.items.map((item) => byId.get(item.id) ?? item),
        })),
      },
  )
}

/**
 * After a change: totals are refetched now; lists are only marked stale so
 * edited rows do not jump or vanish under the user's finger.
 */
export function afterTransactionsChanged(queryClient: QueryClient) {
  void queryClient.invalidateQueries({ queryKey: transactionKeys.summaries })
  void queryClient.invalidateQueries({
    queryKey: transactionKeys.lists,
    refetchType: 'none',
  })
  // « À faire » counts what is left to file.
  void queryClient.invalidateQueries({ queryKey: dashboardKeys.todos })
}

/** Lists filtered on « À revoir » (`needsReview`). */
const reviewLists = {
  queryKey: transactionKeys.lists,
  predicate: (query: Query) =>
    (query.queryKey[2] as TransactionFilters | undefined)?.needsReview === true,
}

/**
 * Takes transactions out of the lists filtered on « À revoir » at once
 * (validated or filed, #322), their totals with them. The lists are
 * refetched once the change is saved (`refetchReviewLists`), so the pages
 * after them never skip a row.
 */
export function dropFromReviewLists(
  queryClient: QueryClient,
  ids: readonly string[],
) {
  const gone = new Set(ids)
  queryClient.setQueriesData<InfiniteData<TransactionListDto>>(
    reviewLists,
    (data) => {
      if (!data) return data
      const removed = data.pages.reduce(
        (count, page) =>
          count + page.items.filter((item) => gone.has(item.id)).length,
        0,
      )
      if (removed === 0) return data
      return {
        ...data,
        pages: data.pages.map((page) => ({
          ...page,
          items: page.items.filter((item) => !gone.has(item.id)),
          total: Math.max(0, page.total - removed),
        })),
      }
    },
  )
}

/** Brings the lists filtered on « À revoir » back in line with the server. */
export function refetchReviewLists(queryClient: QueryClient) {
  void queryClient.invalidateQueries(reviewLists)
}
