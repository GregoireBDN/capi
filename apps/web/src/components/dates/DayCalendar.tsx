import { DayGrid } from '@capi/ui'

/**
 * Any day until today, a page of a panel (`ChoiceField`, #1631): the app's
 * one calendar (`DayGrid`, #1655) on its white card.
 */
export function DayCalendar({
  value,
  onChange,
  today,
  max = today,
}: {
  value: string
  onChange: (day: string) => void
  /** Today in Europe/Paris: the last day offered, without a `max`. */
  today: string
  max?: string
}) {
  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-4 pt-1 pb-[calc(1rem+env(safe-area-inset-bottom))] max-[374px]:px-[6px]">
      <div className={DAY_CARD}>
        <DayGrid value={value} max={max} today={today} onPick={onChange} />
      </div>
    </div>
  )
}

/** The calendar's card: seven days of 44px fit it from 320px. */
export const DAY_CARD =
  'card-surface rounded-card mx-auto w-full max-w-[420px] p-[10px] max-[374px]:px-0'
