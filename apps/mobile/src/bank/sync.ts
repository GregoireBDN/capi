import { readBanks } from '@capi/shared/bank-connection'
import { walletChanges } from '@capi/shared/sync-all'
import type { PlacementChange } from '@capi/shared/sync-all'
import {
  cryptoControllerPortfolio,
  cryptoControllerRefreshPortfolio,
} from '#/api'
import type { BankConnectionDto } from '#/api/types.gen'
import { dataOf } from '#/lib/queries'
import { bankApi } from './queries'

/**
 * Reads every wallet on its chains, then the prices (the Crypto page's
 * « Actualiser »), and says how far each wallet's value moved since its
 * last read.
 */
async function readWallets(): Promise<PlacementChange[]> {
  const before = await dataOf(cryptoControllerPortfolio<true>())
  const after = await dataOf(
    cryptoControllerRefreshPortfolio<true>({ query: { mode: 'force' } }),
  )
  return walletChanges(before.accounts, after.accounts)
}

/**
 * « Importer » (#1478): every bank that can be read, one after the other,
 * and the wallets on their chains beside them. `onRead` after each account,
 * and once for the wallets. A chain that fails never fails this: the Crypto
 * page tells it.
 */
export async function readEverything(
  banks: readonly BankConnectionDto[],
  wallets: boolean,
  onRead: () => void,
) {
  const chains = wallets
    ? readWallets()
        .catch((): PlacementChange[] => [])
        .finally(onRead)
    : Promise.resolve<PlacementChange[]>([])
  const [read, placements] = await Promise.all([
    readBanks(banks, bankApi, onRead),
    chains,
  ])
  return { ...read, placements }
}
