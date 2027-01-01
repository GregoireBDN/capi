import { queryOptions } from '@tanstack/react-query'
import {
  transactionMergeControllerCandidates,
  transactionMergeControllerMerge,
  transactionMergeControllerPreview,
} from '#/api'
import type { MergeTransactionDto } from '#/api/types.gen'
import { mergeFailure } from '@capi/shared/transaction-merge'
import { dataOf } from '#/lib/queries'
import { ApiError } from '#/lib/session-fetch'

/** The planned `id` and the bank's rows it may be, none most of the time. */
export const mergeCandidatesQuery = (id: string) =>
  queryOptions({
    queryKey: ['transactions', 'merge', id] as const,
    queryFn: () =>
      dataOf(transactionMergeControllerCandidates<true>({ path: { id } })),
    staleTime: 0,
  })

/** What the bank's row `bankId` would take from the planned `id`. */
export const mergePreviewQuery = (id: string, bankId: string) =>
  queryOptions({
    queryKey: ['transactions', 'merge', id, bankId] as const,
    queryFn: () =>
      dataOf(
        transactionMergeControllerPreview<true>({
          path: { id, transactionId: bankId },
        }),
      ),
    // Either row may have changed since: read again each time it shows.
    staleTime: 0,
    gcTime: 0,
  })

export const mergeOperations = (id: string, body: MergeTransactionDto) =>
  dataOf(transactionMergeControllerMerge<true>({ path: { id }, body }))

export const mergeErrorMessage = (error: unknown) =>
  mergeFailure(error instanceof ApiError ? error.status : null)
