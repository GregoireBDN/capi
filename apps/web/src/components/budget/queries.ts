import { queryOptions, useQuery } from '@tanstack/react-query'
import type { QueryClient } from '@tanstack/react-query'
import {
  budgetsControllerFixedCharges,
  budgetsControllerHistory,
  budgetsControllerIncomeSuggestions,
  budgetsControllerMonth,
  budgetsControllerPrepare,
  budgetsControllerRemove,
  budgetsControllerSuggest,
  budgetsControllerUpsert,
} from '#/api'
import { envelopeKeys } from './budget-lines'
import { heldByPlan, SUGGEST_MONTHS, usualOf } from '@capi/shared/budget-plan'
import type { PlanKind } from '@capi/shared/budget-plan'
import { unwrap } from '#/lib/queries'

/** Months of each budget's history, shown in its sheet. */
const HISTORY_MONTHS = 6

const budgetKeys = {
  all: ['budgets'] as const,
  month: (month: string | undefined) =>
    ['budgets', 'month', month ?? 'default'] as const,
  history: (month: string, months: number) =>
    ['budgets', 'history', month, months] as const,
  fixedCharges: (month: string) => ['budgets', 'fixed-charges', month] as const,
}

/** Targets vs spending of `month`; without it, the month the API picks. */
export function budgetMonthQuery(month?: string) {
  return queryOptions({
    queryKey: budgetKeys.month(month),
    queryFn: () =>
      unwrap(
        budgetsControllerMonth({
          ...(month ? { query: { month } } : {}),
          throwOnError: false,
        }),
      ),
    // Transactions change elsewhere (imports, review): always refetch on mount.
    staleTime: 0,
  })
}

export function budgetHistoryQuery(month: string, months = HISTORY_MONTHS) {
  return queryOptions({
    queryKey: budgetKeys.history(month, months),
    queryFn: () =>
      unwrap(
        budgetsControllerHistory({
          query: { month, months },
          throwOnError: false,
        }),
      ),
    staleTime: 0,
  })
}

/**
 * The subscriptions and fixed charges of each category in `month` (#999),
 * by category id.
 */
export function budgetFixedChargesQuery(month: string) {
  return queryOptions({
    queryKey: budgetKeys.fixedCharges(month),
    queryFn: () =>
      unwrap(
        budgetsControllerFixedCharges({
          query: { month },
          throwOnError: false,
        }),
      ),
    select: (data) =>
      new Map(data.items.map((item) => [item.categoryId, item])),
    staleTime: 0,
  })
}

/**
 * « Préparer le budget » (#999): targets for `month` from its fixed charges
 * plus the average of the rest (nothing is saved).
 */
export function fetchSuggestions(month: string, months = SUGGEST_MONTHS) {
  return unwrap(
    budgetsControllerPrepare({ query: { month, months }, throwOnError: false }),
  )
}

/**
 * The income side of `month`'s plan: the plan carried over from the month
 * before, else the confirmed recurring credits (nothing is saved).
 */
export function fetchIncomeSuggestions(month: string) {
  return unwrap(
    budgetsControllerIncomeSuggestions({
      query: { month },
      throwOnError: false,
    }),
  )
}

/**
 * What the form of a plan says under its amount (#1691): spent or received in
 * `month`, and what the category usually is (undefined until it is read, null
 * without one).
 */
export function usePlanFacts(
  month: string | undefined,
  plan: { kind: PlanKind; categoryId: string | undefined; from: string },
) {
  const income = plan.kind === 'income'
  const at = month ?? ''
  const held = useQuery({ ...budgetMonthQuery(at), enabled: at !== '' })
  const spent = useQuery({
    queryKey: [...budgetKeys.all, 'usual', at],
    queryFn: () =>
      unwrap(
        budgetsControllerSuggest({
          query: { month: at, months: SUGGEST_MONTHS },
          throwOnError: false,
        }),
      ),
    enabled: at !== '' && !income,
  })
  const received = useQuery({
    queryKey: [...budgetKeys.all, 'usual-income', at],
    queryFn: () => fetchIncomeSuggestions(at),
    enabled: at !== '' && income,
  })
  const usual = income ? received : spent
  return {
    doneCents: held.data ? heldByPlan(held.data, plan) : null,
    usualCents: usual.isPending
      ? undefined
      : usualOf(usual.data?.items, plan.categoryId),
  }
}

/** Sets the target (or the planned income) of a category from `month` on. */
export function saveBudget(
  categoryId: string,
  month: string,
  monthlyTargetCents: number,
  note?: string | null,
  tracked?: boolean,
) {
  return unwrap(
    budgetsControllerUpsert({
      path: { categoryId },
      body: { monthlyTargetCents, effectiveFrom: month, note, tracked },
      throwOnError: false,
    }),
  )
}

/** Stops budgeting a category from `month` on. */
export function removeBudget(categoryId: string, month: string) {
  return unwrap(
    budgetsControllerRemove({
      path: { categoryId },
      query: { from: month },
      throwOnError: false,
    }),
  )
}

/** Every budget view depends on the targets: refetch them all. */
export function afterBudgetsChanged(queryClient: QueryClient) {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: budgetKeys.all }),
    // The dashboard's « Budget » card follows the tracked lines.
    queryClient.invalidateQueries({ queryKey: envelopeKeys.all }),
  ])
}
