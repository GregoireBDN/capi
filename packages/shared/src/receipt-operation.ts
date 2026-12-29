/**
 * Finding the operation a receipt goes with (#1640; the owner, 2026-12-29:
 * « juste avec le libellé c'est chaud »): the one of the same amount first,
 * then a search by name or by amount.
 */

import { addDays } from './days'
import { ALL_MONTHS, toFilters } from './transaction-search'
import type { TransactionFilters } from './transaction-search'

/** What a receipt or an invoice prints. */
export interface PrintedReceipt {
  amountCents: number
  /** `YYYY-MM-DD`, when one is read. */
  day: string | null
}

/** A deposit is paid before the invoice, a term after it. */
const DAYS_BEFORE = 31
const DAYS_AFTER = 62

/** The operations that may have paid it: same amount, around its day. */
export function samePayment(receipt: PrintedReceipt): TransactionFilters {
  const { amountCents, day } = receipt
  return {
    minAmountCents: amountCents,
    maxAmountCents: amountCents,
    ...(day && {
      from: addDays(day, -DAYS_BEFORE),
      to: addDays(day, DAYS_AFTER),
    }),
  }
}

const NUMBER = /^(\d{1,9})(?:[.,](\d{0,2}))?€?$/

/**
 * What is typed in the search: an amount as far as it is typed (« 42 » is
 * 42,00 to 42,99, « 42,5 » is 42,50 to 42,59), else a name.
 */
export function typedSearch(text: string): TransactionFilters {
  const typed = text.trim()
  const amount = NUMBER.exec(typed.replace(/[\s−-]/g, ''))
  if (!amount) return typed ? { q: typed } : {}
  const [, euros = '', cents = ''] = amount
  return {
    minAmountCents: Number(euros + cents.padEnd(2, '0')),
    maxAmountCents: Number(euros + cents.padEnd(2, '9')),
  }
}

/** What narrows the operations, besides what is typed. */
export interface Narrowed {
  month?: string
  category?: string
  account?: string
}

/** Whether something is searched: the same amount is then no longer first. */
export const isSearching = (typed: string, narrowed: Narrowed): boolean =>
  typed.trim() !== '' || Object.values(narrowed).some(Boolean)

/** The expenses listed: those searched, over every date until « Mois ». */
export function operationFilters(
  typed: string,
  { month, category, account }: Narrowed,
): TransactionFilters {
  return {
    ...toFilters({
      month: month || ALL_MONTHS,
      kind: 'expense',
      ...(category && { category }),
      ...(account && { account }),
    }),
    ...typedSearch(typed),
  }
}
