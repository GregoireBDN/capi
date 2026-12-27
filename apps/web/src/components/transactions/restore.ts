import { restoreRequests } from '@capi/shared/transaction-selection'
import {
  transactionsControllerBulkUpdate,
  transactionsControllerUpdate,
} from '#/api'
import type { TransactionDto } from '#/api/types.gen'

/**
 * Puts transactions back as they were (`restoreRequests` of
 * `@capi/shared/transaction-selection`), identical restores in one bulk
 * update. Resolves to false if any request failed.
 */
export async function restoreTransactions(
  previous: readonly TransactionDto[],
): Promise<boolean> {
  const results = await Promise.all(
    restoreRequests(previous).flatMap(
      ({ body, ids, oneByOne }): Promise<{ data?: unknown }>[] => {
        if (oneByOne) {
          return ids.map((id) =>
            transactionsControllerUpdate({
              path: { id },
              body,
              throwOnError: false,
            }),
          )
        }
        return [
          transactionsControllerBulkUpdate({
            body: { ...body, ids },
            throwOnError: false,
          }),
        ]
      },
    ),
  )
  return results.every((result) => result.data !== undefined)
}
