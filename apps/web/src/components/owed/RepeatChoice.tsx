import {
  SegmentedControl,
  SegmentedControlItem,
  SETTING_GROUP_CLASS,
  SettingSwitchRow,
} from '@capi/ui'
import { RepeatIcon } from 'lucide-react'
import { useState } from 'react'
import {
  monthDayLabel,
  nextMonthDay,
  repeatDayOf,
} from '@capi/shared/monthly-charges'
import { shortDay } from './format'

/** What « Chaque mois » chose, for the bill of `date`. */
export interface Repeat {
  /** « Chaque mois » (#1027): the same again on this day every month. */
  monthly: boolean
  setMonthly: (monthly: boolean) => void
  /** « Chaque mois » from next month on (#1036): this one is settled. */
  startsNext: boolean
  setStartsNext: (next: boolean) => void
  /** The first debt's day: `date`, or the same day next month. */
  firstDay: string
  /** `firstDay` when it is next month's, else undefined. */
  later: string | undefined
  /** Once again. */
  reset: () => void
}

export function useRepeat(date: string): Repeat {
  const [monthly, setMonthly] = useState(false)
  const [startsNext, setStartsNext] = useState(false)
  const later =
    monthly && startsNext && date !== '' ? nextMonthDay(date) : undefined
  return {
    monthly,
    setMonthly,
    startsNext,
    setStartsNext,
    firstDay: later ?? date,
    later,
    reset: () => {
      setMonthly(false)
      setStartsNext(false)
    },
  }
}

/**
 * « Chaque mois » under « Ma part » (#1027, #1270): a switch in a white
 * card; every month, on the day of the bill, Capi notes the same again.
 * Turned on, « Dès le 13 déc. | Dès le 13 janv. »: when this month is
 * already settled, it starts next month (#1036).
 */
export function RepeatChoice({
  repeat,
  date,
}: {
  repeat: Repeat
  date: string
}) {
  const { monthly, startsNext } = repeat
  const shown = monthly && date !== ''
  return (
    <div className={SETTING_GROUP_CLASS}>
      <SettingSwitchRow
        icon={RepeatIcon}
        color="var(--chart-7)"
        label={
          shown
            ? `Chaque mois, ${monthDayLabel(repeatDayOf(date))}`
            : 'Chaque mois'
        }
        checked={monthly}
        onCheckedChange={repeat.setMonthly}
      />
      {shown && (
        <div className="flex items-center gap-3 px-3 pt-1 pb-2 text-[16px]">
          <span aria-hidden className="shrink-0">
            Dès le
          </span>
          <SegmentedControl
            fullWidth
            aria-label="À partir de"
            value={startsNext ? 'next' : 'this'}
            onValueChange={(value) => repeat.setStartsNext(value === 'next')}
          >
            <SegmentedControlItem value="this">
              {shortDay(date)}
            </SegmentedControlItem>
            <SegmentedControlItem value="next">
              {shortDay(nextMonthDay(date))}
            </SegmentedControlItem>
          </SegmentedControl>
        </div>
      )}
    </div>
  )
}
