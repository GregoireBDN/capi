import { CheckIcon, ClockIcon, ContrastIcon, PlusIcon } from 'lucide-react'
import * as React from 'react'

import { cn } from '../lib/utils'

/* ============================================================================
 * TYPES
 * ========================================================================= */

/**
 * Where a month stands, under its name or before its amount: a shape of its
 * own, never a colour alone.
 */
type YearCalendarMark = 'done' | 'part' | 'waiting' | 'warning' | 'add'

type YearCalendarMonth = {
  /** `YYYY-MM`. */
  month: string
  /** The month in full for screen readers: « Mars 2027 : 168 € ». */
  label: string
  /** The figure under the name, already formatted (mode discret included). */
  amount?: React.ReactNode
  mark?: YearCalendarMark
  /** Nothing in this month (yet): its figure in grey, « – » without one. */
  empty?: boolean
  /** The month under way: its name in blue (over a dot when `plain`). */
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
  /**
   * To choose a month (`DayGrid`, the month picker): names alone on a card
   * the screen draws, only the chosen month a disc.
   */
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

const MARKS: Record<YearCalendarMark, React.ReactNode> = {
  done: <CheckIcon strokeWidth={2.5} className="text-primary" />,
  part: <ContrastIcon strokeWidth={2.5} className="text-primary" />,
  waiting: <ClockIcon strokeWidth={2.25} className="text-muted-foreground" />,
  add: <PlusIcon strokeWidth={2.5} className="text-primary" />,
  warning: (
    <span className="bg-warning text-warning-foreground grid size-[0.7rem] place-items-center rounded-full">
      <span className="cap-trim block text-[0.5rem] font-bold">!</span>
    </span>
  ),
}

/* ============================================================================
 * PARTS
 * ========================================================================= */

/** The name alone, on a blue disc once chosen. */
function PlainBody({ item }: { item: YearCalendarMonth }) {
  const { empty, current, selected } = item
  return (
    <span
      aria-hidden
      className={cn(
        'relative grid aspect-square w-full max-w-[2.55rem] place-items-center rounded-full',
        selected && 'bg-primary text-primary-foreground key-shadow',
      )}
    >
      <span
        className={cn(
          'cap-trim block text-[min(0.72rem,26cqi)] font-semibold',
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
    </span>
  )
}

/** The name in grey over the month's figure, its sign before the figure. */
function FigureBody({ item }: { item: YearCalendarMonth }) {
  const { mark, amount, current, selected, empty } = item
  return (
    <>
      <span
        aria-hidden
        className={cn(
          'cap-trim block text-[min(0.72rem,26cqi)] font-medium',
          nameTone(item),
          current && 'font-bold',
        )}
      >
        {shortMonthName(item.month)}
      </span>
      <span
        aria-hidden
        className={cn(
          'flex h-[0.9rem] items-center gap-1 text-[min(0.9rem,18cqi)] leading-none font-bold whitespace-nowrap tabular-nums',
          (empty || (!mark && amount === undefined)) &&
            'text-muted-foreground font-medium',
        )}
      >
        {mark && (
          <span
            data-slot="year-calendar-mark"
            data-mark={mark}
            className={cn(
              'grid shrink-0 place-items-center',
              amount === undefined ? '[&_svg]:size-4' : '[&_svg]:size-[0.7rem]',
              selected && '[&_svg]:text-primary-foreground',
            )}
          >
            {MARKS[mark]}
          </span>
        )}
        {/* Never a hole under a name (the owner, 2027-01-02). */}
        {amount ?? (mark ? null : '–')}
      </span>
    </>
  )
}

function nameTone({ selected, current }: YearCalendarMonth): string {
  if (selected) return 'text-primary-foreground/85'
  return current ? 'text-primary' : 'text-muted-foreground'
}

const PLAIN = 'flex w-full flex-col items-center rounded-2xl text-foreground'
const CARD =
  'flex min-h-[3.3rem] w-full flex-col items-start justify-center gap-2 rounded-[0.9rem] pl-[min(0.7rem,12cqi)] text-left disabled:opacity-100'
const TAPPED =
  'focus-visible:ring-ring/50 outline-none transition-transform duration-150 ease-out focus-visible:ring-[3px] active:scale-[0.96] disabled:pointer-events-none disabled:opacity-60 motion-reduce:transition-none'

/** Blue once chosen, white with something in it, else faint and flat. */
function cardLook({ selected, empty }: YearCalendarMonth): string {
  if (selected) return 'bg-primary text-primary-foreground key-shadow'
  return empty ? 'bg-card/45' : 'bg-card shadow-glass-md'
}

/** A link, a button or a plain picture, as the screen asks. */
function Month({ item, plain }: { item: YearCalendarMonth; plain: boolean }) {
  const body = plain ? <PlainBody item={item} /> : <FigureBody item={item} />
  const look = cn(plain ? PLAIN : CARD, !plain && cardLook(item))
  if (item.link) {
    return React.cloneElement(item.link, {
      className: cn(look, TAPPED),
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
        className={cn(TAPPED, look)}
      >
        {body}
      </button>
    )
  }
  return (
    <span role="img" aria-label={item.label} className={look}>
      {body}
    </span>
  )
}

/* ============================================================================
 * COMPONENT
 * ========================================================================= */

/**
 * YearCalendar
 * The one way to show a year as a calendar (#1272; « Petites cartes », #2007, the
 * owner, 2027-01-02: the rings in colours were too much): a small white card
 * a month, three a row on a phone and six on a computer, its name over its
 * figure; a month with nothing in it is faint and flat.
 * The screen says what a month carries: a figure, a sign only where there is
 * something to say, a tap. The chosen month is solid blue. `plain` is the
 * one to choose a month: names alone, without the card.
 *
 * @example
 * <YearCalendar
 *   label="À payer par mois"
 *   months={months.map((m) => ({
 *     month: m.month,
 *     label: `${formatMonth(m.month)} : ${formatWholeEuros(m.cents)}`,
 *     amount: formatWholeEuros(m.cents),
 *     selected: m.month === chosen,
 *     onSelect: () => choose(m.month),
 *   }))}
 * />
 */
function YearCalendar({
  label,
  months,
  plain = false,
  className,
  ...props
}: YearCalendarProps) {
  return (
    <ol
      data-slot="year-calendar"
      aria-label={label}
      className={cn(
        'grid',
        plain
          ? 'grid-cols-4 gap-x-1.5 gap-y-3'
          : 'grid-cols-3 gap-2 md:grid-cols-6',
        className,
      )}
      {...props}
    >
      {months.map((item) => (
        <li key={item.month} className="@container min-w-0">
          <Month item={item} plain={plain} />
        </li>
      ))}
    </ol>
  )
}

/* ============================================================================
 * EXPORTS
 * ========================================================================= */

export {
  shortMonthName,
  YearCalendar,
  type YearCalendarMark,
  type YearCalendarMonth,
  type YearCalendarProps,
}
