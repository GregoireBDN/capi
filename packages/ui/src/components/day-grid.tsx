'use client'

import {
  formatMonth,
  formatShortMonth,
  shiftMonth,
} from '@capi/shared/calendar'
import {
  monthRange,
  monthWithin,
  openingMonth,
  type DayBounds,
} from '@capi/shared/day-grid'
import {
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  type LucideIcon,
} from 'lucide-react'
import * as React from 'react'
import { fr } from 'react-day-picker/locale'

import { dayToLocalDate, localDateToDay } from '../lib/calendar-day'
import { cn } from '../lib/utils'
import { Calendar } from './calendar'
import { YearCalendar } from './year-calendar'

/* ============================================================================
 * TYPES
 * ========================================================================= */

type DayGridProps = DayBounds & {
  /** The chosen day (`YYYY-MM-DD`), `""` when none. */
  value: string
  onPick: (day: string) => void
  /** Today in Europe/Paris. */
  today: string
  /** The chosen day takes the focus as it opens (a popover, a sheet). */
  autoFocus?: boolean
  /** One more key after ‹ › (the week's, which closes the calendar). */
  end?: React.ReactNode
  className?: string
}

type MonthSpan = { first: string; last: string }

const YEAR = 12

const WEEKDAY_LETTER = new Intl.DateTimeFormat('fr-FR', { weekday: 'narrow' })

/* ============================================================================
 * PARTS
 * ========================================================================= */

function TurnKey({
  label,
  icon: Icon,
  disabled,
  onClick,
}: {
  label: string
  icon: LucideIcon
  disabled: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className="grid size-[44px] shrink-0 place-items-center rounded-full bg-primary/12 text-primary transition outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 active:scale-90 disabled:pointer-events-none disabled:opacity-35 motion-reduce:transition-none"
    >
      <Icon aria-hidden className="size-[20px]" strokeWidth={2.4} />
    </button>
  )
}

/** « Décembre 2026 ⌄ », which opens the months, then ‹ ›. */
function GridHead({
  month,
  span,
  choosing,
  onChoosing,
  onMonth,
  end,
}: {
  month: string
  span: MonthSpan
  /** The months are shown: the year alone, and ‹ › turn years. */
  choosing: boolean
  onChoosing: (choosing: boolean) => void
  onMonth: (month: string) => void
  end?: React.ReactNode
}) {
  const unit = choosing ? 'Année' : 'Mois'
  const size = choosing ? 4 : 7
  const before = month.slice(0, size) <= span.first.slice(0, size)
  const after = month.slice(0, size) >= span.last.slice(0, size)
  const turn = (by: number) =>
    onMonth(monthWithin(shiftMonth(month, choosing ? by * YEAR : by), span))
  const name = choosing ? month.slice(0, 4) : formatMonth(month)
  return (
    <div className="flex items-center gap-1.5">
      <button
        type="button"
        aria-expanded={choosing}
        aria-label={
          choosing ? `${name}, revenir aux jours` : `${name}, changer de mois`
        }
        onClick={() => onChoosing(!choosing)}
        className="flex h-[44px] min-w-0 items-center gap-1.5 rounded-control px-2 text-[20px] font-bold whitespace-nowrap outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 @max-[325px]:text-[18px]"
      >
        {choosing ? (
          name
        ) : (
          <>
            <span className={end ? '@max-[345px]:hidden' : undefined}>
              {name}
            </span>
            {end && (
              <span className="hidden first-letter:uppercase @max-[345px]:block">
                {formatShortMonth(month)}
              </span>
            )}
          </>
        )}
        <ChevronDownIcon
          aria-hidden
          strokeWidth={3}
          className={cn(
            'size-[15px] shrink-0 text-primary transition-transform motion-reduce:transition-none',
            choosing && 'rotate-180',
          )}
        />
      </button>
      <span aria-live="polite" className="sr-only">
        {name}
      </span>
      <div className="ml-auto flex items-center gap-1.5">
        <TurnKey
          label={choosing ? 'Année précédente' : 'Mois précédent'}
          icon={ChevronLeftIcon}
          disabled={before}
          onClick={() => turn(-1)}
        />
        <TurnKey
          label={`${unit} ${choosing ? 'suivante' : 'suivant'}`}
          icon={ChevronRightIcon}
          disabled={after}
          onClick={() => turn(1)}
        />
        {end}
      </div>
    </div>
  )
}

