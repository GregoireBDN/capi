import { Calendar } from '@capi/ui'
import { dayToLocalDate, localDateToDay } from '@capi/ui/lib/calendar-day'
import { useState } from 'react'
import { fr } from 'react-day-picker/locale'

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
  const [month, setMonth] = useState(() => dayToLocalDate(value))
  const [first, last] = [dayToLocalDate(from), dayToLocalDate(to)]
  return (
    <div className="card-surface rounded-card p-2">
      <Calendar
        mode="single"
        locale={fr}
        required
        selected={dayToLocalDate(value)}
        month={month}
        onMonthChange={setMonth}
        startMonth={first}
        endMonth={last}
        disabled={[{ before: first }, { after: last }]}
        onSelect={(date: Date) => onPick(localDateToDay(date))}
        className="mx-auto w-full max-w-[400px] bg-transparent p-0 [--cell-size:44px] [&_.rdp-caption_label]:first-letter:uppercase"
        classNames={{ root: 'rdp-root w-full' }}
      />
    </div>
  )
}
