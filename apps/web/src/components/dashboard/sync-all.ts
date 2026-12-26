import {
  cryptoControllerPortfolio,
  cryptoControllerRefreshPortfolio,
} from '#/api'
import type { AccountDto, ImportSummaryDto } from '#/api'
import type { PlacementChange } from '#/components/import'
import { unwrap } from '#/lib/queries'
import { currentDay } from '@capi/shared/calendar'
import { MINUTE_MS } from '@capi/shared/durations'

/** When « Importer » last read everything, on this device. */
const KEY = 'capi.sync-all.at'

/** How long the key stays away after a read that went well. */
const QUIET_MS = 60 * MINUTE_MS

/** When everything was last read on this device; 0 when never. */
function rememberedAt(): number {
  try {
    return Number(window.localStorage.getItem(KEY)) || 0
  } catch {
    // No storage (private mode): never, so the key simply stays.
    return 0
  }
}

/** Whether everything was read less than an hour ago, on this device. */
export function readLately(now: number = Date.now()): boolean {
  const at = rememberedAt()
  return at > 0 && now - at < QUIET_MS
}

export function rememberRead(now: number = Date.now()) {
  try {
    window.localStorage.setItem(KEY, String(now))
  } catch {
    // Nothing to remember it in.
  }
}

/** A crypto account read from its public keys (a Ledger), still open. */
export const isWallet = (account: AccountDto) =>
  account.cryptoSource === 'wallet' && !account.archivedAt

/**
 * The day of the last import, `YYYY-MM-DD` in Europe/Paris: the latest of a
 * bank's read, a wallet's and this device's last « Importer »; null when
 * nothing was ever read.
 */
export function lastImportDay(
  imports: readonly Pick<ImportSummaryDto, 'source' | 'createdAt'>[],
  accounts: readonly AccountDto[],
): string | null {
  const times = [
    rememberedAt(),
    ...imports
      .filter(({ source }) => source === 'bank_connection')
      .map(({ createdAt }) => Date.parse(createdAt)),
    ...accounts
      .filter(isWallet)
      .map(({ cryptoSyncedAt }) => Date.parse(cryptoSyncedAt ?? '')),
  ].filter((time) => time > 0)
  return times.length > 0 ? currentDay(new Date(Math.max(...times))) : null
}

/**
 * Reads every wallet on its chains, then the prices (the Crypto page's
 * « Actualiser »), and says how far each wallet's value moved since its
 * last read. Asked here and not through `components/crypto`, which reads
 * the dashboard's history: the two folders would import each other.
 */
export async function readWallets(): Promise<PlacementChange[]> {
  const before = await unwrap(cryptoControllerPortfolio({ throwOnError: false }))
  const after = await unwrap(
    cryptoControllerRefreshPortfolio({
      query: { mode: 'force' },
      throwOnError: false,
    }),
  )
  const was = new Map(
    before.accounts.map(({ accountId, valueCents }) => [accountId, valueCents]),
  )
  return after.accounts
    .filter(({ source }) => source === 'wallet')
    .map(({ accountId, name, valueCents }) => ({
      name,
      valueCents,
      deltaCents: valueCents - (was.get(accountId) ?? valueCents),
    }))
}
