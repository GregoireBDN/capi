import { CheckIcon, ClockIcon, PlusIcon } from 'lucide-react'
import * as React from 'react'

import { cn } from '../lib/utils'

/* ============================================================================
 * TYPES
 * ========================================================================= */

/** What waits or is settled in a month: always a sign, never a colour alone. */
type YearCalendarMark = 'done' | 'waiting' | 'warning' | 'add'

type YearCalendarRingPart = {
  /** Size of the part, on the scale of `ringTotal`. */
  value: number
  /** A CSS colour (a chart token). */
  color: string
}

type YearCalendarMonth = {
  /** `YYYY-MM`. */
  month: string
  /** The month in full for screen readers: « Mars 2027 : 168 € ». */
  label: string
  /** The figure under the disc, already formatted (mode discret included). */
  amount?: React.ReactNode
  /** The ring, clockwise from the top; none draws a plain disc. */
  ring?: readonly YearCalendarRingPart[]
  mark?: YearCalendarMark
  /** Nothing in this month (yet): its name alone, without a disc. */
  empty?: boolean
  /** The month under way: its name in blue over a dot. */
  current?: boolean
  /** The month chosen, on the calendars where one is. */
  selected?: boolean
  disabled?: boolean
  onSelect?: () => void
  /** Makes the month a link: an empty router link, filled by the calendar. */
  link?: React.ReactElement<LinkProps>
}

type LinkProps = {
  className?: string
  children?: React.ReactNode
  'aria-label'?: string
}

type YearCalendarProps = Omit<React.ComponentProps<'ol'>, 'children'> & {
  /** What the calendar shows, for screen readers: « À payer par mois ». */
  label: string
  /** Twelve months, in order; they may start in any month. */
  months: readonly YearCalendarMonth[]
  /** The value of a full ring (default 1). */
  ringTotal?: number
  /** Inside a card (`DayGrid`): names alone, only the chosen month a disc. */
  plain?: boolean
}

/* ============================================================================
 * HELPERS
 * ========================================================================= */

const NAMES = [
  'Janv',
  'Févr',
  'Mars',
  'Avr',
  'Mai',
  'Juin',
  'Juil',
  'Août',
  'Sept',
  'Oct',
  'Nov',
  'Déc',
]

/** `2027-09` → « Sept ». */
function shortMonthName(month: string): string {
  return NAMES[Number(month.slice(5, 7)) - 1] ?? ''
}

type RingArc = { start: number; share: number; color: string }

/** The parts as arcs of the ring, one after the other, never past a full turn. */
function ringArcs(
  parts: readonly YearCalendarRingPart[],
  total: number,
): RingArc[] {
  let start = 0
  const arcs: RingArc[] = []
  for (const { value, color } of parts) {
    const share = Math.min(Math.max(value / total, 0), 1 - start)
    if (!(share > 0)) continue
    arcs.push({ start, share, color })
    start += share
  }
  return arcs
}

/** The ring's radius and length in a 56-unit box, its stroke 5 wide. */
const RADIUS = 25
const LENGTH = 2 * Math.PI * RADIUS

const MARKS: Record<
  YearCalendarMark,
  { icon: React.ReactNode; className: string }
> = {
  done: {
    icon: <CheckIcon strokeWidth={3.5} />,
    className: 'bg-chart-income text-white',
  },
  waiting: {
    icon: <ClockIcon strokeWidth={2.5} />,
    className: 'bg-muted text-muted-foreground',
  },
  warning: {
    icon: <span className="cap-trim block text-[0.55rem] font-bold">!</span>,
    className: 'bg-warning text-warning-foreground',
  },
  add: {
    icon: <PlusIcon strokeWidth={3} />,
    className: 'bg-primary text-primary-foreground',
  },
}

/* ============================================================================
 * PARTS
 * ========================================================================= */

function Ring({ arcs }: { arcs: readonly RingArc[] }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 56 56"
      fill="none"
      strokeWidth={5}
      className="absolute inset-0 size-full -rotate-90"
    >
      <circle cx="28" cy="28" r={RADIUS} className="stroke-glass-fill" />
      {arcs.map(({ start, share, color }) => (
        <circle
          key={start}
          cx="28"
          cy="28"
          r={RADIUS}
          stroke={color}
          strokeDasharray={`${share * LENGTH} ${LENGTH}`}
          strokeDashoffset={-start * LENGTH}
          strokeLinecap={arcs.length === 1 && share < 1 ? 'round' : 'butt'}
        />
      ))}
    </svg>
  )
}

function Mark({ mark }: { mark: YearCalendarMark }) {
  const { icon, className } = MARKS[mark]
  return (
    <span
      data-slot="year-calendar-mark"
      data-mark={mark}
      className={cn(
        'absolute -top-0.5 -right-0.5 grid size-[0.82rem] place-items-center rounded-full [&_svg]:size-[0.55rem]',
        className,
      )}
    >
      {icon}
    </span>
  )
}

