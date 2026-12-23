import { SegmentedControl, SegmentedControlItem } from '@capi/ui'
import { RepeatIcon } from 'lucide-react'
import { useState } from 'react'
import { monthDayLabel, nextMonthDay, repeatDayOf } from './contact-charges'
import { shortDay } from './format'

/** What « Une fois | Chaque mois » chose, for the bill of `date`. */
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
  /** « Une fois » again. */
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
 * « Une fois | Chaque mois » under « Ma part » (#1027, the owner's « A ·
 * Dans Payé pour moi »): every month, on the day of the bill, Capi notes
 * the same again. The day goes under it. With « Chaque mois », a second
 * choice « Dès le 13 déc. | Dès le 13 janv. »: when this month is already
 * settled, it starts next month (#1036).
 */
export function RepeatChoice({
  repeat,
  date,
}: {
  repeat: Repeat
  date: string
}) {
  const { monthly, startsNext } = repeat
  const next = date === '' ? '' : nextMonthDay(date)
  return (
    <div className="space-y-3">
      <SegmentedControl
        fullWidth
        aria-label="Combien de fois"
        value={monthly ? 'monthly' : 'once'}
        onValueChange={(value) => repeat.setMonthly(value === 'monthly')}
      >
        <SegmentedControlItem value="once">Une fois</SegmentedControlItem>
        <SegmentedControlItem value="monthly">
          <RepeatIcon aria-hidden /> Chaque mois
        </SegmentedControlItem>
      </SegmentedControl>
      {monthly && date !== '' && (
        <>
          <SegmentedControl
            fullWidth
            aria-label="À partir de"
            value={startsNext ? 'next' : 'this'}
            onValueChange={(value) => repeat.setStartsNext(value === 'next')}
          >
            <SegmentedControlItem value="this">
              Dès le {shortDay(date)}
            </SegmentedControlItem>
            <SegmentedControlItem value="next">
              Dès le {shortDay(next)}
            </SegmentedControlItem>
          </SegmentedControl>
          <p className="text-muted-foreground text-center text-sm">
            Puis {monthDayLabel(repeatDayOf(date))} de chaque mois
          </p>
        </>
      )}
    </div>
  )
}
