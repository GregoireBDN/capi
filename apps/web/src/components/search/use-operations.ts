import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useEffect, useMemo, useState } from 'react'
import {
  SEARCH_OPERATIONS_FROM,
  SEARCH_OPERATIONS_SHOWN,
  SEARCH_PAUSE_MS,
} from '@capi/shared/search-everything'
import { transactionsControllerList } from '#/api/sdk.gen'
import { unwrap } from '#/lib/queries'
import { operationEntry } from './entries'
import type { OperationEntry } from './entries'

const NONE: OperationEntry[] = []

/** `value` once it has stopped changing for the pause. */
function useSettled(value: string): string {
  const [settled, setSettled] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), SEARCH_PAUSE_MS)
    return () => clearTimeout(timer)
  }, [value])
  return settled
}

/**
 * The operations whose label holds what is typed, newest first, every
 * month, through the transaction search Opérations uses (#1570): labels
 * stay under the user's key (#747) and the words never reach a log (the
 * request log keeps the path only, #181).
 */
export function useOperations(typed: string): {
  rows: OperationEntry[]
  /** Still those of the words before: shown, never opened by Entrée. */
  old: boolean
} {
  const q = useSettled(typed.trim())
  const found = useQuery({
    queryKey: ['search', 'operations', q] as const,
    queryFn: () =>
      unwrap(
        transactionsControllerList({
          query: {
            q,
            sort: 'date_desc',
            page: 1,
            limit: SEARCH_OPERATIONS_SHOWN,
          },
          throwOnError: false,
        }),
      ),
    enabled: q.length >= SEARCH_OPERATIONS_FROM,
    placeholderData: keepPreviousData,
    staleTime: 0,
  })
  const rows = useMemo(
    () => (found.data?.items ?? []).map(operationEntry),
    [found.data],
  )
  if (typed.trim().length < SEARCH_OPERATIONS_FROM)
    return { rows: NONE, old: false }
  return { rows, old: found.isPlaceholderData || q !== typed.trim() }
}