/** The disc behind a month: blue when chosen, white when it holds something. */
function discLook(
  { selected, empty }: YearCalendarMonth,
  plain: boolean,
): string | undefined {
  if (selected) return 'bg-primary text-primary-foreground key-shadow'
  return empty || plain ? undefined : 'bg-card shadow-glass-sm'
}

function MonthBody({
  item,
  ringTotal,
  plain,
}: {
  item: YearCalendarMonth
  ringTotal: number
  plain: boolean
}) {
  const { empty, current, selected } = item
  return (
    <>
      <span
        aria-hidden
        className={cn(
          'relative grid aspect-square w-full max-w-[2.55rem] place-items-center rounded-full @min-[120px]:max-w-[3.2rem]',
          discLook(item, plain),
        )}
      >
        {!selected && !empty && item.ring && (
          <Ring arcs={ringArcs(item.ring, ringTotal)} />
        )}
        <span
          className={cn(
            'cap-trim block text-[min(0.66rem,24cqi)] font-semibold @min-[120px]:text-[0.8rem]',
            !selected && empty && 'text-muted-foreground font-medium',
            !selected && current && 'text-primary',
          )}
        >
          {shortMonthName(item.month)}
        </span>
        {current && (
          <span
            data-slot="year-calendar-current"
            className={cn(
              'absolute bottom-[20%] size-[0.22rem] rounded-full',
              selected ? 'bg-primary-foreground' : 'bg-primary',
            )}
          />
        )}
        {item.mark && <Mark mark={item.mark} />}
      </span>
      {item.amount !== undefined && (
        <span
          aria-hidden
          className={cn(
            // Sized on the month: « +12 345 € » stays in it at 320px.
            'text-[min(0.66rem,21cqi)] leading-none font-bold whitespace-nowrap tabular-nums @min-[120px]:text-[0.8rem]',
            selected && 'text-primary',
          )}
        >
          {item.amount}
        </span>
      )}
    </>
  )
}

const MONTH =
  'flex w-full flex-col items-center gap-1.5 rounded-2xl text-foreground'
const TAPPED =
  'focus-visible:ring-ring/50 outline-none transition-transform duration-150 ease-out focus-visible:ring-[3px] active:scale-[0.96] disabled:pointer-events-none disabled:opacity-60 motion-reduce:transition-none'

/** A link, a button or a plain picture, as the screen asks. */
function Month({
  item,
  ringTotal,
  plain,
}: {
  item: YearCalendarMonth
  ringTotal: number
  plain: boolean
}) {
  const body = <MonthBody item={item} ringTotal={ringTotal} plain={plain} />
  if (item.link) {
    return React.cloneElement(item.link, {
      className: cn(MONTH, TAPPED),
      'aria-label': item.label,
      children: body,
    })
  }
  if (item.onSelect) {
    return (
      <button
        type="button"
        disabled={item.disabled}
        aria-pressed={item.selected}
        aria-current={item.current ? 'date' : undefined}
        aria-label={item.label}
        onClick={item.onSelect}
        className={cn(MONTH, TAPPED)}
      >
        {body}
      </button>
    )
  }
  return (
    <span role="img" aria-label={item.label} className={MONTH}>
      {body}
    </span>
  )
}

/* ============================================================================
 * COMPONENT
 * ========================================================================= */

/**
 * YearCalendar
 * The one way to show a year as a calendar (#1272, the owner's « A ·
 * Anneaux »): twelve round months, four a row on every screen. The screen
 * says what a month carries: a ring (how much, or its parts), a figure
 * under it, a sign (✓, !, a clock, +), a tap. Empty, current and chosen
 * months look the same everywhere. On a page it sits on the page itself,
 * never in a card (#1488): a month's disc carries its own light shadow.
 *
 * @example
 * <YearCalendar
 *   label="À payer par mois"
 *   ringTotal={max}
 *   months={months.map((m) => ({
 *     month: m.month,
 *     label: `${formatMonth(m.month)} : ${formatWholeEuros(m.cents)}`,
 *     amount: formatWholeEuros(m.cents),
 *     ring: [{ value: m.cents, color: 'var(--chart-expense)' }],
 *     selected: m.month === chosen,
 *     onSelect: () => choose(m.month),
 *   }))}
 * />
 */
function YearCalendar({
  label,
  months,
  ringTotal = 1,
  plain = false,
  className,
  ...props
}: YearCalendarProps) {
  return (
    <ol
      data-slot="year-calendar"
      aria-label={label}
      className={cn('grid grid-cols-4 gap-x-1.5 gap-y-3', className)}
      {...props}
    >
      {months.map((item) => (
        <li key={item.month} className="@container min-w-0">
          <Month item={item} ringTotal={ringTotal} plain={plain} />
        </li>
      ))}
    </ol>
  )
}

/* ============================================================================
 * EXPORTS
 * ========================================================================= */

export {
  ringArcs,
  shortMonthName,
  YearCalendar,
  type YearCalendarMark,
  type YearCalendarMonth,
  type YearCalendarProps,
  type YearCalendarRingPart,
}
