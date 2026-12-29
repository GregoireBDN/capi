import { samePayment, typedSearch } from '@capi/shared/receipt-operation'
import type { PrintedReceipt } from '@capi/shared/receipt-operation'
import { SEARCH_PAUSE_MS } from '@capi/shared/search-everything'
import { groupByDay } from '@capi/shared/transaction-changes'
import { ALL_MONTHS, toFilters } from '@capi/shared/transaction-search'
import {
  keepPreviousData,
  useInfiniteQuery,
  useQuery,
} from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { transactionsControllerList } from '#/api/sdk.gen'
import { dataOf } from '#/lib/queries'
import { operationsQuery } from '#/operations/queries'

/** What narrows the list, besides what is typed. */
export interface Narrowed {
  month?: string
  category?: string
  account?: string
}

/** The same amount seldom comes back more often around one day. */
const SAME_SHOWN = 3

const EXPENSES = { month: ALL_MONTHS, kind: 'expense' } as const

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
  const searching =
    text.trim() !== '' || Object.values(narrowed).some((own) => own)
  const same = useQuery({
    queryKey: ['transactions', 'same-payment', receipt],
    queryFn: () =>
      dataOf(
        transactionsControllerList<true>({
          query: {
            ...(receipt && samePayment(receipt)),
            kind: 'expense',
            limit: SAME_SHOWN,
          },
        }),
      ),
    enabled: receipt !== undefined,
  })
  const list = useInfiniteQuery({
    ...operationsQuery(
      {
        ...toFilters({ ...EXPENSES, ...clean(narrowed) }),
        ...typedSearch(text),
      },
      'date_desc',
    ),
    placeholderData: keepPreviousData,
  })
  return {
    same: searching ? [] : (same.data?.items ?? []),
    days: groupByDay(list.data?.pages.flatMap(({ items }) => items) ?? []),
    list,
  }
}

/** Without the filters that are not set: « Mois » keeps every date. */
const clean = (narrowed: Narrowed): Narrowed =>
  Object.fromEntries(Object.entries(narrowed).filter(([, own]) => own))
