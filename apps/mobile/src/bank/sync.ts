import { readBanks } from '@capi/shared/bank-connection'
import { createDayRead } from '@capi/shared/day-read'
import { walletChanges } from '@capi/shared/sync-all'
import type { PlacementChange } from '@capi/shared/sync-all'
import { useSyncExternalStore } from 'react'
import { importsQuery } from '#/accounts/queries'
import {
  cryptoControllerPortfolio,
  cryptoControllerRefreshPortfolio,
} from '#/api'
import type { BankConnectionDto } from '#/api/types.gen'
import { keepSyncedAt, syncedAt } from '#/lib/device'
import { accountsQuery, dataOf, queryClient } from '#/lib/queries'
import { bankApi, bankConnectionsQuery, banksRead } from './queries'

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

/** The read of the day (#1831): it goes on when the home screen is left. */
export const dayRead = createDayRead<BankConnectionDto>({
  connected: async () => {
    const fresh = { staleTime: 0 }
    const [{ connections }, imports, accounts] = await Promise.all([
      queryClient.fetchQuery({ ...bankConnectionsQuery, ...fresh }),
      queryClient.fetchQuery({ ...importsQuery, ...fresh }),
      queryClient.fetchQuery({ ...accountsQuery, ...fresh }),
    ])
    return { banks: connections, imports, accounts }
  },
  readBanks: (banks, onRead) => readBanks(banks, bankApi, onRead),
  readWallets,
  lastAt: syncedAt,
  keepAt: keepSyncedAt,
  changed: banksRead,
})

export const useDayRead = () =>
  useSyncExternalStore(dayRead.subscribe, dayRead.get)
