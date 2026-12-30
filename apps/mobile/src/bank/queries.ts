import { bankErrorMessage } from '@capi/shared/bank-connection'
import type { BankApi } from '@capi/shared/bank-connection'
import { MINUTE_MS } from '@capi/shared/durations'
import { queryOptions } from '@tanstack/react-query'
import { Platform } from 'react-native'
import {
  bankConnectionsControllerBanks,
  bankConnectionsControllerEnd,
  bankConnectionsControllerFeed,
  bankConnectionsControllerFinish,
  bankConnectionsControllerList,
  bankConnectionsControllerRenew,
  bankConnectionsControllerStart,
  bankSyncControllerSync,
} from '#/api'
import type {
  BankConnectionsDto,
  ConnectableBankDto,
  ImportDetailDto,
} from '#/api/types.gen'
import { lookingAtExample } from '#/lib/example'
import { dataOf, queryClient, refreshAll } from '#/lib/queries'
import { refusal } from '#/lib/refusal'

const CONNECTIONS = ['bank-connections'] as const

/** The banks connected and the accounts they feed. */
export const bankConnectionsQuery = queryOptions({
  queryKey: CONNECTIONS,
  // No bank is linked to the example account (#1538).
  queryFn: (): Promise<BankConnectionsDto> =>
    lookingAtExample()
      ? Promise.resolve({ available: false, connections: [] })
      : dataOf(bankConnectionsControllerList<true>()),
})

/** The banks the provider reaches: asked when the list is opened only. */
export const banksQuery = queryOptions({
  queryKey: ['connectable-banks'],
  queryFn: () => dataOf(bankConnectionsControllerBanks<true>()),
  staleTime: 10 * MINUTE_MS,
  retry: false,
})

/**
 * The bank's answer comes back to the app; a browser build has no app to
 * come back to, and reads it at the web page's address.
 */
const returnTo = Platform.OS === 'web' ? 'web' : 'app'

export const startConsent = (bank: ConnectableBankDto) =>
  dataOf(
    bankConnectionsControllerStart<true>({
      body: {
        provider: bank.provider,
        bankName: bank.name,
        bankCountry: bank.country,
        returnTo,
      },
    }),
  )

export const renewConsent = (id: string) =>
  dataOf(
    bankConnectionsControllerRenew<true>({ path: { id }, body: { returnTo } }),
  )

export const finishConsent = (body: { state: string; code: string }) =>
  dataOf(bankConnectionsControllerFinish<true>({ body }))

export const endConnection = (id: string) =>
  dataOf(bankConnectionsControllerEnd<true>({ path: { id } }))

function setFeed(path: {
  id: string
  connectedAccountId: string
  accountId: string | null
}) {
  const { accountId, ...ids } = path
  return dataOf(
    bankConnectionsControllerFeed<true>({ path: ids, body: { accountId } }),
  )
}

/** The account a bank account feeds, then the page reads the banks again. */
export async function saveFeed(path: Parameters<typeof setFeed>[0]) {
  try {
    await setFeed(path)
  } finally {
    await bankChanged()
  }
}

/** What reading a bank calls (`readBank` of `@capi/shared`). */
export const bankApi: BankApi<ImportDetailDto> = {
  setFeed,
  readAccount: (path) => dataOf(bankSyncControllerSync<true>({ path })),
  statusOf: (error) => refusal(error)?.status ?? null,
}

/** What to say when a bank, its provider or Capi does not answer. */
export const bankError = (error: unknown): string =>
  bankErrorMessage(bankApi.statusOf(error))

/** A consent or a feed changed: the banks are read again. */
export const bankChanged = () =>
  queryClient.invalidateQueries({ queryKey: CONNECTIONS })

/** Banks were read: their days, the imports and what they may move. */
export const banksRead = () =>
  Promise.all([
    bankChanged(),
    queryClient.invalidateQueries({ queryKey: ['imports'] }),
    refreshAll(),
  ])
