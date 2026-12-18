import { queryOptions } from '@tanstack/react-query'
import type { QueryClient } from '@tanstack/react-query'
import {
  captureControllerConfirm,
  categorizationRulesControllerApply,
  categorizationRulesControllerCreate,
  captureControllerInbox,
  transactionsControllerRemoveManual,
} from '#/api'
import { dashboardKeys } from '#/components/shared'
import { unwrap } from '#/lib/queries'

/** « À confirmer » (#1017): the payments captured on the phone. */
export const captureKeys = {
  inbox: ['capture', 'inbox'] as const,
}

export const captureInboxQuery = queryOptions({
  queryKey: captureKeys.inbox,
  queryFn: async () =>
    (await unwrap(captureControllerInbox({ throwOnError: false }))).lines,
  staleTime: 0,
})

/** Files a captured line, in `categoryId` when given: it leaves the box. */
export function confirmCapture(id: string, categoryId?: string) {
  return unwrap(
    captureControllerConfirm({
      path: { id },
      body: categoryId ? { categoryId } : {},
      throwOnError: false,
    }),
  )
}

/**
 * « Toujours »: a rule files this merchant in this category from now on
 * (case and accents ignored, `contains`), applied at once to the rows
 * waiting for review.
 */
export async function fileAlways(merchant: string, categoryId: string) {
  await unwrap(
    categorizationRulesControllerCreate({
      body: { labelPattern: merchant, matchType: 'contains', categoryId },
      throwOnError: false,
    }),
  )
  await unwrap(categorizationRulesControllerApply({ throwOnError: false }))
}

/** A wrong line: deleted like any transaction entered by hand. */
export function deleteCapture(id: string) {
  return unwrap(
    transactionsControllerRemoveManual({ path: { id }, throwOnError: false }),
  )
}

/**
 * After a line is filed or deleted: the box, « À faire » (its count on
 * Menu) and every list or figure the transaction counts in.
 */
export function refreshAfterCapture(queryClient: QueryClient) {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: captureKeys.inbox }),
    queryClient.invalidateQueries({ queryKey: dashboardKeys.all }),
    queryClient.invalidateQueries({ queryKey: ['transactions'] }),
  ])
}
