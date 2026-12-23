import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import {
  centsToInput,
  parseEurosToCents,
  targetError,
} from '@capi/shared/amounts'
import { currentMonth, formatMonth } from '@capi/shared/calendar'
import { formatCents } from '@capi/shared/money'
import { budgetErrorMessage } from './errors'
import { afterBudgetsChanged, removeBudget, saveBudget } from './queries'

/** The category a plan is about. */
export interface PlanCategory {
  id: string
  name: string
  color: string | null
  icon: string | null
}

/** What the form opens on: a budget, a planned income or the salary. */
export interface Plan {
  /** `expense`: a spending target; `income`: a planned income (#315). */
  kind: 'expense' | 'income'
  /** The month it applies from, until « À partir de » changes it. */
  month: string
  /** Absent when adding one: its category is chosen first. */
  category?: PlanCategory
  /** The amount in effect; absent when there is none yet. */
  amountCents?: number
  note?: string | null
  /** « Suivre sur l'accueil » (expenses only). */
  tracked?: boolean
}

export interface PlanDraft {
  category: PlanCategory | null
  /** As typed. */
  amount: string
  from: string
  note: string
  tracked: boolean
}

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

function draftOf(plan: Plan): PlanDraft {
  return {
    category: plan.category ?? null,
    amount:
      plan.amountCents === undefined ? '' : centsToInput(plan.amountCents),
    from: plan.month,
    note: plan.note ?? '',
    tracked: plan.tracked ?? false,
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
    setDraft(draftOf(plan))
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
  const since = `à partir de ${formatMonth(draft.from).toLowerCase()}`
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
        `${name} : ${formatCents(saved.monthlyTargetCents)} par mois ${since}`,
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
          ? `Revenu prévu ${name} supprimé ${since}`
          : `Budget ${name} supprimé ${since}`,
      )
      await done()
    },
    onError: (error) => toast.error(budgetErrorMessage(error)),
  })
  return { save, remove, since }
}
