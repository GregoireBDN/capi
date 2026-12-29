import { queryOptions, useQuery } from '@tanstack/react-query'
import { SUGGEST_MONTHS, usualOf } from '@capi/shared/budget-plan'
import type { PlanKind } from '@capi/shared/budget-plan'
import {
  budgetsControllerFixedCharges,
  budgetsControllerHistory,
  budgetsControllerIncomeSuggestions,
  budgetsControllerMonth,
  budgetsControllerPrepare,
  budgetsControllerRemove,
  budgetsControllerSuggest,
  budgetsControllerUpsert,
  envelopesControllerMonth,
  sharedBudgetsControllerJoin,
  sharedBudgetsControllerLeave,
} from '#/api'
import { dataOf, refreshAll } from '#/lib/queries'

/** Months of each budget's history, shown in its panel. */
const HISTORY_MONTHS = 6

/**
 * Read again each time they show: an expense noted elsewhere moves them.
 * Every key starts with `budgets`, so whatever changes a budget or an
 * operation reads them all again (`refreshAll`).
 */
export const budgetMonthQuery = (month: string) =>
  queryOptions({
    queryKey: ['budgets', 'month', month] as const,
    queryFn: () => dataOf(budgetsControllerMonth<true>({ query: { month } })),
    staleTime: 0,
  })

/** Each budget's last months, by category. */
export const budgetHistoryQuery = (month: string) =>
  queryOptions({
    queryKey: ['budgets', 'history', month] as const,
    queryFn: () =>
      dataOf(
        budgetsControllerHistory<true>({
          query: { month, months: HISTORY_MONTHS },
        }),
      ),
    select: (data) =>
      new Map(data.categories.map((own) => [own.categoryId, own.months])),
    staleTime: 0,
  })

/** The subscriptions and fixed charges of each category (#999), by category. */
export const fixedChargesQuery = (month: string) =>
  queryOptions({
    queryKey: ['budgets', 'fixed-charges', month] as const,
    queryFn: () =>
      dataOf(budgetsControllerFixedCharges<true>({ query: { month } })),
    select: (data) =>
      new Map(data.items.map((item) => [item.categoryId, item])),
    staleTime: 0,
  })

/** What envelopes paid in the month (#430), a line each. */
export const envelopeMonthQuery = (month: string) =>
  queryOptions({
    queryKey: ['envelopes', 'month', month] as const,
    queryFn: () => dataOf(envelopesControllerMonth<true>({ query: { month } })),
    staleTime: 0,
  })

/** « Proposer les objectifs » (#999): nothing is saved. Read afresh each time. */
export const preparedQuery = (month: string) =>
  queryOptions({
    queryKey: ['budgets', 'prepared', month] as const,
    queryFn: () =>
      dataOf(
        budgetsControllerPrepare<true>({
          query: { month, months: SUGGEST_MONTHS },
        }),
      ),
    staleTime: 0,
    gcTime: 0,
  })

/** « Comme d’habitude »: the average of the last full months, a category each. */
const usualQuery = (month: string) =>
  queryOptions({
    queryKey: ['budgets', 'suggestions', month] as const,
    queryFn: () =>
      dataOf(
        budgetsControllerSuggest<true>({
          query: { month, months: SUGGEST_MONTHS },
        }),
      ),
  })

/** What a category usually is; undefined until it is known, null without. */
export function useUsual(
  kind: PlanKind,
  month: string,
  categoryId: string | undefined,
): number | null | undefined {
  const spent = useQuery({ ...usualQuery(month), enabled: kind === 'expense' })
  const income = useQuery({
    ...incomeSuggestionsQuery(month),
    enabled: kind === 'income',
  })
  const { data, isPending } = kind === 'expense' ? spent : income
  return isPending ? undefined : usualOf(data?.items, categoryId)
}

/** « Proposer les revenus » (#315): nothing is saved. */
export const incomeSuggestionsQuery = (month: string) =>
  queryOptions({
    queryKey: ['budgets', 'income-suggestions', month] as const,
    queryFn: () =>
      dataOf(budgetsControllerIncomeSuggestions<true>({ query: { month } })),
    staleTime: 0,
    gcTime: 0,
  })

export interface BudgetSave {
  categoryId: string
  /** The month it applies from; earlier months keep theirs. */
  month: string
  cents: number
  note?: string | null
  tracked?: boolean
}

/** Sets the target (or the planned income) of a category from a month on. */
export const sendBudget = ({
  categoryId,
  month,
  cents,
  note,
  tracked,
}: BudgetSave) =>
  dataOf(
    budgetsControllerUpsert<true>({
      path: { categoryId },
      body: { monthlyTargetCents: cents, effectiveFrom: month, note, tracked },
    }),
  )

export async function saveBudget(save: BudgetSave) {
  const saved = await sendBudget(save)
  await refreshAll()
  return saved
}

/** Stops budgeting a category from `month` on. */
export async function removeBudget(categoryId: string, month: string) {
  await budgetsControllerRemove<true>({
    path: { categoryId },
    query: { from: month },
  })
  await refreshAll()
}

/** An invitation to a shared budget (#562): joined, or declined. */
export async function answerInvitation(budgetId: string, join: boolean) {
  const send = join ? sharedBudgetsControllerJoin : sharedBudgetsControllerLeave
  await send<true>({ body: { budgetId } })
  await refreshAll()
}
