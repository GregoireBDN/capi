import { useSyncExternalStore } from 'react'
import { isMonth } from '@capi/shared/calendar'
import {
  ALL_MONTHS,
  compactSearch,
  SORTS,
} from '@capi/shared/transaction-search'
import type {
  TransactionSort,
  TransactionsSearch,
} from '@capi/shared/transaction-search'
import { TRANSACTION_KINDS } from '@capi/shared/transaction-labels'
import type { TransactionKind } from '@capi/shared/transaction-labels'

/**
 * What Opérations lists now: read by the page and by its « Filtres » panel,
 * which is another route. Kept while the app runs, like the web's address.
 */
let search: TransactionsSearch = {}
const listeners = new Set<() => void>()

export function setSearch(next: TransactionsSearch) {
  search = compactSearch(next)
  listeners.forEach((listener) => listener())
}

export const useSearch = () =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => search,
    () => search,
  )

type Params = Record<string, string | string[] | undefined>

const SEARCH_MAX = 200
const one = (value: string | string[] | undefined) =>
  typeof value === 'string' && value !== '' ? value : undefined
const among = <T extends string>(
  value: string | undefined,
  known: readonly T[],
): T | undefined => known.find((own) => own === value)

/**
 * The search an address asks for, the web app's own params
 * (`/transactions?review=true&month=all`); null when it asks for none.
 * What is not valid is dropped.
 */
export function searchOfParams(params: Params): TransactionsSearch | null {
  const month = one(params.month)
  const asked = compactSearch({
    month:
      month && (month === ALL_MONTHS || isMonth(month)) ? month : undefined,
    account: one(params.account),
    category: one(params.category),
    kind: among<TransactionKind>(one(params.kind), TRANSACTION_KINDS),
    q: one(params.q)?.trim().slice(0, SEARCH_MAX) || undefined,
    review: one(params.review) === 'true' ? true : undefined,
    oneOff: one(params.oneOff) === 'true' ? true : undefined,
    sort: among<TransactionSort>(one(params.sort), SORTS),
  })
  return Object.keys(asked).length > 0 ? asked : null
}
