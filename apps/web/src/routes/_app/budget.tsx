import { checkedSearch } from '#/lib/checked-search'
import { createFileRoute, redirect } from '@tanstack/react-router'
import { useCallback } from 'react'
import { z } from 'zod'
import { BudgetPage } from '#/components/budget/BudgetPage'
import { ROUTES } from '#/lib/routes'
import { isMonth } from '@capi/shared/calendar'

/** `?month=YYYY-MM` (absent = current month); invalid values are dropped. */
const searchSchema = z.object({
  month: z.string().refine(isMonth).optional().catch(undefined),
  /** A shared budget of old links: it has its own page now (#1267). */
  avec: z.string().uuid().optional().catch(undefined),
  /** Opens « Ajouter un budget » followed during the month (dashboard). */
  ajouter: z.literal('suivi').optional().catch(undefined),
})

// Its own constant: inside the route's options the page's types are lost.
const validateSearch = checkedSearch((search: Record<string, unknown>) => {
  const { month, avec, ajouter } = searchSchema.parse(search)
  return {
    ...(month ? { month } : {}),
    ...(avec ? { avec } : {}),
    ...(ajouter ? { ajouter } : {}),
  }
})

export const Route = createFileRoute('/_app/budget')({
  validateSearch,
  beforeLoad: ({ search }) => {
    if (!search.avec) return
    throw redirect({
      to: ROUTES.sharedBudget,
      params: { budgetId: search.avec },
      search: search.month ? { month: search.month } : {},
      replace: true,
    })
  },
  head: () => ({ meta: [{ title: 'Budget · Capi' }] }),
  component: BudgetRoute,
})

function BudgetRoute() {
  const { month, ajouter } = Route.useSearch()
  const navigate = Route.useNavigate()
  const onAddTrackedDone = useCallback(
    () =>
      void navigate({
        search: (prev) => ({ ...prev, ajouter: undefined }),
        replace: true,
        resetScroll: false,
      }),
    [navigate],
  )
  return (
    <BudgetPage
      month={month}
      onMonthChange={(next) =>
        void navigate({
          search: next ? { month: next } : {},
          resetScroll: false,
        })
      }
      addTracked={ajouter === 'suivi'}
      onAddTrackedDone={onAddTrackedDone}
      onSharedOpen={(budgetId) =>
        void navigate({
          to: ROUTES.sharedBudget,
          params: { budgetId },
          search: month ? { month } : {},
        })
      }
    />
  )
}
