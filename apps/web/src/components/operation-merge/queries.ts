import { queryOptions } from '@tanstack/react-query'
import {
  transactionMergeControllerCandidates,
  transactionMergeControllerMerge,
  transactionMergeControllerPreview,
} from '#/api'
import type { MergeTransactionDto } from '#/api/types.gen'
import { ApiRequestError, unwrap } from '#/lib/queries'
import { mergeFailure } from '@capi/shared/transaction-merge'

/** The planned `id` and the bank's rows it may be, none most of the time. */
export const mergeCandidatesQuery = (id: string) =>
  queryOptions({
    queryKey: ['transactions', 'merge', id] as const,
    queryFn: () =>
      unwrap(
        transactionMergeControllerCandidates({
          path: { id },
          throwOnError: false,
        }),
      ),
    staleTime: 0,
  })

/** What the bank's row `bankId` would take from the planned `id`. */
export const mergePreviewQuery = (id: string, bankId: string) =>
  queryOptions({
    queryKey: ['transactions', 'merge', id, bankId] as const,
    queryFn: () =>
      unwrap(
        transactionMergeControllerPreview({
          path: { id, transactionId: bankId },
          throwOnError: false,
        }),
      ),
    // Either row may have changed since: read again each time it shows.
    staleTime: 0,
    gcTime: 0,
  })

export const mergeOperations = (id: string, body: MergeTransactionDto) =>
  unwrap(
    transactionMergeControllerMerge({
      path: { id },
      body,
      throwOnError: false,
    }),
  )

export const mergeErrorMessage = (error: unknown) =>
  mergeFailure(error instanceof ApiRequestError ? error.status : null)
