import {
  isSearching,
  operationFilters,
  samePayment,
} from '@capi/shared/receipt-operation'
import type { Narrowed, PrintedReceipt } from '@capi/shared/receipt-operation'
import { SEARCH_PAUSE_MS } from '@capi/shared/search-everything'
import { groupByDay } from '@capi/shared/transaction-changes'
import {
  keepPreviousData,
  queryOptions,
  useInfiniteQuery,
  useQuery,
} from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { transactionsControllerList } from '#/api'
import { transactionListQuery } from '#/components/transactions'
import { unwrap } from '#/lib/queries'

/** The same amount seldom comes back more often around one day. */
const SAME_SHOWN = 3

/** One operation, by its id. */
export const operationQuery = (id: string) =>
  queryOptions({
    queryKey: ['transactions', 'one', id],
    queryFn: async () => {
      const { items } = await unwrap(
        transactionsControllerList({
          query: { ids: id },
          throwOnError: false,
        }),
      )
      return items.at(0) ?? null
    },
  })

/** The text once the user stops typing. */
function useSettled(text: string) {
  const [settled, setSettled] = useState(text)
  useEffect(() => {
    const timer = setTimeout(() => setSettled(text), SEARCH_PAUSE_MS)
    return () => clearTimeout(timer)
  }, [text])
  return settled
}

/**
 * The expenses a receipt may go with (#1640): those of the amount it prints,
 * until something is searched, then all of them by day.
 */
export function useFindOperation(
  { typed, narrowed }: { typed: string; narrowed: Narrowed },
  receipt?: PrintedReceipt,
) {
  const text = useSettled(typed)
  const same = useQuery({
    queryKey: ['transactions', 'same-payment', receipt],
    queryFn: () =>
      unwrap(
        transactionsControllerList({
          query: {
            ...(receipt && samePayment(receipt)),
            kind: 'expense',
            limit: SAME_SHOWN,
          },
          throwOnError: false,
        }),
      ),
    enabled: receipt !== undefined,
  })
  const list = useInfiniteQuery({
    ...transactionListQuery(operationFilters(text, narrowed), 'date_desc'),
    placeholderData: keepPreviousData,
  })
  return {
    same: isSearching(text, narrowed) ? [] : (same.data?.items ?? []),
    days: groupByDay(list.data?.pages.flatMap(({ items }) => items) ?? []),
    list,
  }
}
