import { Calendar } from '@capi/ui'
import { fr } from 'react-day-picker/locale'
import { useState } from 'react'
import { fromLocal, MonthHead } from './MonthHead'

/* Calendar days as `YYYY-MM-DD`; the date picker's own dates are local
   midnights, never through a time zone. */

function toLocal(day: string): Date {
  const [year, month, date] = day.split('-').map(Number)
  return new Date(year, month - 1, date)
}

/** The first of the day's month, as the picker reads it. */
export function monthOf(day: string): Date {
  const date = toLocal(day)
  return new Date(date.getFullYear(), date.getMonth(), 1)
}

/**
 * Any day until today, a page of a panel (`ChoiceField`, #1631): ‹ ›, the
 * month and the year to choose in lists, then the month's days.
 */
export function DayCalendar({
  value,
  onChange,
  today,
}: {
  value: string
  onChange: (day: string) => void
  /** Today in Europe/Paris: the last day offered. */
  today: string
}) {
  const [month, setMonth] = useState(() => monthOf(value || today))
  return (
    <div className="mx-auto flex min-h-0 w-full max-w-[452px] flex-1 flex-col gap-1.5 px-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
      <div className="flex min-h-[44px] items-center gap-1">
        <MonthHead month={month} onMonth={setMonth} today={today} distant />
      </div>
      <MonthDays
        value={value}
        month={month}
        onMonth={setMonth}
        today={today}
        onPick={onChange}
      />
    </div>
  )
}

/** The days of one month, today the last one that can be chosen. */
export function MonthDays({
  value,
  month,
  onMonth,
  today,
  onPick,
}: {
  value: string
  month: Date
  onMonth: (month: Date) => void
  today: string
  onPick: (day: string) => void
}) {
  return (
    <>
      <Calendar
        mode="single"
        locale={fr}
        required
        selected={value ? toLocal(value) : undefined}
        month={month}
        onMonthChange={onMonth}
        hideNavigation
        endMonth={toLocal(today)}
        disabled={{ after: toLocal(today) }}
        onSelect={(date: Date) => onPick(fromLocal(date))}
        // The width of a phone at most, so a whole month shows in a dialog
        // too (#398); px, as the app's root is 22px. Round days of 46px
        // (#398 feedback), drawn by the Calendar (#488): the chosen one
        // filled, today ringed, the days to come faded and struck through.
        className="min-h-0 w-full flex-1 bg-transparent p-0 [--cell-size:50px] [--day-text:20px]"
        // The first row starts with the end of the month before, never
        // blank; every week is drawn, the days to come too, plainly not
        // to pick (#398 feedback).
        showOutsideDays
        classNames={{
          // Even rows sharing the height (48 to 76px), a 46px round day
          // centred in each, the figures large (the owner's request).
          month: 'rdp-month flex w-full flex-1 flex-col gap-1',
          weekdays: 'rdp-weekdays flex h-[32px] items-center',
          week: 'rdp-week flex max-h-[76px] min-h-[48px] w-full flex-1',
          root: 'rdp-root flex h-full w-full flex-col',
          months: 'rdp-months flex flex-1 flex-col',
          month_grid: 'rdp-month_grid flex w-full flex-1 flex-col',
          weeks: 'rdp-weeks flex flex-1 flex-col',
          month_caption: 'hidden',
          weekday:
            'flex-1 text-center text-[14px] font-semibold uppercase text-muted-foreground select-none',
        }}
      />
      <p className="text-muted-foreground pb-1 text-center text-[14px]">
        Les jours à venir ne se choisissent pas.
      </p>
    </>
  )
}
