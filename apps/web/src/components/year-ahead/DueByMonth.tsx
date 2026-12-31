import { YearCalendar } from '@capi/ui'
import { monthParts } from '@capi/shared/year-ahead'
import type { YearAheadMonth } from '@capi/shared/year-ahead'
import { formatMonth } from '@capi/shared/calendar'
import { formatWholeEuros } from '@capi/shared/money'
import { SECTION_COLORS } from '#/components/subscriptions'

/**
 * What each month to come asks for (#1250, drawn by the common calendar
 * since #1272): the heavier the month, the fuller its ring, cut
 * in its sections' colours (#1878); a tap shows its charges under the calendar. A month without a charge cannot be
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
      months={months.map(({ month, totalCents, charges }) => {
        const empty = totalCents === 0
        return {
          month,
          label: `${formatMonth(month)} : ${empty ? 'rien' : formatWholeEuros(totalCents)}`,
          amount: empty ? undefined : formatWholeEuros(totalCents),
          ring: monthParts({ charges }).map(({ key, value }) => ({
            value,
            color: SECTION_COLORS[key],
          })),
          empty,
          disabled: empty,
          selected: selected === month,
          onSelect: () => onSelect(month),
        }
      })}
    />
  )
}