function MonthsOfYear({
  month,
  today,
  span,
  onPick,
}: {
  month: string
  today: string
  span: MonthSpan
  onPick: (month: string) => void
}) {
  const year = month.slice(0, 4)
  return (
    <YearCalendar
      plain
      label={`Mois de ${year}`}
      className="h-full content-evenly"
      months={Array.from({ length: YEAR }, (_, index) => {
        const own = `${year}-${String(index + 1).padStart(2, '0')}`
        const out = own < span.first || own > span.last
        return {
          month: own,
          label: formatMonth(own),
          empty: out,
          disabled: out,
          current: own === today.slice(0, 7),
          selected: own === month,
          onSelect: () => onPick(own),
        }
      })}
    />
  )
}

/* ============================================================================
 * COMPONENT
 * ========================================================================= */

/**
 * DayGrid
 * The one calendar where a day is chosen (#1655, the owner's « Chiffres
 * seuls »): plain figures, a blue disc for the chosen day alone, today in
 * blue over a dot, pale days out of reach, no day of another month. The
 * month's name opens the twelve months, where ‹ › turn the years. Always six
 * weeks tall, so nothing under it moves. It draws no card: what holds it
 * does. Seven days of 44px need 308px.
 */
function DayGrid({
  value,
  onPick,
  today,
  min,
  max,
  autoFocus,
  end,
  className,
}: DayGridProps) {
  const [month, setMonth] = React.useState(() =>
    openingMonth(value, today, { min, max }),
  )
  const [choosing, setChoosing] = React.useState(false)
  const span = monthRange(today, { min, max })
  const firstOf = (own: string) => dayToLocalDate(`${own}-01`)

  return (
    <div
      data-slot="day-grid"
      className={cn('@container flex w-full flex-col gap-2', className)}
    >
      <GridHead
        month={month}
        span={span}
        choosing={choosing}
        onChoosing={setChoosing}
        onMonth={setMonth}
        end={end}
      />
      {/* The weekdays and six weeks. */}
      <div className="h-[304px]">
        {choosing ? (
          <MonthsOfYear
            month={month}
            today={today}
            span={span}
            onPick={(own) => {
              setMonth(own)
              setChoosing(false)
            }}
          />
        ) : (
          <Calendar
            mode="single"
            locale={fr}
            autoFocus={autoFocus}
            today={dayToLocalDate(today)}
            selected={value ? dayToLocalDate(value) : undefined}
            month={firstOf(month)}
            onMonthChange={(date) => setMonth(localDateToDay(date).slice(0, 7))}
            // « L M M J V S D », read in full by a screen reader.
            formatters={{
              formatWeekdayName: (date) =>
                WEEKDAY_LETTER.format(date).toUpperCase(),
            }}
            hideNavigation
            showOutsideDays={false}
            startMonth={firstOf(span.first)}
            endMonth={firstOf(span.last)}
            disabled={[
              ...(min ? [{ before: dayToLocalDate(min) }] : []),
              ...(max ? [{ after: dayToLocalDate(max) }] : []),
            ]}
            // A second tap on the chosen day keeps it.
            onSelect={(date: Date | undefined) =>
              onPick(date ? localDateToDay(date) : value)
            }
            className="w-full bg-transparent p-0 [--cell-size:44px] [--day-text:19px]"
            classNames={{
              root: 'rdp-root w-full',
              month: 'rdp-month flex w-full flex-col',
              month_caption: 'hidden',
              weekdays: 'rdp-weekdays flex h-[28px]',
              weekday:
                'rdp-weekday flex-1 text-center text-[14px] font-semibold text-muted-foreground uppercase select-none',
              week: 'rdp-week flex h-[46px] w-full',
            }}
          />
        )}
      </div>
    </div>
  )
}

/* ============================================================================
 * EXPORTS
 * ========================================================================= */

export { DayGrid, type DayGridProps }
