import { LIVE_REFRESH_MIN_INTERVAL_MS } from '@capi/shared/crypto-portfolio'
import { useMutation } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'
import type { AccountHoldingsDto, CryptoPortfolioDto } from '#/api/types.gen'
import {
  holdingsLiveFailed,
  liveStepFailed,
  refreshHoldings,
  refreshPortfolio,
} from './queries'

/**
 * Stored values first, live values second (#381): once what is on screen
 * says a refresh is due, asks for it, at most every 30 seconds, and the
 * figures change in place. Silent: a failure leaves the stored values.
 * Answers whether it is running.
 */
function useLiveStep({
  target,
  data,
  run,
  onError,
}: {
  /** `portfolio`, or an account's id. */
  target: string
  data: { refreshDue: boolean } | undefined
  run: () => Promise<unknown>
  onError: () => void
}): boolean {
  const lastRun = useRef(0)
  const { mutate, isPending } = useMutation({
    mutationKey: ['crypto', 'live', target],
    mutationFn: run,
    onError,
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

/** The live step of the Crypto page. */
export const useLiveRefresh = (data: CryptoPortfolioDto | undefined) =>
  useLiveStep({
    target: 'portfolio',
    data,
    run: () => refreshPortfolio('auto'),
    onError: liveStepFailed,
  })

/** The live step of one crypto account's page. */
export const useHoldingsLive = (
  accountId: string,
  data: AccountHoldingsDto | undefined,
) =>
  useLiveStep({
    target: accountId,
    data,
    run: () => refreshHoldings(accountId, 'auto'),
    onError: () => holdingsLiveFailed(accountId),
  })
