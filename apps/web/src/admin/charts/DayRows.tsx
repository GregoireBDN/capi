import { cn } from '@capi/ui'
import type { SharedDay, TesterDay } from '@capi/shared/usage-reading'
import { colorOf } from './bead'
import { useBubble } from './bubble'
import type { Said } from './bubble'
import { dayName, length } from './days'

/** Who came that day, for the bubble. */
const peopleOf = (day: SharedDay): Said['rows'] =>
  day.who.map(({ tester, minutes }) => ({
    name: tester.name,
    value: length(minutes),
    color: colorOf(tester),
  }))

/** The longest day, the bar the others are compared with. */
export const longest = (days: readonly TesterDay[]) =>
  Math.max(...days.map((day) => day.minutes), 1)

/**
 * Time by day, a line a day, its bar lying down (the owner, 2026-12-29: « je
 * mettrai en horizontal chaque barre »).
 */
export function DayRows({
  days,
  today,
  label,
  most = longest(days),
  nameOf = dayName,
}: {
  /** With who came, the bubble at the pointer names them. */
  days: readonly (TesterDay | SharedDay)[]
  today: string
  label: string
  most?: number
  nameOf?: (today: string, day: string) => string
}) {
  const { box, over, bubble, on } = useBubble()
  return (
    <div ref={box} className="relative">
      <ul
        aria-label={label}
        className="bg-card shadow-glass-md rounded-card px-1 py-2"
      >
        {days.map((row) => (
          <li
            key={row.day}
            {...('who' in row &&
              row.minutes > 0 &&
              over(row.day, {
                title: nameOf(today, row.day),
                rows: peopleOf(row),
              }))}
            className={cn(
              'grid grid-cols-[4.6rem_minmax(0,1fr)_3.4rem] items-center gap-x-3 px-2.5 py-1.5 text-sm transition-opacity max-[360px]:grid-cols-[1fr_auto] max-[360px]:gap-y-1.5',
              on !== null && on !== row.day && 'opacity-55',
            )}
          >
            <DayLine
              name={nameOf(today, row.day)}
              minutes={row.minutes}
              most={most}
            />
          </li>
        ))}
      </ul>
      {bubble}
    </div>
  )
}

function DayLine({
  name,
  minutes,
  most,
}: {
  name: string
  minutes: number
  most: number
}) {
  const came = minutes > 0
  return (
    <>
      <span
        className={cn(
          'whitespace-nowrap first-letter:uppercase',
          came ? 'font-medium' : 'text-muted-foreground',
        )}
      >
        {name}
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
          style={came ? { width: `${(minutes / most) * 100}%` } : undefined}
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
        {came ? length(minutes) : '–'}
      </span>
    </>
  )
}
