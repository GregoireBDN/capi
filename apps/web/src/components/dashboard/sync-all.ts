import { createDayRead, NO_READ } from '@capi/shared/day-read'
import type { DayReadApi } from '@capi/shared/day-read'
import { walletChanges } from '@capi/shared/sync-all'
import type { PlacementChange } from '@capi/shared/sync-all'
import { useQueryClient } from '@tanstack/react-query'
import type { QueryClient } from '@tanstack/react-query'
import { useSyncExternalStore } from 'react'
import {
  cryptoControllerPortfolio,
  cryptoControllerRefreshPortfolio,
} from '#/api'
import type { BankConnectionDto } from '#/api'
import { bankConnectionsQuery, readBanks } from '#/components/bank-connections'
import { importsQuery } from '#/components/import'
import { accountsQuery, unwrap } from '#/lib/queries'

/** When this device last read everything by itself (#1831). */
const KEY = 'capi.sync-all.at'

function lastAt(): number {
  try {
    return Number(window.localStorage.getItem(KEY)) || 0
  } catch {
    // No storage (private mode): never.
    return 0
  }
}

function keepAt(at: number) {
  try {
    window.localStorage.setItem(KEY, String(at))
  } catch {
    // Nothing to remember it in: this tab does.
  }
}

/**
 * Reads every wallet on its chains, then the prices (the Crypto page's
 * « Actualiser »), and says how far each wallet's value moved since its
 * last read. Asked here and not through `components/crypto`, which reads
 * the dashboard's history: the two folders would import each other.
 */
async function readWallets(): Promise<PlacementChange[]> {
  const before = await unwrap(
    cryptoControllerPortfolio({ throwOnError: false }),
  )
  const after = await unwrap(
    cryptoControllerRefreshPortfolio({
      query: { mode: 'force' },
      throwOnError: false,
    }),
  )
  return walletChanges(before.accounts, after.accounts)
}

const dayReadApi = (
  queryClient: QueryClient,
): DayReadApi<BankConnectionDto> => ({
  connected: async () => {
    const fresh = { staleTime: 0 }
    const [{ connections }, imports, accounts] = await Promise.all([
      queryClient.fetchQuery({ ...bankConnectionsQuery, ...fresh }),
      queryClient.fetchQuery({ ...importsQuery, ...fresh }),
      queryClient.fetchQuery({ ...accountsQuery, ...fresh }),
    ])
    return { banks: connections, imports, accounts }
  },
  readBanks,
  readWallets,
  lastAt,
  keepAt,
  // Balances, values and what is to do may all have moved.
  changed: () => queryClient.invalidateQueries(),
})

type DayRead = ReturnType<typeof createDayRead<BankConnectionDto>>
const reads = new WeakMap<QueryClient, DayRead>()

/** The read of the day of this tab: it goes on when the dashboard is left. */
export function useDayRead() {
  const queryClient = useQueryClient()
  let day = reads.get(queryClient)
  if (!day) {
    day = createDayRead(dayReadApi(queryClient))
    reads.set(queryClient, day)
  }
  const state = useSyncExternalStore(day.subscribe, day.get, () => NO_READ)
  return { day, state }
}
