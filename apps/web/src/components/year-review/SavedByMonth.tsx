import { YearCalendar } from '@capi/ui'
import { Link } from '@tanstack/react-router'
import type { YearMonthDto } from '#/api/types.gen'
import { savedMonth } from '@capi/shared/year-review'
import { ROUTES } from '#/lib/routes'

/**
 * « Mois par mois » (#1272, #2007): what each month kept, or what it
 * overspent with its « − »; a tap opens its « Bilan du mois ». The month
 * still running has its name in blue.
 */
export function SavedByMonth({ months }: { months: YearMonthDto[] }) {
  return (
    <YearCalendar
      label="Économisé par mois"
      months={months.map((month) => {
        const saved = savedMonth(month)
        const base = { month: month.month, label: saved.label }
        if (saved.empty) return { ...base, empty: true }
        return {
          ...base,
          amount: saved.amount,
          current: saved.current,
          link: (
            <Link to={ROUTES.monthReview} search={{ month: month.month }} />
          ),
        }
      })}
    />
  )
}
