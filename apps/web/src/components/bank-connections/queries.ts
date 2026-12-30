import { queryOptions } from '@tanstack/react-query'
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
import type { BankConnectionsDto, ConnectableBankDto } from '#/api'
import { bankErrorMessage as bankErrorText } from '@capi/shared/bank-connection'
import { MINUTE_MS } from '@capi/shared/durations'
import { lookingAtExample } from '#/lib/example'
import { ApiRequestError, unwrap } from '#/lib/queries'

export const bankKeys = {
  all: ['bank-connections'] as const,
  banks: ['connectable-banks'] as const,
}

export const bankConnectionsQuery = queryOptions({
  queryKey: bankKeys.all,
  // No bank is linked to the example account (#1538).
  queryFn: (): Promise<BankConnectionsDto> =>
    lookingAtExample()
      ? Promise.resolve({ available: false, connections: [] })
      : unwrap(bankConnectionsControllerList({ throwOnError: false })),
})

/** The banks the provider reaches: asked when the list is opened only. */
export const banksQuery = queryOptions({
  queryKey: bankKeys.banks,
  queryFn: () =>
    unwrap(bankConnectionsControllerBanks({ throwOnError: false })),
  staleTime: 10 * MINUTE_MS,
  retry: false,
})

export function startConsent(bank: ConnectableBankDto) {
  return unwrap(
    bankConnectionsControllerStart({
      body: {
        provider: bank.provider,
        bankName: bank.name,
        bankCountry: bank.country,
      },
      throwOnError: false,
    }),
  )
}

export function renewConsent(id: string) {
  return unwrap(
    bankConnectionsControllerRenew({ path: { id }, throwOnError: false }),
  )
}

export function finishConsent(body: { state: string; code: string }) {
  return unwrap(bankConnectionsControllerFinish({ body, throwOnError: false }))
}

export function endConnection(id: string) {
  return unwrap(
    bankConnectionsControllerEnd({ path: { id }, throwOnError: false }),
  )
}

export function setFeed(path: {
  id: string
  connectedAccountId: string
  accountId: string | null
}) {
  const { accountId, ...ids } = path
  return unwrap(
    bankConnectionsControllerFeed({
      path: ids,
      body: { accountId },
      throwOnError: false,
    }),
  )
}

export function readAccount(path: { id: string; connectedAccountId: string }) {
  return unwrap(bankSyncControllerSync({ path, throwOnError: false }))
}

/** The HTTP status of a failed call; null when nothing answered. */
export const statusOf = (error: unknown): number | null =>
  error instanceof ApiRequestError ? error.status : null

/** What to say when a bank, its provider or Capi does not answer. */
export const bankErrorMessage = (error: unknown): string =>
  bankErrorText(statusOf(error))
