import { cn } from '@capi/ui'
import type { Tester } from '@capi/shared/usage-reading'
import { Bead } from './bead'
import { HOUR } from './days'

/** Under this share a filled card would look empty. */
const LEAST_FILL = 0.12
/** Faces a card has room for; past it, two and « +3 ». */
const FACES = 4
const FACE_SIZE = 22
const PERCENT = 100

/** One day of `MonthDays`; without minutes, a day out of the count. */
export function DayCell({
  day,
  minutes,
  share = 0,
  people = [],
  today = false,
}: {
  day: string
  minutes?: number
  /** Of the longest day: how full the card is. */
  share?: number
  people?: readonly Tester[]
  today?: boolean
}) {
  const out = minutes === undefined
  const came = !out && minutes > 0
  return (
    <div
      aria-hidden
      className={cn(
        'relative flex h-[74px] flex-col items-center justify-between overflow-hidden rounded-[12px] px-1 py-1.5 @min-[680px]:h-[102px] @min-[680px]:items-stretch @min-[680px]:rounded-[18px] @min-[680px]:p-2',
        came ? 'bg-card shadow-glass-sm' : 'text-muted-foreground',
        !came && !out && 'bg-card/45',
        out && 'opacity-45',
      )}
    >
      {came && (
        <i
          className="absolute inset-x-0 bottom-0 bg-[color-mix(in_oklab,var(--primary)_30%,var(--card))]"
          style={{ height: `${Math.max(LEAST_FILL, share) * PERCENT}%` }}
        />
      )}
      <span className="relative flex items-start justify-between">
        <span
          className={cn(
            'grid h-[22px] min-w-[22px] place-items-center rounded-full text-xs font-medium whitespace-nowrap',
            today && 'bg-primary text-primary-foreground px-1',
          )}
        >
          <span className="cap-trim">{Number(day.slice(-2))}</span>
        </span>
        <Faces people={people} />
      </span>
      {came && <Minutes minutes={minutes} />}
    </div>
  )
}

function Faces({ people }: { people: readonly Tester[] }) {
  const shown = people.slice(0, people.length > FACES ? FACES - 2 : FACES)
  const more = people.length - shown.length
  return (
    <span className="hidden items-center @min-[680px]:flex">
      {shown.map((tester) => (
        <Bead
          key={tester.id}
          tester={tester}
          size={FACE_SIZE}
          ring
          still
          className="-ml-1"
        />
      ))}
      {more > 0 && (
        <span className="ml-1.5 text-xs font-semibold">+{more}</span>
      )}
    </span>
  )
}

/** « 23 min », « 1 h 05 »; on a phone the unit of the minutes is left out. */
function Minutes({ minutes }: { minutes: number }) {
  const hours = Math.floor(minutes / HOUR)
  return (
    <span
      className={cn(
        'font-figure relative leading-none whitespace-nowrap @min-[680px]:px-0.5 @min-[680px]:text-[32px]',
        // « 1 h 51 » stays in its card at 320px.
        hours > 0 ? 'text-[16px] @min-[330px]:text-[19px]' : 'text-[22px]',
      )}
    >
      {hours > 0 ? (
        <>
          {hours}
          <Unit>h</Unit>
          {String(minutes % HOUR).padStart(2, '0')}
        </>
      ) : (
        <>
          {minutes}
          <Unit className="hidden @min-[680px]:inline">min</Unit>
        </>
      )}
    </span>
  )
}

function Unit({
  children,
  className,
}: {
  children: string
  className?: string
}) {
  return (
    <span className={cn('mx-[0.12em] text-[0.62em] font-medium', className)}>
      {children}
    </span>
  )
}
