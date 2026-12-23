import { YearCalendar } from '@capi/ui'
import { Link } from '@tanstack/react-router'
import type { YearMonthDto } from '#/api/types.gen'
import { formatWholeEuros } from '@capi/shared/money'
import { ROUTES } from '#/lib/routes'

const longName = new Intl.DateTimeFormat('fr-FR', {
  month: 'long',
  timeZone: 'UTC',
})

const signed = (cents: number) =>
  `${cents >= 0 ? '+' : '−'}${formatWholeEuros(Math.abs(cents))}`

function labelOf(month: YearMonthDto): string {
  const name = longName.format(new Date(`${month.month}-01T00:00:00Z`))
  if (month.status === 'empty') return `${name} : pas encore de données`
  const through =
    month.status === 'partial' ? `, jusqu’au ${month.throughDay}` : ''
  const verb = month.savedCents >= 0 ? 'économisé' : 'dépensé en plus'
  return `${name}${through} : ${verb} ${formatWholeEuros(Math.abs(month.savedCents))}`
}

/**
 * « Mois par mois » (#1272): each month's ring filled by what it kept, blue,
 * or by what it overspent, orange with its « − »; a tap opens its « Bilan
 * du mois ». The month still running carries the calendar's dot.
 */
export function SavedByMonth({ months }: { months: YearMonthDto[] }) {
  const max = Math.max(1, ...months.map((m) => Math.abs(m.savedCents)))
  return (
    <YearCalendar
      label="Économisé par mois"
      ringTotal={max}
      months={months.map((month) => {
        const base = { month: month.month, label: labelOf(month) }
        if (month.status === 'empty') return { ...base, empty: true }
        return {
          ...base,
          amount: signed(month.savedCents),
          current: month.status === 'partial',
          ring: [
            {
              value: Math.abs(month.savedCents),
              color:
                month.savedCents < 0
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
