import { Button, cn } from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import {
  CalendarIcon,
  CalendarRangeIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
} from 'lucide-react'
import { useState } from 'react'
import type { ReactNode } from 'react'
import { currentMonth, formatMonth, shiftMonth } from '#/lib/calendar'
import { coverageQuery } from './coverage'

const shortMonth = new Intl.DateTimeFormat('fr-FR', {
  month: 'short',
  timeZone: 'UTC',
})

/** `1` → "janv." */
function monthAbbreviation(monthNumber: number): string {
  return shortMonth.format(new Date(Date.UTC(2000, monthNumber - 1, 1)))
}

/** Oldest year the picker offers when there is no data before it. */
const YEARS_BACK = 5

export interface MonthShortcut {
  label: string
  month: string
}

/**
 * The shortcuts under the picker: the latest month reachable ("Mois en
 * cours", or "Mois dernier" on the pages that stop at the previous one) and,
 * when the data stops earlier, the month it stops in ("Dernières données").
 */
export function monthShortcuts({
  max,
  current,
  defaultMonth,
}: {
  max: string
  current: string
  defaultMonth: string | undefined
}): MonthShortcut[] {
  // Months to come are offered too (a budget's « À partir de », #1265).
  if (max > current) return [{ label: 'Mois en cours', month: current }]
  const shortcuts: MonthShortcut[] = [
    {
      label:
        max === current
          ? 'Mois en cours'
          : max === shiftMonth(current, -1)
            ? 'Mois dernier'
            : formatMonth(max),
      month: max,
    },
  ]
  if (defaultMonth !== undefined && defaultMonth < max) {
    shortcuts.push({ label: 'Dernières données', month: defaultMonth })
  }
  return shortcuts
}

/** « Toute l’année » in the picker: the year shown in the grid, chosen. */
export interface WholeYearEntry {
  /** The page shows a whole year now (Bilan's year). */
  selected: boolean
  onSelect: (year: number) => void
}

export interface MonthPickerPanelProps {
  month: string
  max: string
  /** Reopening starts again from the month shown. */
  open: boolean
  onSelect: (month: string) => void
  allDates?: { selected: boolean; onSelect: () => void }
  /**
   * « Toute l’année 2026 » beside the shortcuts (Bilan, the owner's « A ·
   * Dans le choix du mois », 2026-12-18): the page's one way to its year.
   */
  wholeYear?: WholeYearEntry
  /**
   * The phone's bottom sheet (the owner's « A · Cartes », 2026-12-18): the
   * months as 60px white cards, the year big in the figures' font between
   * round blue ‹ ›, the shortcuts side by side at the bottom, under the
   * thumb.
   */
  large?: boolean
}

interface MonthGridProps {
  /** The month filled; none when the whole year is shown (Bilan). */
  selected: string | undefined
  max: string
  monthsWithData: ReadonlySet<string>
  firstYear: number
  /** The year shown, browsed with its ‹ › (`PickerBody` keeps it). */
  year: number
  onYearChange: (year: number) => void
  onSelect: (month: string) => void
  large: boolean
}

/** ‹ or › of the year: a ghost key in the popover, a blue disc in the sheet. */
function YearKey({
  label,
  disabled,
  large,
  onClick,
  children,
}: {
  label: string
  disabled: boolean
  large: boolean
  onClick: () => void
  children: ReactNode
}) {
  if (!large) {
    return (
      <Button
        variant="secondary"
        ghost
        iconOnly
        aria-label={label}
        disabled={disabled}
        onClick={onClick}
      >
        {children}
      </Button>
    )
  }
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="bg-month-band text-primary focus-visible:ring-ring/50 grid size-[1.8rem] place-items-center rounded-full outline-none focus-visible:ring-[3px] active:scale-95 disabled:opacity-35 [&_svg]:size-[0.9rem]"
    >
      {children}
    </button>
  )
}

/** The tile's look: chosen, this month (ringed), with data, or later. */
function tileClass({
  selected,
  hasData,
  now,
  large,
}: {
  selected: boolean
  hasData: boolean
  now: boolean
  large: boolean
}) {
  return cn(
    'relative flex flex-col items-center justify-center capitalize transition-colors outline-none',
    'focus-visible:ring-ring/50 focus-visible:ring-[3px]',
    'disabled:pointer-events-none disabled:opacity-40',
    large
      ? 'card-surface min-h-[2.75rem] rounded-control text-[0.8rem] font-semibold active:scale-[0.97] disabled:bg-transparent disabled:shadow-none'
      : 'min-h-8 rounded-md text-sm',
    selected
      ? 'bg-primary text-primary-foreground key-shadow font-semibold'
      : hasData
        ? cn(
            'text-foreground',
            large ? 'font-semibold' : 'font-medium hover:bg-muted',
          )
        : cn('text-muted-foreground', !large && 'hover:bg-muted'),
    now && !selected && 'ring-primary ring-2 ring-inset',
  )
}

