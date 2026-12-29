import { cn } from '@capi/ui'
import { READING_DAYS, sum } from '@capi/shared/usage-reading'
import type { Tester } from '@capi/shared/usage-reading'
import { useBubble } from './bubble'
import type { Said } from './bubble'
import { colorOf } from './bead'
import { dayName, length } from './days'

export interface Day {
  /** Its place among the days read, today last. */
  at: number
  minutes: number
}

/** The last `count` days, today first. */
export function lastDays(people: readonly Tester[], count: number): Day[] {
  return Array.from({ length: count }, (_, i) => READING_DAYS - 1 - i).map(
    (at) => ({ at, minutes: sum(people.map((t) => t.minutes[at])) }),
  )
}

/** Who came that day, the longest first, for the bubble. */
export const whoCame = (people: readonly Tester[], at: number): Said['rows'] =>
  people
    .filter((t) => t.minutes[at] > 0)
    .sort((a, b) => b.minutes[at] - a.minutes[at])
    .map((t) => ({
      name: t.name,
      value: length(t.minutes[at]),
      color: colorOf(t),
    }))

/**
 * Time by day, a line a day, its bar lying down (the owner, 2026-12-29: « je
 * mettrai en horizontal chaque barre »).
 */
export function DayRows({
  days,
  today,
  label,
  who,
}: {
  days: readonly Day[]
  today: string
  label: string
  /** In the bubble at the pointer; no bubble without it. */
  who?: (day: Day) => Said['rows']
}) {
  const { box, over, bubble, on } = useBubble()
  const most = Math.max(...days.map((day) => day.minutes), 1)
  return (
    <div ref={box} className="relative">
      <ul
        aria-label={label}
        className="bg-card shadow-glass-md rounded-card px-1 py-2"
      >
        {days.map((day) => (
          <li
            key={day.at}
            {...(who &&
              day.minutes > 0 &&
              over(String(day.at), {
                title: dayName(today, day.at),
                rows: who(day),
              }))}
            className={cn(
              'grid grid-cols-[4.6rem_minmax(0,1fr)_3.4rem] items-center gap-x-3 px-2.5 py-1.5 text-sm transition-opacity max-[360px]:grid-cols-[1fr_auto] max-[360px]:gap-y-1.5',
              on !== null && on !== String(day.at) && 'opacity-55',
            )}
          >
            <DayLine day={day} today={today} most={most} />
          </li>
        ))}
      </ul>
      {bubble}
    </div>
  )
}

function DayLine({
  day,
  today,
  most,
}: {
  day: Day
  today: string
  most: number
}) {
  const came = day.minutes > 0
  return (
    <>
      <span
        className={cn(
          'whitespace-nowrap first-letter:uppercase',
          came ? 'font-medium' : 'text-muted-foreground',
        )}
      >
        {dayName(today, day.at)}
      </span>
      {/* Under its day on a very narrow phone, else too short to compare. */}
      <span
        aria-hidden
        className="flex h-3.5 items-center max-[360px]:order-last max-[360px]:col-span-2"
      >
        <i
          className={cn(
            'rounded-full',
            came ? 'bg-primary h-full min-w-3.5' : 'bg-foreground/12 h-1 w-3.5',
          )}
          style={came ? { width: `${(day.minutes / most) * 100}%` } : undefined}
        />
      </span>
      <span
        className={cn(
          'text-right whitespace-nowrap',
          came
            ? 'font-figure text-[1.2rem] leading-none'
            : 'text-muted-foreground',
        )}
      >
        {came ? length(day.minutes) : '–'}
      </span>
    </>
  )
}
