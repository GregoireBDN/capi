import { keepPreviousData, queryOptions } from '@tanstack/react-query'
import type { QueryClient } from '@tanstack/react-query'
import { budgetsControllerEnvelopes, transactionsControllerCreateManual, transactionsControllerList, transactionsControllerRemoveManual } from '#/api'
import type { CreateManualTransactionDto } from '#/api/types.gen'
import { unwrap } from '#/lib/queries'

export const envelopeKeys = {
  all: ['envelopes'] as const,
  month: (month: string | undefined, all = false) =>
    ['envelopes', month ?? 'current', ...(all ? ['all'] : [])] as const,
}

/**
 * Envelopes of `month`; without it, the current month (Europe/Paris,
 * decided by the API). `all`: every expense budget line, tracked or not
 * (#495, « Budgets suivis » on chosen categories).
 */
export function envelopesQuery(month?: string, { all = false } = {}) {
  return queryOptions({
    queryKey: envelopeKeys.month(month, all),
    queryFn: () =>
      unwrap(
        budgetsControllerEnvelopes({
          ...(month || all
            ? {
                query: { ...(month ? { month } : {}), ...(all ? { all } : {}) },
              }
            : {}),
          throwOnError: false,
        }),
      ),
    // Expenses are noted elsewhere too (other tab, phone): refetch on mount.
    staleTime: 0,
    // Switching month keeps the card in place until the new figures arrive.
    placeholderData: keepPreviousData,
  })
}

export function createManualExpense(body: CreateManualTransactionDto) {
  return unwrap(
    transactionsControllerCreateManual({ body, throwOnError: false }),
  )
}

export function deleteManualExpense(id: string) {
  return unwrap(
    transactionsControllerRemoveManual({ path: { id }, throwOnError: false }),
  )
}

/**
 * The meal-voucher card's payments of one day, as `{ id, cents }` (#298):
 * what the 25 € daily cap already counts. Under `transactions`, so every
 * manual change refetches it.
 */
export function voucherDayQuery(accountId: string, day: string) {
  return queryOptions({
    queryKey: ['transactions', 'voucher-day', accountId, day] as const,
    queryFn: async () => {
      const list = await unwrap(
        transactionsControllerList({
          query: {
            accountId,
            from: day,
            to: day,
            kind: 'expense',
            limit: 100,
          },
          throwOnError: false,
        }),
      )
      return list.items
        .filter((item) => item.amountCents < 0)
        .map((item) => ({ id: item.id, cents: -item.amountCents }))
    },
    staleTime: 0,
  })
}

/**
 * A manual expense counts in the envelopes, budgets, spending, dashboard,
 * transaction lists and account balances (a meal-voucher card's, #298):
 * refetch them all.
 */
export function afterManualExpenseChanged(queryClient: QueryClient) {
  return Promise.all(
    [
      envelopeKeys.all,
      ['accounts'],
      ['budgets'],
      ['dashboard'],
      ['transactions'],
      ['spending'],
      ['savings'],
      ['forecast'],
    ].map((queryKey) => queryClient.invalidateQueries({ queryKey })),
  )
}
