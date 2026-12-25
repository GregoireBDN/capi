import { queryOptions } from '@tanstack/react-query'
import type { QueryClient } from '@tanstack/react-query'
import {
  sharedBudgetsControllerCreate,
  sharedBudgetsControllerCreateLine,
  sharedBudgetsControllerEndLine,
  sharedBudgetsControllerJoin,
  sharedBudgetsControllerLeave,
  sharedBudgetsControllerLine,
  sharedBudgetsControllerList,
  sharedBudgetsControllerMap,
  sharedBudgetsControllerMonth,
  sharedBudgetsControllerUpdateLine,
} from '#/api'
import type {
  CreateSharedLineDto,
  MapSharedLineDto,
  UpdateSharedLineDto,
} from '#/api/types.gen'
import { currentMonth } from '@capi/shared/calendar'
import { ApiRequestError, unwrap } from '#/lib/queries'

const sharedBudgetKeys = {
  all: ['shared-budgets'] as const,
  list: ['shared-budgets', 'list'] as const,
  month: (budgetId: string, month: string) =>
    ['shared-budgets', 'month', budgetId, month] as const,
  line: (lineId: string, month: string) =>
    ['shared-budgets', 'line', lineId, month] as const,
}

/** The user's shared budgets (#562) and who one can be started with. */
export const sharedBudgetsQuery = queryOptions({
  queryKey: sharedBudgetKeys.list,
  queryFn: () => unwrap(sharedBudgetsControllerList({ throwOnError: false })),
  staleTime: 0,
})

export function sharedMonthQuery(budgetId: string, month: string) {
  return queryOptions({
    queryKey: sharedBudgetKeys.month(budgetId, month),
    queryFn: () =>
      unwrap(
        sharedBudgetsControllerMonth({
          query: { budget: budgetId, month },
          throwOnError: false,
        }),
      ),
    // The other's figures change on their side: always refetch on mount.
    staleTime: 0,
  })
}

export function sharedLineQuery(lineId: string, month: string) {
  return queryOptions({
    queryKey: sharedBudgetKeys.line(lineId, month),
    queryFn: () =>
      unwrap(
        sharedBudgetsControllerLine({
          query: { line: lineId, month },
          throwOnError: false,
        }),
      ),
    staleTime: 0,
  })
}

export const createSharedBudget = (contactId: string) =>
  unwrap(
    sharedBudgetsControllerCreate({ body: { contactId }, throwOnError: false }),
  )

export const joinSharedBudget = (budgetId: string) =>
  unwrap(
    sharedBudgetsControllerJoin({ body: { budgetId }, throwOnError: false }),
  )

export const leaveSharedBudget = (budgetId: string) =>
  unwrap(
    sharedBudgetsControllerLeave({ body: { budgetId }, throwOnError: false }),
  )

export const createSharedLine = (body: CreateSharedLineDto) =>
  unwrap(sharedBudgetsControllerCreateLine({ body, throwOnError: false }))

export const updateSharedLine = (body: UpdateSharedLineDto) =>
  unwrap(sharedBudgetsControllerUpdateLine({ body, throwOnError: false }))

export const endSharedLine = (lineId: string, month: string) =>
  unwrap(
    sharedBudgetsControllerEndLine({
      body: { lineId, month },
      throwOnError: false,
    }),
  )

export const mapSharedLine = (body: MapSharedLineDto) =>
  unwrap(sharedBudgetsControllerMap({ body, throwOnError: false }))

export function afterSharedBudgetChanged(queryClient: QueryClient) {
  return queryClient.invalidateQueries({ queryKey: sharedBudgetKeys.all })
}

/** French message for a failed shared budget request. */
export function sharedBudgetErrorMessage(error: unknown): string {
  if (!(error instanceof ApiRequestError) || error.status === null) {
    return 'Connexion impossible. Vérifiez votre réseau et réessayez.'
  }
  if (error.status === 401) return 'Votre session a expiré. Reconnectez-vous.'
  if (error.status === 404) return 'Ce budget commun n’existe plus.'
  if (error.status === 409) return 'Déjà fait de l’autre côté. Rechargez.'
  if (error.status === 400) return 'Vérifiez les catégories choisies.'
  return 'Une erreur est survenue. Réessayez.'
}

/** A shared budget page's search: the current month stays out of the URL. */
export const sharedBudgetSearch = (month: string): { month?: string } =>
  month === currentMonth() ? {} : { month }
