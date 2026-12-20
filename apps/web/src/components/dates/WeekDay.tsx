import { cn } from '@capi/ui'

/* The week of `DayStrip` (#1246, the owner's « Semaine claire »). Dates are
   UTC midnights of calendar days: formatted in UTC, never shifted. */

const format = (options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('fr-FR', { ...options, timeZone: 'UTC' })
const WEEKDAY = format({ weekday: 'short' })
const LONG_DAY = format({ weekday: 'long', day: 'numeric', month: 'short' })
const LONG_DAY_YEAR = format({
  weekday: 'long',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
})

const SHORT_DAY = format({ weekday: 'short', day: 'numeric', month: 'short' })

/** The same, short, on a narrow phone (« Dim. 20 déc. »). */
export function shortDay(date: Date): string {
  const text = SHORT_DAY.format(date)
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/**
 * The chosen day written whole, on top of the week (« Dimanche 20 déc. »),
 * its year when not this one.
 */
export function longDay(date: Date, today: string): string {
  const sameYear = String(date.getUTCFullYear()) === today.slice(0, 4)
  const text = (sameYear ? LONG_DAY : LONG_DAY_YEAR).format(date)
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/**
 * One day of the week: its weekday's letter over a plain figure, the chosen
 * day a blue disc, today in blue (no grey tiles).
 */
export function WeekDay({
  date,
  label,
  chosen,
  isToday,
  onPick,
}: {
  date: Date
  /** « Aujourd’hui », « Hier », « mer. 18 nov. ». */
  label: string
  chosen: boolean
  isToday: boolean
  onPick: () => void
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={chosen}
      aria-label={label}
      onClick={onPick}
      className="group/day flex min-w-0 flex-col items-center gap-1.5 rounded-xl py-1 outline-none"
    >
      <span
        aria-hidden
        className={cn(
          'text-[13px] leading-none font-semibold',
          chosen || isToday ? 'text-primary' : 'text-muted-foreground',
        )}
      >
        {WEEKDAY.format(date).charAt(0).toUpperCase()}
      </span>
      <span
        aria-hidden
        className={cn(
          'grid size-[42px] place-items-center rounded-full text-[19px] font-semibold tabular-nums transition-colors',
          'group-focus-visible/day:ring-ring/50 group-focus-visible/day:ring-[3px]',
          chosen && 'bg-primary text-primary-foreground',
          !chosen && 'group-hover/day:bg-muted/60',
          !chosen && (isToday ? 'text-primary' : 'text-foreground'),
        )}
      >
        {date.getUTCDate()}
      </span>
    </button>
  )
}
