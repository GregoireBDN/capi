import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { transactionsControllerList } from '#/api/sdk.gen'
import { unwrap } from '#/lib/queries'
import { operationEntry } from './entries'
import type { OperationEntry } from './entries'

/** How long typing must pause before the operations are asked. */
const PAUSE_MS = 250
/** Below this the labels are not searched: one letter finds everything. */
const MIN_LETTERS = 2
/** How many operations the search lists; Opérations has the others. */
const SHOWN = 5

/** `value` once it has stopped changing for `PAUSE_MS`. */
function useSettled(value: string): string {
  const [settled, setSettled] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), PAUSE_MS)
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
export function useOperations(typed: string): OperationEntry[] {
  const q = useSettled(typed.trim())
  const found = useQuery({
    queryKey: ['search', 'operations', q] as const,
    queryFn: () =>
      unwrap(
        transactionsControllerList({
          query: { q, sort: 'date_desc', page: 1, limit: SHOWN },
          throwOnError: false,
        }),
      ),
    enabled: q.length >= MIN_LETTERS,
    placeholderData: keepPreviousData,
    staleTime: 0,
  })
  if (typed.trim().length < MIN_LETTERS) return []
  return (found.data?.items ?? []).map(operationEntry)
}
