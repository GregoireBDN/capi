import { z } from 'zod'
import { isMonth } from '@capi/shared/calendar'
import {
  ALL_MONTHS,
  compactSearch,
  SORTS,
  UNCATEGORIZED,
} from '@capi/shared/transaction-search'
import type {
  TransactionSort,
  TransactionsSearch,
} from '@capi/shared/transaction-search'

/**
 * Filters of the transactions page, kept in the URL search params so a
 * reload, the back button or a shared link restore them. Invalid values are
 * dropped rather than failing the page. What they mean is the phone app's
 * too: `@capi/shared/transaction-search`.
 */

const SEARCH_MAX = 200

/** The router parses `?q=123` as a number: read it back as text. */
const text = z
  .union([z.string(), z.number()])
  .transform((value) => String(value).trim().slice(0, SEARCH_MAX))
  .transform((value) => (value === '' ? undefined : value))

/** Only `true` is meaningful for the toggles; anything else is "off". */
const flag = z.literal(true).optional().catch(undefined)

const transactionsSearchSchema = z.object({
  month: z
    .string()
    .refine((value) => value === ALL_MONTHS || isMonth(value))
    .optional()
    .catch(undefined),
  account: z.guid().optional().catch(undefined),
  category: z
    .union([z.guid(), z.literal(UNCATEGORIZED)])
    .optional()
    .catch(undefined),
  kind: z.enum(['expense', 'income', 'transfer']).optional().catch(undefined),
  q: text.optional().catch(undefined),
  review: flag,
  oneOff: flag,
  sort: z
    .enum(SORTS as [TransactionSort, ...TransactionSort[]])
    .optional()
    .catch(undefined),
})

/** Router `validateSearch`: keeps the valid params, drops absent ones. */
export function parseTransactionsSearch(
  search: Record<string, unknown>,
): TransactionsSearch {
  return compactSearch(transactionsSearchSchema.parse(search))
}
