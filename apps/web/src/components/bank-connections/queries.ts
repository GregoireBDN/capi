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
import type { ConnectableBankDto } from '#/api'
import { MINUTE_MS } from '@capi/shared/durations'
import { ApiRequestError, unwrap } from '#/lib/queries'

export const bankKeys = {
  all: ['bank-connections'] as const,
  banks: ['connectable-banks'] as const,
}

export const bankConnectionsQuery = queryOptions({
  queryKey: bankKeys.all,
  queryFn: () => unwrap(bankConnectionsControllerList({ throwOnError: false })),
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

/** What to say when a bank, its provider or Capi does not answer. */
export function bankErrorMessage(error: unknown): string {
  const status = error instanceof ApiRequestError ? error.status : null
  switch (status) {
    case null:
      return 'Impossible de joindre le serveur. Réessayez.'
    case 401:
      return 'Votre session a expiré. Reconnectez-vous.'
    case 404:
      return 'Cette demande n’est plus valable. Recommencez.'
    case 409:
      return 'La banque n’accepte pas cette demande.'
    case 429:
      return 'Trop d’essais. Réessayez dans une minute.'
    case 502:
      return 'La banque a refusé. Réessayez plus tard.'
    case 503:
      return 'La banque ne répond pas. Réessayez plus tard.'
    default:
      return 'Une erreur est survenue. Réessayez.'
  }
}
