import { queryOptions } from '@tanstack/react-query'
import {
  cryptoControllerPortfolio,
  cryptoControllerRefreshPortfolio,
} from '#/api'
import { dataOf, queryClient, refreshAll } from '#/lib/queries'

const PORTFOLIO = ['crypto', 'portfolio'] as const

/**
 * Every open crypto account, valued from the database only (#381): stored
 * holdings and last known prices, never a price request or a chain read.
 */
export const portfolioQuery = queryOptions({
  queryKey: PORTFOLIO,
  queryFn: () => dataOf(cryptoControllerPortfolio<true>()),
})

/**
 * Reads the wallets and the prices, then holds the answer. `auto` is the
 * live step after the stored values: only what is due, nothing else moves.
 * Without it, « Actualiser »: the accounts' values changed, so the pages
 * that show them read again.
 */
export async function refreshPortfolio(mode?: 'auto') {
  const portfolio = await dataOf(
    cryptoControllerRefreshPortfolio<true>({
      query: mode ? { mode } : undefined,
    }),
  )
  queryClient.setQueryData(PORTFOLIO, portfolio)
  if (!mode) void refreshAll()
  return portfolio
}

/** The live step failed: the stored values stay, said as not up to date. */
export function liveStepFailed() {
  queryClient.setQueryData(portfolioQuery.queryKey, (current) =>
    current ? { ...current, refreshDue: false, refreshFailed: true } : current,
  )
}
