import { SegmentedControl, SegmentedControlItem } from '@capi/ui'
import type { Rhythm } from './new-subscription'

/**
 * How a subscription is paid (#1263): every month, every week, or upfront
 * for a term (`prepaid`, left out of a plan change).
 */
export function RhythmSwitch({
  value,
  onChange,
  prepaid = true,
}: {
  value: Rhythm
  onChange: (value: Rhythm) => void
  prepaid?: boolean
}) {
  return (
    <SegmentedControl
      aria-label="Rythme"
      value={value}
      onValueChange={onChange}
      fullWidth
    >
      <SegmentedControlItem value="monthly" aria-label="Chaque mois">
        Mois
      </SegmentedControlItem>
      <SegmentedControlItem value="weekly" aria-label="Chaque semaine">
        Semaine
      </SegmentedControlItem>
      {prepaid && (
        <SegmentedControlItem value="prepaid" aria-label="Payé d’avance">
          D’avance
        </SegmentedControlItem>
      )}
    </SegmentedControl>
  )
}
