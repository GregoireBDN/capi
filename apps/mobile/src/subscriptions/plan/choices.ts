import { useQuery } from '@tanstack/react-query'
import type {
  NewSubscription,
  PlanCadence,
} from '@capi/shared/new-subscription'
import { accountsQuery, categoriesQuery } from '#/lib/queries'
import { ApiError, saveFailure } from '#/lib/session-fetch'

export const RHYTHMS: Record<PlanCadence, string> = {
  monthly: 'Chaque mois',
  weekly: 'Chaque semaine',
}

/** The draft's rhythm; one paid upfront is not made here. */
export const cadenceOf = (draft: NewSubscription): PlanCadence =>
  draft.rhythm === 'weekly' ? 'weekly' : 'monthly'

/** Why adding or changing failed, in French. */
export function failureText(failure: unknown, changing: boolean): string {
  if (failure instanceof ApiError) {
    if (failure.status === 409 && !changing)
      return 'Ce compte suit déjà cet abonnement : changez plutôt son offre.'
    if (failure.status === 400) return 'Vérifiez la date et les montants.'
  }
  return saveFailure(failure)
}

/** The accounts a subscription can be charged to, and the draft's own. */
export function useChoices(draft: NewSubscription, enabled: boolean) {
  const accounts = (useQuery({ ...accountsQuery, enabled }).data ?? []).filter(
    (account) =>
      (account.type === 'checking' || account.type === 'savings') &&
      !account.balanceOnly &&
      account.archivedAt === null,
  )
  const categories = useQuery(categoriesQuery).data ?? []
  return {
    accounts,
    account:
      accounts.find((account) => account.id === draft.accountId) ??
      accounts.at(0),
    categories,
    // Null in the draft stands for « Abonnements ».
    category: categories.find((category) =>
      draft.categoryId === null
        ? category.slug === 'subscriptions'
        : category.id === draft.categoryId,
    ),
  }
}

export type Choices = ReturnType<typeof useChoices>
export type Page = 'rhythm' | 'day' | 'account' | 'category'
