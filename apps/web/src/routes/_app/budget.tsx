import { checkedSearch } from '#/lib/checked-search'
import { createFileRoute } from '@tanstack/react-router'
import { useCallback } from 'react'
import { z } from 'zod'
import { BudgetPage } from '#/components/budget/BudgetPage'
import { isMonth } from '@capi/shared/calendar'

/** `?month=YYYY-MM` (absent = current month); invalid values are dropped. */
const searchSchema = z.object({
  month: z.string().refine(isMonth).optional().catch(undefined),
  /** Opens « Ajouter un budget » followed during the month (dashboard). */
  ajouter: z.literal('suivi').optional().catch(undefined),
})

// Its own constant: inside the route's options the page's types are lost.
const validateSearch = checkedSearch((search: Record<string, unknown>) => {
  const { month, ajouter } = searchSchema.parse(search)
  return {
    ...(month ? { month } : {}),
    ...(ajouter ? { ajouter } : {}),
  }
})

export const Route = createFileRoute('/_app/budget')({
  validateSearch,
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
    />
  )
}
