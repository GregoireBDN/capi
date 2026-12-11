import { SegmentedControl, SegmentedControlItem } from '@capi/ui'
import { RepeatIcon } from 'lucide-react'
import { monthDayLabel, repeatDayOf } from './contact-charges'

/**
 * « Une fois | Chaque mois » under « Ma part » (#1027, the owner's « A ·
 * Dans Payé pour moi »): every month, on the day of the bill, Capi notes
 * the same again. The day goes under it.
 */
export function RepeatChoice({
  monthly,
  onMonthlyChange,
  date,
}: {
  monthly: boolean
  onMonthlyChange: (monthly: boolean) => void
  date: string
}) {
  return (
    <div className="space-y-2">
      <SegmentedControl
        fullWidth
        aria-label="Combien de fois"
        value={monthly ? 'monthly' : 'once'}
        onValueChange={(value) => onMonthlyChange(value === 'monthly')}
      >
        <SegmentedControlItem value="once">Une fois</SegmentedControlItem>
        <SegmentedControlItem value="monthly">
          <RepeatIcon aria-hidden /> Chaque mois
        </SegmentedControlItem>
      </SegmentedControl>
      {monthly && date !== '' && (
        <p className="text-muted-foreground text-center text-sm">
          Puis {monthDayLabel(repeatDayOf(date))} de chaque mois
        </p>
      )}
    </div>
  )
}
