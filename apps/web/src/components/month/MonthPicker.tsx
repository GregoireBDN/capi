import { Button, cn, YearCalendar } from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import {
  CalendarIcon,
  CalendarRangeIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
} from 'lucide-react'
import { useState } from 'react'
import type { ReactNode } from 'react'
import { currentMonth, formatMonth, shiftMonth } from '@capi/shared/calendar'
import { coverageQuery } from './coverage'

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
  /** First month of the page's own, when older than the operations. */
  first?: string
  /** The only months that can be picked, marked in place of the others. */
  only?: ReadonlySet<string>
  allDates?: { selected: boolean; onSelect: () => void }
  /**
   * « Toute l’année 2026 » beside the shortcuts (Bilan, the owner's « A ·
   * Dans le choix du mois », 2026-12-18): the page's one way to its year.
   */
  wholeYear?: WholeYearEntry
  /**
   * The phone's bottom sheet (the owner's « A · Cartes », 2026-12-18): the
   * year big in the figures' font between round blue ‹ ›, the shortcuts
   * side by side at the bottom, under the thumb.
   */
  large?: boolean
}

interface PickerYearProps {
  /** The month filled; none when the whole year is shown (Bilan). */
  selected: string | undefined
  max: string
  monthsWithData: ReadonlySet<string>
  firstYear: number
  /** The year shown, browsed with its ‹ › (`PickerBody` keeps it). */
  year: number
  onYearChange: (year: number) => void
  onSelect: (month: string) => void
  /** Months without anything can't be picked. */
  strict: boolean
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

/** One year of months: the selected one filled, those without data faint. */
function PickerYear({
  selected: selectedMonth,
  max,
  monthsWithData,
  firstYear,
  year,
  onYearChange: setYear,
  onSelect,
  strict,
  large,
}: PickerYearProps) {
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
      <YearCalendar
        label={`Mois de ${year}`}
        months={Array.from({ length: 12 }, (_, index) => {
          const value = `${year}-${String(index + 1).padStart(2, '0')}`
          const hasData = monthsWithData.has(value)
          return {
            month: value,
            label: `${formatMonth(value)}${hasData ? ', avec des opérations' : ''}`,
            // A month to come that can be chosen (« À partir de ») is not faint.
            empty: value > max || (value <= now && !hasData),
            current: value === now,
            selected: value === selectedMonth,
            disabled: value > max || (strict && !hasData),
            onSelect: () => onSelect(value),
          }
        })}
      />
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
 * months, those without data faint, « Toute l’année » when the page has a
 * year, the shortcuts and « Toutes les dates » when the page offers it.
 */
export function MonthPickerPanel(props: MonthPickerPanelProps) {
  // Reopening starts again from the month shown (the grid's year too).
  return <PickerBody key={String(props.open)} {...props} />
}

function oldest(months: readonly (string | undefined)[]): string | undefined {
  return months.filter((month) => month !== undefined).sort()[0]
}

/** The shortcuts of a page that offers its own months only (`only`). */
function lastOnly(max: string, current: string): MonthShortcut[] {
  const label = max === current ? 'Mois en cours' : 'Dernier mois'
  return [{ label, month: max }]
}

/** The first year the picker goes back to. */
function firstYearOf(firstData: string | undefined, maxYear: number): number {
  return firstData ? Number(firstData.slice(0, 4)) : maxYear - YEARS_BACK
}

function PickerBody({
  month,
  max,
  onSelect,
  first,
  only,
  allDates,
  wholeYear,
  large = false,
}: MonthPickerPanelProps) {
  const coverage = useQuery(coverageQuery)
  const monthsWithData = only ?? new Set(coverage.data?.months ?? [])
  const firstData = oldest(only ? [...only] : [first, coverage.data?.months[0]])
  const maxYear = Number(max.slice(0, 4))
  const [year, setYear] = useState(() =>
    Math.min(Number(month.slice(0, 4)), maxYear),
  )
  const firstYear = firstYearOf(firstData, maxYear)
  const current = currentMonth()
  const shortcuts = only
    ? lastOnly(max, current)
    : monthShortcuts({
        max,
        current,
        defaultMonth: coverage.data?.defaultMonth,
      })
  const yearChosen =
    wholeYear?.selected === true && year === Number(month.slice(0, 4))
  const keyClass = large ? LARGE_KEY : undefined
  return (
    <>
      <PickerYear
        selected={wholeYear?.selected ? undefined : month}
        max={max}
        monthsWithData={monthsWithData}
        firstYear={firstYear}
        year={year}
        onYearChange={setYear}
        onSelect={onSelect}
        strict={only !== undefined}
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
    </>
  )
}
