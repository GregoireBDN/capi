import { YearCalendar } from '@capi/ui'
import { Link } from '@tanstack/react-router'
import type { YearMonthDto } from '#/api/types.gen'
import { savedMonth, savedRingTotal } from '@capi/shared/year-review'
import { ROUTES } from '#/lib/routes'

/**
 * « Mois par mois » (#1272): each month's ring filled by what it kept, blue,
 * or by what it overspent, orange with its « − »; a tap opens its « Bilan
 * du mois ». The month still running carries the calendar's dot.
 */
export function SavedByMonth({ months }: { months: YearMonthDto[] }) {
  return (
    <YearCalendar
      label="Économisé par mois"
      ringTotal={savedRingTotal(months)}
      months={months.map((month) => {
        const saved = savedMonth(month)
        const base = { month: month.month, label: saved.label }
        if (saved.empty) return { ...base, empty: true }
        return {
          ...base,
          amount: saved.amount,
          current: saved.current,
          ring: [
            {
              value: saved.value,
              color: saved.overspent
                ? 'var(--chart-expense)'
                : 'var(--chart-savings)',
            },
          ],
          link: (
            <Link to={ROUTES.monthReview} search={{ month: month.month }} />
          ),
        }
      })}
    />
  )
}
