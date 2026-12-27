import {
  cryptoControllerPortfolio,
  cryptoControllerRefreshPortfolio,
} from '#/api'
import { unwrap } from '#/lib/queries'
import { readLately as readWithinTheHour, walletChanges } from '@capi/shared/sync-all'
import type { PlacementChange } from '@capi/shared/sync-all'

/** When « Importer » last read everything, on this device. */
const KEY = 'capi.sync-all.at'

/** When everything was last read on this device; 0 when never. */
export function rememberedAt(): number {
  try {
    return Number(window.localStorage.getItem(KEY)) || 0
  } catch {
    // No storage (private mode): never, so the key simply stays.
    return 0
  }
}

/** Whether everything was read less than an hour ago, on this device. */
export const readLately = (now: number = Date.now()): boolean =>
  readWithinTheHour(rememberedAt(), now)

export function rememberRead(now: number = Date.now()) {
  try {
    window.localStorage.setItem(KEY, String(now))
  } catch {
    // Nothing to remember it in.
  }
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
  return walletChanges(before.accounts, after.accounts)
}
