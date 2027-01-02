import { YearCalendar } from '@capi/ui'
import type { YearAheadMonth } from '@capi/shared/year-ahead'
import { formatMonth } from '@capi/shared/calendar'
import { formatWholeEuros } from '@capi/shared/money'

/**
 * What each month to come asks for (#1250), in the common calendar
 * (#1272, #2007); a tap shows its charges under it. A month without a
 * charge cannot be chosen.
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
      months={months.map(({ month, totalCents }) => {
        const empty = totalCents === 0
        return {
          month,
          label: `${formatMonth(month)} : ${empty ? 'rien' : formatWholeEuros(totalCents)}`,
          amount: empty ? undefined : formatWholeEuros(totalCents),
          empty,
          disabled: empty,
          selected: selected === month,
          onSelect: () => onSelect(month),
        }
      })}
    />
  )
}
