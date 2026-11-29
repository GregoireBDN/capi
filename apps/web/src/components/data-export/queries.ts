import { queryOptions } from '@tanstack/react-query'
import { dataExportControllerSummary } from '#/api'
import { unwrap } from '#/lib/queries'

/** What the archive of « Mes données » will hold (#548). */
export const dataExportSummaryQuery = queryOptions({
  queryKey: ['data-export', 'summary'] as const,
  queryFn: () => unwrap(dataExportControllerSummary({ throwOnError: false })),
})
