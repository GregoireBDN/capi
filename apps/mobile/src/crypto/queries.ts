import { queryOptions } from '@tanstack/react-query'
import {
  accountsControllerChangeCryptoSource,
  cryptoControllerSettings,
  walletKeysControllerAdd,
  walletKeysControllerList,
  walletKeysControllerRemove,
  walletKeysControllerUpdate,
  walletTokensControllerAdd,
  walletTokensControllerList,
  walletTokensControllerRemove,
  accountHoldingsControllerCreate,
  accountHoldingsControllerList,
  accountHoldingsControllerRemove,
  accountHoldingsControllerUpdate,
  accountHoldingsControllerSync,
  accountHoldingsControllerValuate,
  cryptoControllerPortfolio,
  cryptoControllerRefreshPortfolio,
  cryptoControllerSearch,
  cryptoControllerSetPrice,
  cryptoMovementsControllerLink,
  cryptoPendingControllerAnswer,
  cryptoPendingControllerClear,
  cryptoPendingControllerList,
  cryptoPendingControllerUnlink,
  investmentsControllerListMovements,
} from '#/api'
import type { ApiRefusal } from '@capi/shared/crypto-sources'
import type {
  AddWalletTokenDto,
  AnswerCryptoMovementDto,
  ChangeCryptoSourceDto,
  SaveHoldingDto,
  UpdateWalletKeyDto,
  WalletKeyInputDto,
} from '#/api/types.gen'
import { ApiError } from '#/lib/session-fetch'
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

/**
 * A cost changed (an answer, a link): everything that reads one reads
 * again, the holdings, the figures and the Crypto page.
 */
export const afterCostChanged = () =>
  Promise.all([
    queryClient.invalidateQueries({ queryKey: ['crypto'] }),
    refreshAll(),
  ])

/** « À préciser » (#373): the coins of an account the app can't explain. */
export const pendingQuery = (accountId: string) =>
  queryOptions({
    queryKey: ['crypto', 'pending', accountId],
    queryFn: () =>
      dataOf(cryptoPendingControllerList<true>({ path: { id: accountId } })),
    staleTime: 0,
  })

export const answerMovement = (
  movementId: string,
  body: AnswerCryptoMovementDto,
) =>
  dataOf(
    cryptoPendingControllerAnswer<true>({ path: { id: movementId }, body }),
  )

/** Takes an answer back: the movement is asked again. */
export const clearAnswer = (movementId: string) =>
  dataOf(cryptoPendingControllerClear<true>({ path: { id: movementId } }))

/** Unlinks a transfer: both sides are asked again, never relinked by itself. */
export const unlinkMovement = (movementId: string) =>
  dataOf(cryptoPendingControllerUnlink<true>({ path: { id: movementId } }))

/** Names (or clears) the account an exchange's movement went to or from. */
export const nameCounterpart = (
  movementId: string,
  counterpartAccountId: string | null,
) =>
  dataOf(
    cryptoMovementsControllerLink<true>({
      path: { id: movementId },
      body: { counterpartAccountId },
    }),
  )

/** An account's bank transfers and coin movements over 24 months (#296). */
export const movementsQuery = (accountId: string) =>
  queryOptions({
    queryKey: ['investments', 'movements', accountId],
    queryFn: () =>
      dataOf(
        investmentsControllerListMovements<true>({
          query: { accountId, months: 24 },
        }),
      ),
    staleTime: 0,
  })

const SEARCH_KEPT_MS = 5 * 60_000

/** Assets by name or ticker, from two letters; the server asks the provider. */
export const assetSearchQuery = (text: string) =>
  queryOptions({
    queryKey: ['crypto', 'assets', text],
    queryFn: () => dataOf(cryptoControllerSearch<true>({ query: { q: text } })),
    enabled: text.length >= 2,
    staleTime: SEARCH_KEPT_MS,
  })

/** A line typed by hand: added, or `holdingId` corrected. */
export const saveHolding = (
  accountId: string,
  holdingId: string | undefined,
  body: SaveHoldingDto,
) =>
  dataOf(
    holdingId
      ? accountHoldingsControllerUpdate<true>({
          path: { id: accountId, holdingId },
          body,
        })
      : accountHoldingsControllerCreate<true>({
          path: { id: accountId },
          body,
        }),
  )

export const removeHolding = (accountId: string, holdingId: string) =>
  accountHoldingsControllerRemove<true>({ path: { id: accountId, holdingId } })

/** An asset's price typed by hand, as exact text. */
export const setManualPrice = (assetId: string, priceEur: string) =>
  dataOf(
    cryptoControllerSetPrice<true>({ path: { assetId }, body: { priceEur } }),
  )

/** What the server can do: fetch prices, read wallets on their chains. */
export const cryptoSettingsQuery = queryOptions({
  queryKey: ['crypto', 'settings'],
  queryFn: () => dataOf(cryptoControllerSettings<true>()),
  staleTime: 5 * 60_000,
})

/** A wallet's public keys. */
export const walletKeysQuery = (accountId: string) =>
  queryOptions({
    queryKey: ['crypto', 'wallet-keys', accountId],
    queryFn: () =>
      dataOf(walletKeysControllerList<true>({ path: { id: accountId } })),
  })

export const addWalletKey = (accountId: string, body: WalletKeyInputDto) =>
  dataOf(walletKeysControllerAdd<true>({ path: { id: accountId }, body }))

/** An xpub's address type, or « Synchro hors connexion » (#749). */
export const updateWalletKey = (
  accountId: string,
  keyId: string,
  body: UpdateWalletKeyDto,
) =>
  dataOf(
    walletKeysControllerUpdate<true>({ path: { id: accountId, keyId }, body }),
  )

export const removeWalletKey = (accountId: string, keyId: string) =>
  walletKeysControllerRemove<true>({ path: { id: accountId, keyId } })

/** The tokens a wallet reads beside its chains' own coins. */
export const walletTokensQuery = (accountId: string) =>
  queryOptions({
    queryKey: ['crypto', 'wallet-tokens', accountId],
    queryFn: () =>
      dataOf(walletTokensControllerList<true>({ path: { id: accountId } })),
  })

export const addWalletToken = (accountId: string, body: AddWalletTokenDto) =>
  dataOf(walletTokensControllerAdd<true>({ path: { id: accountId }, body }))

export const removeWalletToken = (accountId: string, tokenId: string) =>
  walletTokensControllerRemove<true>({ path: { id: accountId, tokenId } })

/** A manual account turned into a wallet or a platform (#207). */
export const changeCryptoSource = (
  accountId: string,
  body: ChangeCryptoSourceDto,
) =>
  dataOf(
    accountsControllerChangeCryptoSource<true>({
      path: { id: accountId },
      body,
    }),
  )

/** The API's own words of a refusal, to tell two apart. Never shown. */
export function refusalOf(error: unknown): ApiRefusal | null {
  if (!(error instanceof ApiError)) return null
  const body = error.body
  const message =
    typeof body === 'object' && body !== null && 'message' in body
      ? body.message
      : null
  return {
    status: error.status,
    apiMessage: Array.isArray(message)
      ? message.join(' ')
      : typeof message === 'string'
        ? message
        : null,
  }
}
