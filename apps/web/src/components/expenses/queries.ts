import { queryOptions } from '@tanstack/react-query'
import type { QueryClient } from '@tanstack/react-query'
import {
  transactionsControllerCreateManual,
  transactionsControllerList,
  transactionsControllerRemoveManual,
} from '#/api'
import type { CreateManualTransactionDto } from '#/api/types.gen'
import { envelopeKeys } from '#/components/budget'
import { SECOND_MS } from '@capi/shared/durations'
import { unwrap } from '#/lib/queries'

/** Some networks (a VPN down, iOS) hold a request instead of failing it. */
const CREATE_TIMEOUT_MS = 10 * SECOND_MS

export function createManualExpense(body: CreateManualTransactionDto) {
  return unwrap(
    transactionsControllerCreateManual({
      body,
      throwOnError: false,
      // Only an addition with a key can be sent again after giving up.
      signal: body.key ? AbortSignal.timeout(CREATE_TIMEOUT_MS) : undefined,
    }),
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
