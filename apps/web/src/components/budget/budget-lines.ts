import { keepPreviousData, queryOptions } from '@tanstack/react-query'
import { budgetsControllerEnvelopes } from '#/api'
import { unwrap } from '#/lib/queries'

/** Budget lines of a month as the API calls them: « envelopes ». */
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
