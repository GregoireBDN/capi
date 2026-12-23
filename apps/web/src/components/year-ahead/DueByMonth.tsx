import { YearCalendar } from '@capi/ui'
import type { YearAheadMonth } from '#/components/subscriptions'
import { formatMonth } from '@capi/shared/calendar'
import { formatWholeEuros } from '@capi/shared/money'

/**
 * What each month to come asks for (#1250, drawn by the common calendar
 * since #1272): the heavier the month, the fuller its orange ring; a tap
 * shows its charges under the calendar. A month without a charge cannot be
 * chosen.
 */
export function DueByMonth({
  months,
  selected,
  onSelect,
}: {
  months: readonly YearAheadMonth[]
  selected: string
  onSelect: (month: string) => void
}) {
  return (
    <YearCalendar
      label="À payer par mois"
      ringTotal={Math.max(1, ...months.map((month) => month.totalCents))}
      months={months.map(({ month, totalCents }) => {
        const empty = totalCents === 0
        return {
          month,
          label: `${formatMonth(month)} : ${empty ? 'rien' : formatWholeEuros(totalCents)}`,
          amount: empty ? undefined : formatWholeEuros(totalCents),
          ring: [{ value: totalCents, color: 'var(--chart-expense)' }],
          empty,
          disabled: empty,
          selected: selected === month,
          onSelect: () => onSelect(month),
        }
      })}
    />
  )
}
