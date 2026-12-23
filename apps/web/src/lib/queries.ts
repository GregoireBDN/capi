import { queryOptions } from '@tanstack/react-query'
import { accountsControllerList, categoriesControllerList } from '#/api'
import type { AccountDto } from '#/api'
import { MINUTE_MS } from '@capi/shared/durations'

/**
 * TanStack Query plumbing shared by the pages that use it (import,
 * transactions): result unwrapping and the reference data queries.
 */

/** Error raised from a generated-client result, keeping the HTTP status. */
export class ApiRequestError extends Error {
  constructor(
    /** HTTP status, or null when the request never got a response. */
    readonly status: number | null,
    /** The API's `message` (English, for logs/mapping only — never shown). */
    readonly apiMessage: string | null,
  ) {
    super(apiMessage ?? `HTTP ${status ?? 'network error'}`)
    this.name = 'ApiRequestError'
  }
}

interface ClientResult<T> {
  data?: T
  error?: unknown
  response?: Response
}

/** Nest error bodies carry `message` as a string or a list of strings. */
function apiMessageOf(error: unknown): string | null {
  if (error && typeof error === 'object' && 'message' in error) {
    const message = error.message
    if (typeof message === 'string') return message
    if (Array.isArray(message)) return message.join('; ')
  }
  return null
}

/**
 * Turns a `throwOnError: false` result into data or an `ApiRequestError`, for
 * TanStack Query functions and mutations.
 */
export async function unwrap<T>(call: Promise<ClientResult<T>>): Promise<T> {
  const result = await call
  if (result.error !== undefined || !result.response?.ok) {
    throw new ApiRequestError(
      result.response?.status ?? null,
      apiMessageOf(result.error),
    )
  }
  return result.data as T
}

/** Keys of the reference data queries. */
export const referenceKeys = {
  accounts: ['accounts'] as const,
  categories: ['categories'] as const,
}

export const accountsQuery = queryOptions({
  queryKey: referenceKeys.accounts,
  queryFn: () => unwrap(accountsControllerList({ throwOnError: false })),
})

export const categoriesQuery = queryOptions({
  queryKey: referenceKeys.categories,
  queryFn: () => unwrap(categoriesControllerList({ throwOnError: false })),
  staleTime: 5 * MINUTE_MS,
})

/**
 * Accounts with transactions: checking and savings (bank exports), the
 * meal-voucher card (entered by hand, #298) and gift cards (#941).
 */
export function isTransactional(account: AccountDto): boolean {
  return (
    isBankAccount(account) ||
    account.type === 'meal_voucher' ||
    account.type === 'gift_card'
  )
}

/** Checking and savings accounts. */
export function isBankAccount(account: AccountDto): boolean {
  return account.type === 'checking' || account.type === 'savings'
}

/**
 * A bank account fed by bank exports: not one followed by its balance alone
 * (« Solde seul », #775). Only these take an import and a forecast.
 */
export function isImportedAccount(account: AccountDto): boolean {
  return isBankAccount(account) && !account.balanceOnly
}
