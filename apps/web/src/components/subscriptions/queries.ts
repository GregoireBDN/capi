import { useModuleQuery } from '#/lib/modules'
import { queryOptions } from '@tanstack/react-query'
import type { QueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import {
  recurringControllerAttachCharges,
  recurringControllerChangePlan,
  recurringControllerConfirm,
  recurringControllerCreate,
  recurringControllerDeclarePrepaid,
  recurringControllerDetachCharges,
  recurringControllerDetect,
  recurringControllerFollow,
  recurringControllerList,
  recurringControllerRemove,
  recurringControllerUnfollowed,
  recurringControllerUpdate,
} from '#/api'
import type {
  AttachChargesDto,
  ChangePlanDto,
  CreateRecurringItemDto,
  DeclarePrepaidDto,
  DetachChargesDto,
  FollowTransactionDto,
  PrepaidDeclarationDto,
  UpdateRecurringItemDto,
} from '#/api/types.gen'
import { ApiRequestError, unwrap } from '#/lib/queries'

export const recurringKeys = {
  all: ['recurring'] as const,
  list: ['recurring', 'list'] as const,
  summary: ['recurring', 'summary'] as const,
}

/** Every item (suggested, confirmed, dismissed) with its stats. */
export const recurringListQuery = queryOptions({
  queryKey: recurringKeys.list,
  queryFn: () => unwrap(recurringControllerList({ throwOnError: false })),
  // Transactions change elsewhere (imports, review): refetch on mount.
  staleTime: 0,
})

/** « Abonnements » expenses whose series is not followed (#784). */
export const unfollowedQuery = queryOptions({
  queryKey: [...recurringKeys.all, 'unfollowed'] as const,
  queryFn: () => unwrap(recurringControllerUnfollowed({ throwOnError: false })),
  staleTime: 0,
})

/** Follows an expense's series (a cadence) or dismisses it (null). */
export function followTransaction(body: FollowTransactionDto) {
  return unwrap(recurringControllerFollow({ body, throwOnError: false }))
}

/** « C'est Musicly » (#938): charges join a followed subscription's series. */
export function attachCharges(id: string, body: AttachChargesDto) {
  return unwrap(
    recurringControllerAttachCharges({
      path: { id },
      body,
      throwOnError: false,
    }),
  )
}

/** Undo of `attachCharges`: the charges leave, its « Prévu » come back. */
export function detachCharges(id: string, body: DetachChargesDto) {
  return unwrap(
    recurringControllerDetachCharges({
      path: { id },
      body,
      throwOnError: false,
    }),
  )
}

/** Removes an item: the undo of what created it (prepaid or followed). */
export function removeRecurringItem(id: string) {
  return unwrap(
    recurringControllerRemove({ path: { id }, throwOnError: false }),
  )
}

/** Adds a subscription by hand, before its first charge (#914). */
export function createRecurringItem(body: CreateRecurringItemDto) {
  return unwrap(recurringControllerCreate({ body, throwOnError: false }))
}

/** « Changer d'offre » (#914): a new price and cadence from a day. */
export function changeRecurringPlan(id: string, body: ChangePlanDto) {
  return unwrap(
    recurringControllerChangePlan({ path: { id }, body, throwOnError: false }),
  )
}

/** Runs the detection over every transaction. */
export function detectRecurring() {
  return unwrap(recurringControllerDetect({ throwOnError: false }))
}

export function updateRecurringItem(id: string, body: UpdateRecurringItemDto) {
  return unwrap(
    recurringControllerUpdate({ path: { id }, body, throwOnError: false }),
  )
}

export function confirmRecurringItems(ids: string[]) {
  return unwrap(
    recurringControllerConfirm({ body: { ids }, throwOnError: false }),
  )
}

/**
 * « Assurance confirmé », or « … confirmé, prépayé 12 mois » for a
 * quarterly or yearly debit, which confirming makes prepaid (#439).
 */
export function confirmedMessage(item: {
  name: string
  termMonths: number | null
}): string {
  return item.termMonths
    ? `${item.name} confirmé, prépayé ${item.termMonths} mois`
    : `${item.name} confirmé`
}

/** The list and the totals depend on every change: refetch both. */
export function afterRecurringChanged(queryClient: QueryClient) {
  return queryClient.invalidateQueries({ queryKey: recurringKeys.all })
}

/** Declares an expense as the upfront payment of a prepaid subscription. */
export function declarePrepaid(body: DeclarePrepaidDto) {
  return unwrap(
    recurringControllerDeclarePrepaid({ body, throwOnError: false }),
  )
}

/** Removes a prepaid item (the undo of a declaration that created it). */
export function removePrepaidItem(id: string) {
  return unwrap(
    recurringControllerRemove({ path: { id }, throwOnError: false }),
  )
}

/**
 * A prepaid subscription changes budgets, averages, the forecast and its
 * transactions' rows: refetch them all.
 */
export function afterPrepaidChanged(queryClient: QueryClient) {
  return Promise.all([
    afterRecurringChanged(queryClient),
    queryClient.invalidateQueries({ queryKey: ['transactions'] }),
    queryClient.invalidateQueries({ queryKey: ['budgets'] }),
    queryClient.invalidateQueries({ queryKey: ['forecast'] }),
  ])
}

/**
 * Success toast of a prepaid declaration (#314) whose « Annuler » removes
 * the item it created, or puts back the existing item's status and term.
 */
export function undoablePrepaidToast(
  queryClient: QueryClient,
  { item, previousStatus }: PrepaidDeclarationDto,
  previousTermMonths: number | null = null,
) {
  void afterPrepaidChanged(queryClient)
  let undone = false
  toast.success(`${item.name} : abonnement prépayé ${item.termMonths} mois`, {
    duration: UNDO_TOAST_MS,
    action: {
      label: 'Annuler',
      onClick: () => {
        if (undone) return
        undone = true
        const undo =
          previousStatus === null
            ? removePrepaidItem(item.id)
            : updateRecurringItem(item.id, {
                status: previousStatus,
                termMonths: previousTermMonths,
              })
        void undo
          .then(() => afterPrepaidChanged(queryClient))
          .catch(() => toast.error('Impossible d’annuler la modification.'))
      },
    },
  })
}

/** How long a toast offers « Annuler ». */
export const UNDO_TOAST_MS = 8_000

/**
 * Success toast of a cancellation or reactivation whose « Annuler » puts
 * back the item's previous end date and notes.
 */
export function undoableRecurringToast(
  queryClient: QueryClient,
  message: string,
  id: string,
  previous: { endedOn: string | null; notes?: string | null },
) {
  void afterRecurringChanged(queryClient)
  let undone = false
  toast.success(message, {
    duration: UNDO_TOAST_MS,
    action: {
      label: 'Annuler',
      onClick: () => {
        if (undone) return
        undone = true
        void updateRecurringItem(id, previous)
          .then(() => afterRecurringChanged(queryClient))
          .catch(() => toast.error('Impossible d’annuler la modification.'))
      },
    },
  })
}

/** French message for a failed request (API messages stay in logs). */
/** Why adding or changing a subscription failed, in French. */
export function addErrorMessage(error: unknown, changing: boolean): string {
  const status = (error as { status?: number | null }).status
  if (status === 409 && !changing) {
    return 'Ce compte suit déjà cet abonnement : changez plutôt son offre.'
  }
  if (status === 400) return 'Vérifiez la date et les montants.'
  return recurringErrorMessage(error)
}

export function recurringErrorMessage(error: unknown): string {
  if (!(error instanceof ApiRequestError) || error.status === null) {
    return 'Connexion impossible. Vérifiez votre réseau et réessayez.'
  }
  if (error.status === 401) return 'Votre session a expiré. Reconnectez-vous.'
  if (error.status === 404) return 'Cet élément n’existe plus.'
  if (error.status === 409)
    return 'Ce paiement est déjà celui d’un abonnement prépayé.'
  if (error.status === 400) return 'Modification refusée : vérifiez les champs.'
  if (error.status === 429)
    return 'Trop de requêtes. Réessayez dans un instant.'
  return 'Une erreur est survenue. Réessayez.'
}

/** The subscriptions, for a core screen: none while their module is off (#982). */
export function useRecurringList() {
  return useModuleQuery('subscriptions', recurringListQuery)
}
