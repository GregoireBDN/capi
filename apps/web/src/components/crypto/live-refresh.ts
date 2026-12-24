import { useMutation, useQueryClient } from '@tanstack/react-query'
import type { QueryKey } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'
import { LIVE_REFRESH_MIN_INTERVAL_MS } from '@capi/shared/crypto-portfolio'

export { pricesSettling } from '@capi/shared/crypto-portfolio'

/*
 * Stored values first, live values second (#381). The crypto reads
 * (`GET /crypto/portfolio`, `GET /accounts/:id/holdings`) answer from the
 * database only and say `refreshDue` when a price is older than the cache
 * TTL or a wallet is due a sync. Once they are on screen, the page fires the
 * live step (`mode=auto`), which only does what is due, and puts its answer
 * in the cache: the figures change in place, nothing goes back to a
 * skeleton.
 */

/** The live step of one page (`portfolio`, or an account id). */
function liveRefreshKey(target: string) {
  return ['crypto', 'live', target] as const
}

/**
 * Fires `run` once the stored data says a live refresh is due, then writes
 * its answer into `queryKey`. Silent: a failure leaves the stored values
 * and their stale notes, never an error. Returns whether it is running.
 */
export function useLiveRefresh<T extends { refreshDue: boolean }>({
  target,
  queryKey,
  data,
  run,
}: {
  target: string
  queryKey: QueryKey
  data: T | undefined
  run: () => Promise<T>
}): boolean {
  const queryClient = useQueryClient()
  const lastRun = useRef(0)
  const { mutate, isPending } = useMutation({
    mutationKey: liveRefreshKey(target),
    mutationFn: run,
    onSuccess: async (result) => {
      queryClient.setQueryData(queryKey, result)
      // The other valued crypto reads (portfolio, holdings) may show what
      // just changed: marked stale, read again when shown.
      await queryClient.invalidateQueries({
        predicate: (query) =>
          query.queryKey[0] === 'crypto' &&
          (query.queryKey[1] === 'portfolio' ||
            query.queryKey[1] === 'holdings') &&
          JSON.stringify(query.queryKey) !== JSON.stringify(queryKey),
      })
    },
    // The request itself failed: the stored values stay, now said stale
    // like a failed price refresh (the next read asks again).
    onError: () => {
      queryClient.setQueryData<T>(queryKey, (current) =>
        current
          ? { ...current, refreshDue: false, refreshFailed: true }
          : current,
      )
    },
  })
  const due = data?.refreshDue ?? false
  useEffect(() => {
    if (!due || isPending) return
    const now = Date.now()
    if (now - lastRun.current < LIVE_REFRESH_MIN_INTERVAL_MS) return
    lastRun.current = now
    mutate()
  }, [due, data, isPending, mutate])
  return isPending
}

/** « Cours non actualisés » is worth saying. */
export function staleShown(
  data: {
    refreshDue: boolean
    refreshFailed: boolean
    totals: { staleCount: number }
  },
  refreshing: boolean,
): boolean {
  if (refreshing) return false
  return data.refreshFailed || (data.totals.staleCount > 0 && !data.refreshDue)
}

/** Polls a read while a wallet sync goes on in the background. */
export const SYNC_POLL_MS = 3_000
