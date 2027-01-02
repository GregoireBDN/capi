import { Button, cn, YearCalendar } from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import { CalendarIcon, CalendarRangeIcon } from 'lucide-react'
import { useState } from 'react'
import { currentMonth, formatMonth } from '@capi/shared/calendar'
import { monthShortcuts } from '@capi/shared/month-picker'
import type { MonthShortcut } from '@capi/shared/month-picker'
import { coverageQuery } from './coverage'
import { YearTurn } from './YearTurn'

/** Oldest year the picker offers when there is no data before it. */
const YEARS_BACK = 5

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
  /**
   * The months of the page's own data, when they are not the operations'
   * (a payslip, a net worth): the others are faint but can be picked.
   */
  withData?: ReadonlySet<string>
  /** The month that data stops in (« Dernières données »). */
  dataMonth?: string
  allDates?: { selected: boolean; onSelect: () => void }
  /**
   * « Toute l’année 2026 » beside the shortcuts (Bilan, the owner's « A ·
   * Dans le choix du mois », 2026-12-18): the page's one way to its year.
   */
  wholeYear?: WholeYearEntry
  /**
   * The phone's bottom sheet (the owner's « A · Cartes », 2026-12-18): the
   * year big, its ‹ › (`YearTurn`), the shortcuts
   * side by side at the bottom, under the thumb.
   */
  large?: boolean
}

interface PickerYearProps {
  /** The month filled; none when the whole year is shown (Bilan). */
  selected: string | undefined
  max: string
  monthsWithData: ReadonlySet<string>
  /** Said after the name of a month with data (« avec des opérations »). */
  dataWords: string
  firstYear: number
  /** The year shown, turned by its ‹ › (`PickerBody` keeps it). */
  year: number
  onYearChange: (year: number) => void
  onSelect: (month: string) => void
  /** Months without anything can't be picked. */
  strict: boolean
  large: boolean
}

/** One year of months: the selected one filled, those without data faint. */
function PickerYear({
  selected: selectedMonth,
  max,
  monthsWithData,
  dataWords,
  firstYear,
  year,
  onYearChange: setYear,
  onSelect,
  strict,
  large,
}: PickerYearProps) {
  const now = currentMonth()

  return (
    <div className={large ? 'space-y-3' : 'space-y-2'}>
      <YearTurn
        year={year}
        first={Math.min(firstYear, year)}
        last={Number(max.slice(0, 4))}
        onYearChange={setYear}
        large={large}
      />
      <YearCalendar
        plain
        className={large ? 'card-surface rounded-card p-2' : undefined}
        label={`Mois de ${year}`}
        months={Array.from({ length: 12 }, (_, index) => {
          const value = `${year}-${String(index + 1).padStart(2, '0')}`
          const hasData = monthsWithData.has(value)
          return {
            month: value,
            label: `${formatMonth(value)}${hasData ? dataWords : ''}`,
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

/** A shortcut key of the sheet, as the app's: blue words, filled when it is what the page shows. */
const LARGE_KEY =
  'h-[2.45rem] min-w-0 rounded-control border-0 px-2 text-sm font-semibold text-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground max-[360px]:text-[0.75rem]'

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
  withData,
  dataMonth,
  allDates,
  wholeYear,
  large = false,
}: MonthPickerPanelProps) {
  const coverage = useQuery(coverageQuery)
  const own = only ?? withData
  const monthsWithData = own ?? new Set(coverage.data?.months ?? [])
  const firstData = oldest(
    own ? [first, ...own] : [first, coverage.data?.months[0]],
  )
  const maxYear = Number(max.slice(0, 4))
  const [year, setYear] = useState(() =>
    Math.min(Number(month.slice(0, 4)), maxYear),
  )
  const firstYear = firstYearOf(firstData, maxYear)
  const current = currentMonth()
  const shortcuts = monthShortcuts({
    max,
    current,
    dataMonth: own ? dataMonth : coverage.data?.defaultMonth,
  })
  return (
    <>
      <PickerYear
        selected={wholeYear?.selected || allDates?.selected ? undefined : month}
        max={max}
        monthsWithData={monthsWithData}
        dataWords={withData ? '' : ', avec des opérations'}
        firstYear={firstYear}
        year={year}
        onYearChange={setYear}
        onSelect={onSelect}
        strict={only !== undefined}
        large={large}
      />
      <PickerKeys
        year={year}
        yearChosen={year === Number(month.slice(0, 4))}
        shortcuts={shortcuts}
        onSelect={onSelect}
        allDates={allDates}
        wholeYear={wholeYear}
        large={large}
      />
    </>
  )
}

interface PickerKeysProps extends Pick<
  MonthPickerPanelProps,
  'onSelect' | 'allDates' | 'wholeYear'
> {
  /** The year in the grid. */
  year: number
  /** It is the page's. */
  yearChosen: boolean
  shortcuts: readonly MonthShortcut[]
  large: boolean
}

/** Under the months: the whole year, the shortcuts, « Toutes les dates ». */
function PickerKeys({
  year,
  yearChosen,
  shortcuts,
  onSelect,
  allDates,
  wholeYear,
  large,
}: PickerKeysProps) {
  const keyClass = large ? LARGE_KEY : PRESSED
  return (
    <div
      className={cn(
        large
          ? 'flex flex-wrap gap-2 pt-4 [&>*]:grow [&>*]:whitespace-nowrap'
          : 'grid gap-1.5 pt-2.5',
      )}
    >
      {wholeYear && (
        <Button
          outline={!large}
          variant="secondary"
          iconStart={large ? undefined : <CalendarRangeIcon />}
          aria-label={`Toute l’année ${year}`}
          aria-pressed={wholeYear.selected && yearChosen}
          data-slot="whole-year"
          className={keyClass}
          onClick={() => wholeYear.onSelect(year)}
        >
          {large ? 'Toute l’année' : `Toute l’année ${year}`}
        </Button>
      )}
      {shortcuts.map((shortcut) => (
        <Button
          key={shortcut.label}
          outline={!large}
          variant="secondary"
          iconStart={large ? undefined : <CalendarIcon />}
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
          iconStart={large ? undefined : <CalendarRangeIcon />}
          aria-pressed={allDates.selected}
          className={keyClass}
          onClick={allDates.onSelect}
        >
          Toutes les dates
        </Button>
      )}
    </div>
  )
}
