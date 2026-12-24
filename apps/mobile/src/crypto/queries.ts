import { queryOptions } from '@tanstack/react-query'
import {
  accountHoldingsControllerList,
  accountHoldingsControllerSync,
  accountHoldingsControllerValuate,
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

const HOLDINGS = (accountId: string) =>
  ['crypto', 'holdings', accountId] as const

/** Reads again this often while a wallet's chains are read behind. */
const SYNC_POLL_MS = 3_000

/**
 * One crypto account's lines, valued from the database only (#381); read
 * again every few seconds while its wallet is being read in the background.
 */
export const holdingsQuery = (accountId: string) =>
  queryOptions({
    queryKey: HOLDINGS(accountId),
    queryFn: () =>
      dataOf(accountHoldingsControllerList<true>({ path: { id: accountId } })),
    staleTime: 0,
    refetchInterval: (query) =>
      query.state.data?.sync?.syncing ? SYNC_POLL_MS : false,
  })

/**
 * The account's prices asked again, then its answer held. `auto` is the
 * live step: what is due only. Without it, « Actualiser »: the account's
 * value changed, so the pages that show it read again.
 */
export async function refreshHoldings(accountId: string, mode?: 'auto') {
  const holdings = await dataOf(
    accountHoldingsControllerValuate<true>({
      path: { id: accountId },
      query: { mode: mode ?? 'force' },
    }),
  )
  queryClient.setQueryData(HOLDINGS(accountId), holdings)
  if (!mode) void refreshAll()
  return holdings
}

/** « Actualiser » of a wallet: its chains read, then valued. */
export async function syncWallet(accountId: string) {
  const holdings = await dataOf(
    accountHoldingsControllerSync<true>({ path: { id: accountId } }),
  )
  queryClient.setQueryData(HOLDINGS(accountId), holdings)
  void refreshAll()
  return holdings
}

/** An account's live step failed: its stored values stay, said stale. */
export function holdingsLiveFailed(accountId: string) {
  queryClient.setQueryData(holdingsQuery(accountId).queryKey, (current) =>
    current ? { ...current, refreshDue: false, refreshFailed: true } : current,
  )
}
