import { z } from 'zod'
import { currentMonth, isMonth, shiftMonth } from '@capi/shared/calendar'

/** `?month=YYYY-MM` (absent = the previous month, as Bilans); invalid values are dropped. */
const searchSchema = z.object({
  month: z.string().refine(isMonth).optional().catch(undefined),
})

export function validateFlowSearch(search: Record<string, unknown>): {
  month?: string
} {
  const { month } = searchSchema.parse(search)
  return month ? { month } : {}
}

type Navigate = (options: {
  search: { month?: string }
  resetScroll: boolean
}) => Promise<void>

/** The month shown and how the month bar changes it. */
export function useFlowMonth(month: string | undefined, navigate: Navigate) {
  const previous = shiftMonth(currentMonth(), -1)
  return {
    month: month ?? previous,
    onMonthChange: (next: string) =>
      void navigate({
        search: next === previous ? {} : { month: next },
        resetScroll: false,
      }),
  }
}
