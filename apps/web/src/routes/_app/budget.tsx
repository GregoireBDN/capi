import { createFileRoute } from '@tanstack/react-router'
import { useCallback } from 'react'
import { z } from 'zod'
import { BudgetPage } from '#/components/budget/BudgetPage'
import { isMonth } from '#/lib/calendar'

/** `?month=YYYY-MM` (absent = current month); invalid values are dropped. */
const searchSchema = z.object({
  month: z.string().refine(isMonth).optional().catch(undefined),
  /** The shared budget whose sheet is open (#562). */
  avec: z.string().uuid().optional().catch(undefined),
  /** Opens « Ajouter un budget » followed during the month (dashboard). */
  ajouter: z.literal('suivi').optional().catch(undefined),
})

export const Route = createFileRoute('/_app/budget')({
  // Its month is in the app header (#401).
  staticData: { monthBar: true },
  validateSearch: (search: Record<string, unknown>) => {
    const { month, avec, ajouter } = searchSchema.parse(search)
    return {
      ...(month ? { month } : {}),
      ...(avec ? { avec } : {}),
      ...(ajouter ? { ajouter } : {}),
    }
  },
  head: () => ({ meta: [{ title: 'Budget · Capi' }] }),
  component: BudgetRoute,
})

function BudgetRoute() {
  const { month, avec, ajouter } = Route.useSearch()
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
          search: {
            ...(next ? { month: next } : {}),
            ...(avec ? { avec } : {}),
          },
          resetScroll: false,
        })
      }
      addTracked={ajouter === 'suivi'}
      onAddTrackedDone={onAddTrackedDone}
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
