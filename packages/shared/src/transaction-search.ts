import { currentMonth } from './calendar'
import { KIND_GROUP_LABELS } from './transaction-labels'
import type { TransactionKind } from './transaction-labels'

/**
 * What the Opérations page lists: its month, its filters and its order.
 * Every field is optional: an absent field is the default (the current
 * month, everything, newest first).
 */

/** `month` value that lifts the month restriction. */
export const ALL_MONTHS = 'all'

/**
 * « À revoir » (#322): the transactions to review, every date (the queue is
 * not monthly). Where the navigation's badge, the dashboard and imports lead.
 */
export const REVIEW_SEARCH = { review: true, month: ALL_MONTHS } as const

/** `category` value for transactions without a category. */
export const UNCATEGORIZED = 'none'

/** The API's `TransactionSort`. */
export type TransactionSort =
  | 'date_desc'
  | 'date_asc'
  | 'amount_asc'
  | 'amount_desc'

export const SORTS: readonly TransactionSort[] = [
  'date_desc',
  'date_asc',
  'amount_asc',
  'amount_desc',
]
export const SORT_LABELS: Record<TransactionSort, string> = {
  date_desc: 'Plus récentes',
  date_asc: 'Plus anciennes',
  // Signed amounts: ascending puts the biggest debits first.
  amount_asc: 'Débits d’abord',
  amount_desc: 'Crédits d’abord',
}

/**
 * What « Type » lists: a kind, or the refunds (#1834), which are no kind of
 * their own: money in deducted from a spending.
 */
export type KindFilter = TransactionKind | 'refund'

export const KIND_FILTERS: readonly KindFilter[] = [
  'expense',
  'income',
  'refund',
  'transfer',
]
export const KIND_FILTER_LABELS: Record<KindFilter, string> = {
  ...KIND_GROUP_LABELS,
  refund: 'Remboursements',
}

export interface TransactionsSearch {
  /** A month (`YYYY-MM`) or `ALL_MONTHS`. */
  month?: string
  account?: string
  /** A category's id or `UNCATEGORIZED`. */
  category?: string
  kind?: KindFilter
  q?: string
  /** Only `true` means something for the toggles. */
  review?: true
  oneOff?: true
  sort?: TransactionSort
}

/** The search without its `undefined` fields (cleaner addresses and keys). */
export function compactSearch(search: TransactionsSearch): TransactionsSearch {
  const entries = Object.entries(search as Record<string, unknown>)
  return Object.fromEntries(entries.filter(([, value]) => value !== undefined))
}

/** Filters sent to `GET /transactions` and `/transactions/summary`. */
export interface TransactionFilters {
  month?: string
  accountId?: string
  categoryId?: string
  uncategorized?: boolean
  kind?: TransactionKind
  refund?: boolean
  q?: string
  needsReview?: boolean
  isOneOff?: boolean
  /** Days, instead of a month. */
  from?: string
  to?: string
  /** Bounds on the amount in cents, its sign ignored. */
  minAmountCents?: number
  maxAmountCents?: number
}

/** The API filters a search stands for (`month` defaults to `today`'s). */
export function toFilters(
  search: TransactionsSearch,
  today: string = currentMonth(),
): TransactionFilters {
  const filters: TransactionFilters = {}
  if (search.month !== ALL_MONTHS) filters.month = search.month ?? today
  if (search.account) filters.accountId = search.account
  if (search.category === UNCATEGORIZED) filters.uncategorized = true
  else if (search.category) filters.categoryId = search.category
  if (search.kind === 'refund') filters.refund = true
  else if (search.kind) filters.kind = search.kind
  if (search.q) filters.q = search.q
  if (search.review) filters.needsReview = true
  if (search.oneOff) filters.isOneOff = true
  return filters
}

/** Filters set besides the month and the sort (for "Réinitialiser"). */
export function activeFilterCount(search: TransactionsSearch): number {
  return [
    search.account,
    search.category,
    search.kind,
    search.q,
    search.review,
    search.oneOff,
  ].filter((value) => value !== undefined).length
}

/** True when the search differs from the defaults in any way. */
export function isDefaultSearch(search: TransactionsSearch): boolean {
  return Object.keys(compactSearch(search)).length === 0
}

/** Filters set besides the search, the month, the sort and « À revoir ». */
export function chipFilterCount(search: TransactionsSearch): number {
  return [search.account, search.category, search.kind, search.oneOff].filter(
    // An empty value (`?account=`) is no filter.
    (value) => value !== undefined && (value as unknown) !== '',
  ).length
}