/** One year of months, the selected one filled, those with data marked. */
function MonthGrid({
  selected: selectedMonth,
  max,
  monthsWithData,
  firstYear,
  year,
  onYearChange: setYear,
  onSelect,
  large,
}: MonthGridProps) {
  const maxYear = Number(max.slice(0, 4))
  const minYear = Math.min(firstYear, year)
  const now = currentMonth()

  return (
    <div className={large ? 'space-y-3' : 'space-y-2'}>
      <div className="flex items-center justify-between gap-1">
        <YearKey
          label="Année précédente"
          large={large}
          disabled={year <= minYear}
          onClick={() => setYear(year - 1)}
        >
          <ChevronLeftIcon />
        </YearKey>
        <p
          className={cn(
            'font-semibold tabular-nums',
            large ? 'font-figure text-[1.8rem] leading-none' : 'text-base',
          )}
          aria-live="polite"
        >
          {year}
        </p>
        <YearKey
          label="Année suivante"
          large={large}
          disabled={year >= maxYear}
          onClick={() => setYear(year + 1)}
        >
          <ChevronRightIcon />
        </YearKey>
      </div>
      <div
        className={cn('grid grid-cols-3', large ? 'gap-2' : 'gap-1.5')}
        role="group"
        aria-label={`Mois de ${year}`}
      >
        {Array.from({ length: 12 }, (_, index) => {
          const value = `${year}-${String(index + 1).padStart(2, '0')}`
          const selected = value === selectedMonth
          const hasData = monthsWithData.has(value)
          return (
            <button
              key={value}
              type="button"
              disabled={value > max}
              aria-pressed={selected}
              aria-current={value === now ? 'date' : undefined}
              aria-label={`${formatMonth(value)}${hasData ? ', avec des opérations' : ''}`}
              onClick={() => onSelect(value)}
              className={tileClass({
                selected,
                hasData,
                now: value === now,
                large,
              })}
            >
              {monthAbbreviation(index + 1)}
              <span
                aria-hidden
                className={cn(
                  'mt-0.5 size-1 rounded-full',
                  hasData
                    ? selected
                      ? 'bg-primary-foreground'
                      : 'bg-primary'
                    : 'bg-transparent',
                )}
              />
            </button>
          )
        })}
      </div>
    </div>
  )
}

/** A picker entry that is the page's period now. */
const PRESSED =
  'aria-pressed:border-primary aria-pressed:bg-primary/10 aria-pressed:text-primary'

/** A shortcut key of the sheet: a flat fill, the year's in light blue. */
const LARGE_KEY =
  'h-[2.45rem] min-w-0 rounded-control border-0 px-2 text-[0.75rem] [&_svg]:size-[0.95rem]'

/**
 * What the month picker shows (`MonthNavigator`, `MonthTitle`): a year of
 * months, those with data marked, « Toute l’année » when the page has a
 * year, the shortcuts, « Toutes les dates » when the page offers it, and
 * the legend (in the popover; the sheet's dots speak for themselves).
 */
export function MonthPickerPanel(props: MonthPickerPanelProps) {
  // Reopening starts again from the month shown (the grid's year too).
  return <PickerBody key={String(props.open)} {...props} />
}

function PickerBody({
  month,
  max,
  onSelect,
  allDates,
  wholeYear,
  large = false,
}: MonthPickerPanelProps) {
  const coverage = useQuery(coverageQuery)
  const monthsWithData = new Set(coverage.data?.months ?? [])
  const firstData = coverage.data?.months[0]
  const maxYear = Number(max.slice(0, 4))
  const [year, setYear] = useState(() =>
    Math.min(Number(month.slice(0, 4)), maxYear),
  )
  const firstYear = firstData
    ? Number(firstData.slice(0, 4))
    : maxYear - YEARS_BACK
  const shortcuts = monthShortcuts({
    max,
    current: currentMonth(),
    defaultMonth: coverage.data?.defaultMonth,
  })
  const yearChosen =
    wholeYear?.selected === true && year === Number(month.slice(0, 4))
  const keyClass = large ? LARGE_KEY : undefined
  return (
    <>
      <MonthGrid
        selected={wholeYear?.selected ? undefined : month}
        max={max}
        monthsWithData={monthsWithData}
        firstYear={firstYear}
        year={year}
        onYearChange={setYear}
        onSelect={onSelect}
        large={large}
      />
      <div
        className={cn(
          large
            ? 'grid grid-cols-2 gap-2 pt-4 [&>*]:whitespace-nowrap [&>*:last-child:nth-child(odd)]:col-span-2'
            : 'grid gap-1.5 pt-2.5',
        )}
      >
        {wholeYear && (
          <Button
            outline={!large}
            variant="secondary"
            iconStart={<CalendarRangeIcon />}
            aria-pressed={yearChosen}
            data-slot="whole-year"
            className={cn(
              PRESSED,
              keyClass,
              large &&
                'bg-month-band text-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground',
            )}
            onClick={() => wholeYear.onSelect(year)}
          >
            {large ? 'Toute l’année' : `Toute l’année ${year}`}
            {large && <span className="sr-only"> {year}</span>}
          </Button>
        )}
        {shortcuts.map((shortcut) => (
          <Button
            key={shortcut.label}
            outline={!large}
            variant="secondary"
            iconStart={<CalendarIcon />}
            className={keyClass}
            onClick={() => onSelect(shortcut.month)}
          >
            {shortcut.label}
          </Button>
        ))}
        {allDates && (
          <Button
            outline={!large}
            variant="secondary"
            iconStart={<CalendarRangeIcon />}
            aria-pressed={allDates.selected}
            className={cn(PRESSED, keyClass)}
            onClick={allDates.onSelect}
          >
            Toutes les dates
          </Button>
        )}
      </div>
      {!large && monthsWithData.size > 0 && (
        <p className="text-muted-foreground flex items-center gap-1.5 text-xs">
          <span aria-hidden className="bg-primary size-1 rounded-full" />
          Mois avec des opérations
        </p>
      )}
    </>
  )
}
