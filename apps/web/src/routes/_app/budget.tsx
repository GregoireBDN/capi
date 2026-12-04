import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { BudgetPage } from '#/components/budget/BudgetPage'
import { isMonth } from '#/lib/calendar'

/** `?month=YYYY-MM` (absent = current month); invalid values are dropped. */
const searchSchema = z.object({
  month: z.string().refine(isMonth).optional().catch(undefined),
  /** The shared budget whose sheet is open (#562). */
  avec: z.string().uuid().optional().catch(undefined),
})

export const Route = createFileRoute('/_app/budget')({
  // Its month is in the app header (#401).
  staticData: { monthBar: true, pageTabs: { page: 'budget', tab: 'budget' } },
  validateSearch: (search: Record<string, unknown>) => {
    const { month, avec } = searchSchema.parse(search)
    return { ...(month ? { month } : {}), ...(avec ? { avec } : {}) }
  },
  head: () => ({ meta: [{ title: 'Budget · Capi' }] }),
  component: BudgetRoute,
})

function BudgetRoute() {
  const { month, avec } = Route.useSearch()
  const navigate = Route.useNavigate()
  return (
    <BudgetPage
      month={month}
      onMonthChange={(next) =>
        void navigate({
          search: {
            ...(next ? { month: next } : {}),
            ...(avec ? { avec } : {}),
          },
          resetScroll: false,
        })
      }
      sharedId={avec}
      onSharedChange={(next) =>
        void navigate({
          search: {
            ...(month ? { month } : {}),
            ...(next ? { avec: next } : {}),
          },
          resetScroll: false,
        })
      }
    />
  )
}
