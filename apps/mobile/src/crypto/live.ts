import { LIVE_REFRESH_MIN_INTERVAL_MS } from '@capi/shared/crypto-portfolio'
import { useMutation } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'
import type { CryptoPortfolioDto } from '#/api/types.gen'
import { liveStepFailed, refreshPortfolio } from './queries'

/**
 * Stored values first, live values second (#381): once the portfolio on
 * screen says a refresh is due, asks for it, at most every 30 seconds, and
 * the figures change in place. Silent: a failure leaves the stored values.
 * Answers whether it is running.
 */
export function useLiveRefresh(data: CryptoPortfolioDto | undefined): boolean {
  const lastRun = useRef(0)
  const { mutate, isPending } = useMutation({
    mutationKey: ['crypto', 'live', 'portfolio'],
    mutationFn: () => refreshPortfolio('auto'),
    onError: liveStepFailed,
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
