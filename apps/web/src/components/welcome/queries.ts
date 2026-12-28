import { queryOptions } from '@tanstack/react-query'
import { welcomeControllerSummary } from '#/api'
import { unwrap } from '#/lib/queries'

/**
 * `GET /api/welcome/summary` (#1535): « Ton mois » and what Capi found. Read
 * once the import is confirmed, which already ran the detection of what
 * comes back each month.
 */
export const welcomeSummaryQuery = queryOptions({
  queryKey: ['welcome', 'summary'] as const,
  queryFn: () => unwrap(welcomeControllerSummary({ throwOnError: false })),
})
