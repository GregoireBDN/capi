/**
 * What a wallet's last read of its chains says, for the web and the phone:
 * why a chain failed, when the next try is allowed, what was kept. Times
 * are said in Europe/Paris.
 */

export type CryptoChain =
  | 'bitcoin'
  | 'ethereum'
  | 'arbitrum'
  | 'base'
  | 'optimism'
  | 'polygon'
  | 'bsc'

export type WalletSyncFailure =
  | 'timeout'
  | 'network'
  | 'rate_limited'
  | 'http'
  | 'malformed'
  | 'rpc'
  | 'wrong_chain'
  | 'tokens'
  | 'unexpected'

export interface WalletSyncChainFailure {
  chain: CryptoChain
  reason: WalletSyncFailure
  retryAt: string | null
}

/** What the rules read of a wallet's sync status. */
export interface WalletSyncStatus {
  enabled: boolean
  syncedAt: string | null
  failedAt: string | null
  failedChains: readonly WalletSyncChainFailure[]
  retryAt: string | null
  syncing: boolean
}

export const CRYPTO_CHAIN_LABELS: Record<CryptoChain, string> = {
  bitcoin: 'Bitcoin',
  ethereum: 'Ethereum',
  arbitrum: 'Arbitrum',
  base: 'Base',
  optimism: 'Optimism',
  polygon: 'Polygon',
  bsc: 'BNB Chain',
}

/** Why a chain could not be read, as the account page says it (#250). */
const WALLET_SYNC_FAILURE_LABELS: Record<WalletSyncFailure, string> = {
  rate_limited: 'trop de requêtes',
  timeout: 'délai dépassé',
  network: 'service injoignable',
  http: 'erreur du service',
  malformed: 'réponse illisible',
  rpc: 'réponse illisible',
  wrong_chain: 'le service lit une autre chaîne',
  tokens: 'contrats des jetons introuvables',
  unexpected: 'erreur inattendue',
}

const dayFormat = new Intl.DateTimeFormat('fr-FR', {
  timeZone: 'Europe/Paris',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})
const timeFormat = new Intl.DateTimeFormat('fr-FR', {
  timeZone: 'Europe/Paris',
  hour: '2-digit',
  minute: '2-digit',
})
const dateTimeFormat = new Intl.DateTimeFormat('fr-FR', {
  timeZone: 'Europe/Paris',
  day: 'numeric',
  month: 'long',
  hour: '2-digit',
  minute: '2-digit',
})

/** "à 10:31" today (Europe/Paris), "le 7 novembre à 10:31" otherwise. */
export function retryTimeText(retryAt: string, now: Date = new Date()): string {
  const at = new Date(retryAt)
  return dayFormat.format(at) === dayFormat.format(now)
    ? `à ${timeFormat.format(at)}`
    : `le ${dateTimeFormat.format(at)}`
}

/** A retry time still to come, or null. */
function pendingRetry(retryAt: string | null, now: Date): string | null {
  return retryAt !== null && new Date(retryAt).getTime() > now.getTime()
    ? retryAt
    : null
}

/** "Bitcoin : trop de requêtes, nouvel essai possible à 10:31". */
export function chainFailureText(
  failure: WalletSyncChainFailure,
  now: Date = new Date(),
): string {
  const retryAt = pendingRetry(failure.retryAt, now)
  return (
    `${CRYPTO_CHAIN_LABELS[failure.chain]} : ` +
    WALLET_SYNC_FAILURE_LABELS[failure.reason] +
    (retryAt ? `, nouvel essai possible ${retryTimeText(retryAt, now)}` : '')
  )
}

/** "Prochain essai possible à 10:31" while a rate-limit backoff runs. */
export function nextAttemptText(
  sync: WalletSyncStatus,
  now: Date = new Date(),
): string | null {
  const retryAt = pendingRetry(sync.retryAt, now)
  return retryAt
    ? `Prochain essai possible ${retryTimeText(retryAt, now)}`
    : null
}

/** Whether some chains were read by the attempt that failed on others. */
function partialSync(sync: WalletSyncStatus): boolean {
  return (
    sync.failedAt !== null &&
    sync.syncedAt !== null &&
    new Date(sync.syncedAt).getTime() === new Date(sync.failedAt).getTime()
  )
}

/** The toast after "Synchroniser" when chains could not be read. */
export function syncFailedToast(
  sync: WalletSyncStatus,
  now: Date = new Date(),
): string {
  const chains = sync.failedChains.map((f) => CRYPTO_CHAIN_LABELS[f.chain])
  const what =
    chains.length > 0
      ? `Lecture impossible pour ${chains.join(', ')}`
      : 'Synchronisation impossible pour le moment'
  const retryAt = pendingRetry(sync.retryAt, now)
  const when = retryAt
    ? ` (nouvel essai possible ${retryTimeText(retryAt, now)})`
    : ''
  const kept =
    chains.length > 0 && partialSync(sync)
      ? 'leurs derniers avoirs connus sont conservés, les autres chaînes sont à jour.'
      : 'les derniers avoirs connus sont conservés.'
  return `${what}${when} : ${kept}`
}

/** Whether the latest sync attempt failed (the holdings shown are older). */
export function syncFailed(result: { sync: WalletSyncStatus | null }): boolean {
  const sync = result.sync
  if (!sync?.failedAt) return false
  return (
    sync.syncedAt === null ||
    new Date(sync.failedAt).getTime() >= new Date(sync.syncedAt).getTime()
  )
}
