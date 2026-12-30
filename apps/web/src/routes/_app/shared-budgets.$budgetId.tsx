import { checkedSearch } from '#/lib/checked-search'
import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { SharedBudgetPage } from '#/components/shared-budget'
import { isMonth } from '@capi/shared/calendar'

/** `?month=YYYY-MM` (absent = current month); invalid values are dropped. */
const searchSchema = z.object({
  month: z.string().refine(isMonth).optional().catch(undefined),
})

/** A shared budget's own page (#1267), « Avec … » of the Budget page. */
export const Route = createFileRoute('/_app/shared-budgets/$budgetId')({
  validateSearch: checkedSearch((search: Record<string, unknown>) => {
    const { month } = searchSchema.parse(search)
    return month ? { month } : {}
  }),
  head: () => ({ meta: [{ title: 'Budget commun · Capi' }] }),
  component: SharedBudgetRoute,
})

function SharedBudgetRoute() {
  const { budgetId } = Route.useParams()
  const { month } = Route.useSearch()
  const navigate = Route.useNavigate()
  return (
    <SharedBudgetPage
      budgetId={budgetId}
      month={month}
      onMonthChange={(next) =>
        void navigate({
          search: next ? { month: next } : {},
          resetScroll: false,
        })
      }
    />
  )
}
