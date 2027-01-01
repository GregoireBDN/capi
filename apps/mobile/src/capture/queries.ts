import { queryOptions } from '@tanstack/react-query'
import {
  captureControllerCards,
  captureControllerConfirm,
  captureControllerForgetCard,
  captureControllerInbox,
  captureControllerKeep,
  captureControllerMoveCard,
  captureControllerWays,
  categorizationRulesControllerApply,
  categorizationRulesControllerCreate,
} from '#/api'
import { dataOf, queryClient, refreshAll, removeExpense } from '#/lib/queries'

const INBOX = ['capture', 'inbox']
const CARDS = ['capture', 'cards']

/** « Paiements notés » (#1017): the payments captured on the phone, oldest first. */
export const captureInboxQuery = queryOptions({
  queryKey: INBOX,
  queryFn: async () => (await captureControllerInbox<true>()).data.lines,
  staleTime: 0,
})

/** The box, then every list and figure the payment counts in. */
const refresh = () =>
  Promise.all([
    queryClient.invalidateQueries({ queryKey: INBOX }),
    queryClient.invalidateQueries({ queryKey: CARDS }),
    refreshAll(),
  ])

/** The cards the Apple Pay shortcut named, with their account (#1018). */
export const captureCardsQuery = queryOptions({
  queryKey: CARDS,
  queryFn: async () => (await dataOf(captureControllerCards<true>())).cards,
  staleTime: 0,
})

/** The ways that already noted a payment (#1781): their ticks. */
export const captureWaysQuery = queryOptions({
  queryKey: ['capture', 'ways'],
  queryFn: async () => (await dataOf(captureControllerWays<true>())).sources,
  staleTime: 0,
})

/** A card onto another account: its waiting lines move with it. */
export async function moveCard(id: string, accountId: string) {
  await captureControllerMoveCard<true>({ path: { id }, body: { accountId } })
  await refresh()
}

/** Forgets a card: its next payment asks again. */
export async function forgetCard(id: string) {
  await captureControllerForgetCard<true>({ path: { id } })
  await refresh()
}

/** What « Valider » sends. */
export interface Filing {
  id: string
  merchant: string
  categoryId: string
  /** « Toujours »: a rule files this merchant there from now on. */
  always: boolean
  /** A new card's account (#1018): the card is placed there for good. */
  accountId?: string
}

/**
 * Files a captured payment: it leaves the box. With « Toujours », a rule
 * (`contains`, case and accents ignored) is made and applied at once; the
 * payment is filed even when the rule cannot be made.
 */
export async function fileCapture(filing: Filing) {
  const { id, merchant, categoryId, accountId } = filing
  await captureControllerConfirm<true>({
    path: { id },
    body: { categoryId, ...(accountId ? { accountId } : {}) },
  })
  if (filing.always)
    await categorizationRulesControllerCreate<true>({
      body: { labelPattern: merchant, matchType: 'contains', categoryId },
    })
      .then(() => categorizationRulesControllerApply<true>())
      .catch(() => {})
  await refresh()
}

/** « Garder » a payment maybe declined (#1865): never asked again. */
export async function keepCapture(id: string) {
  await captureControllerKeep<true>({ path: { id } })
  await refresh()
}

/** A wrong line: deleted like any transaction entered by hand. */
export async function deleteCapture(id: string) {
  await removeExpense(id)
  await queryClient.invalidateQueries({ queryKey: INBOX })
}
