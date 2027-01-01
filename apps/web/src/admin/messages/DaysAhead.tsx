import { DayGrid } from '@capi/ui'
import { currentDay } from '@capi/shared/calendar'

/** A day from `from` to `to`, both offered. */
export function DaysAhead({
  value,
  from,
  to,
  onPick,
}: {
  value: string
  from: string
  to: string
  onPick: (day: string) => void
}) {
  return (
    <div className="card-surface rounded-card p-2.5">
      <DayGrid
        value={value}
        min={from}
        max={to}
        today={currentDay()}
        onPick={onPick}
        className="mx-auto max-w-[400px]"
      />
    </div>
  )
}
