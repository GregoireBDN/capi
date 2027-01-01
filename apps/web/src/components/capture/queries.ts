import { queryOptions } from '@tanstack/react-query'
import type { QueryClient } from '@tanstack/react-query'
import {
  captureControllerCards,
  captureControllerConfirm,
  captureControllerForgetCard,
  captureControllerKeep,
  captureControllerMoveCard,
  captureControllerWays,
  categorizationRulesControllerApply,
  categorizationRulesControllerCreate,
  captureControllerInbox,
  transactionsControllerRemoveManual,
} from '#/api'
import { dashboardKeys } from '#/components/shared'
import { unwrap } from '#/lib/queries'

/** « Paiements notés » (#1017): the payments captured on the phone. */
const captureKeys = {
  inbox: ['capture', 'inbox'] as const,
  cards: ['capture', 'cards'] as const,
  ways: ['capture', 'ways'] as const,
}

export const captureInboxQuery = queryOptions({
  queryKey: captureKeys.inbox,
  queryFn: async () =>
    (await unwrap(captureControllerInbox({ throwOnError: false }))).lines,
  staleTime: 0,
})

/**
 * Files a captured line, in `categoryId` when given: it leaves the box. With
 * `accountId`, the line (and its card, #1018) goes to that account.
 */
export function confirmCapture(
  id: string,
  categoryId?: string,
  accountId?: string,
) {
  return unwrap(
    captureControllerConfirm({
      path: { id },
      body: {
        ...(categoryId ? { categoryId } : {}),
        ...(accountId ? { accountId } : {}),
      },
      throwOnError: false,
    }),
  )
}

/** « Garder » a payment maybe declined (#1865): never asked again. */
export function keepCapture(id: string) {
  return unwrap(captureControllerKeep({ path: { id }, throwOnError: false }))
}

/** The cards the Apple Pay shortcut named, with their account (#1018). */
export const captureCardsQuery = queryOptions({
  queryKey: captureKeys.cards,
  queryFn: async () =>
    (await unwrap(captureControllerCards({ throwOnError: false }))).cards,
})

/** The ways that already noted a payment (#1781): their ticks. */
export const captureWaysQuery = queryOptions({
  queryKey: captureKeys.ways,
  queryFn: async () =>
    (await unwrap(captureControllerWays({ throwOnError: false }))).sources,
})

/** A card onto another account: its waiting lines move with it. */
export function moveCard(id: string, accountId: string) {
  return unwrap(
    captureControllerMoveCard({
      path: { id },
      body: { accountId },
      throwOnError: false,
    }),
  )
}

/** Forgets a card: its next payment asks again. */
export function forgetCard(id: string) {
  return unwrap(
    captureControllerForgetCard({ path: { id }, throwOnError: false }),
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
    queryClient.invalidateQueries({ queryKey: captureKeys.cards }),
    queryClient.invalidateQueries({ queryKey: dashboardKeys.all }),
    queryClient.invalidateQueries({ queryKey: ['transactions'] }),
  ])
}
