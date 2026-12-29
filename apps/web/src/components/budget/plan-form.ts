import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { toast } from '#/lib/toast'
import { parseEurosToCents, targetError } from '@capi/shared/amounts'
import { planDraftOf, planFrom, planSince } from '@capi/shared/budget-plan'
import type { Plan, PlanDraft } from '@capi/shared/budget-plan'
import { currentMonth } from '@capi/shared/calendar'
import { formatCents } from '@capi/shared/money'
import { budgetErrorMessage } from './errors'
import { afterBudgetsChanged, removeBudget, saveBudget } from './queries'

/** Before a first opening: nothing chosen, never shown. */
function emptyDraft(): PlanDraft {
  return {
    category: null,
    amount: '',
    from: currentMonth(),
    note: '',
    tracked: false,
  }
}

/** The page of the panel: the form, or the list or calendar in its place. */
export type PlanPage = 'form' | 'category' | 'month'

/** The draft of a plan, fresh on every opening, kept while it slides out. */
export function usePlanDraft(plan: Plan | null) {
  const [shown, setShown] = useState<Plan | null>(plan)
  const [draft, setDraft] = useState<PlanDraft>(emptyDraft)
  const [page, setPage] = useState<PlanPage>('form')
  const [submitted, setSubmitted] = useState(false)
  useEffect(() => {
    if (!plan) return
    setShown(plan)
    setDraft(planDraftOf(plan))
    setPage(plan.category ? 'form' : 'category')
    setSubmitted(false)
  }, [plan])
  const set = (change: Partial<PlanDraft>) =>
    setDraft((current) => ({ ...current, ...change }))
  return {
    shown,
    draft,
    set,
    page,
    setPage,
    /** Said once « Enregistrer » was pressed, not while typing. */
    error: submitted ? targetError(draft.amount) : null,
    setSubmitted,
  }
}

/** Saves the plan, or ends it, from the month chosen on. */
export function usePlanMutations(
  kind: Plan['kind'],
  draft: PlanDraft,
  onDone: () => Promise<unknown> | void,
) {
  const queryClient = useQueryClient()
  const income = kind === 'income'
  const name = draft.category?.name ?? ''
  const since = planSince(draft.from)
  const from = `${name}, ${planFrom(draft.from)}`
  const done = async () => {
    await Promise.all([onDone(), afterBudgetsChanged(queryClient)])
  }
  const save = useMutation({
    mutationFn: () =>
      saveBudget(
        draft.category!.id,
        draft.from,
        parseEurosToCents(draft.amount)!,
        draft.note.trim() || null,
        income ? undefined : draft.tracked,
      ),
    onSuccess: async (saved) => {
      toast.success(
        `${formatCents(saved.monthlyTargetCents)} par mois · ${from}`,
      )
      await done()
    },
    onError: (error) => toast.error(budgetErrorMessage(error)),
  })
  const remove = useMutation({
    mutationFn: () => removeBudget(draft.category!.id, draft.from),
    onSuccess: async () => {
      toast.success(
        income
          ? `Revenu prévu supprimé · ${from}`
          : `Budget supprimé · ${from}`,
      )
      await done()
    },
    onError: (error) => toast.error(budgetErrorMessage(error)),
  })
  return { save, remove, since }
}
