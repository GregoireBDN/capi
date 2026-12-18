import {
  Button,
  cn,
  PeriodBar,
  PeriodBarLabel,
  PeriodBarStatus,
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import {
  CalendarIcon,
  CalendarRangeIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  currentMonth,
  formatMonth,
  formatShortMonth,
  shiftMonth,
} from '#/lib/calendar'
import { useInShell, usePageMonthSlot } from '#/components/app-shell'
import { closedMonthsQuery } from './closed-months'
import { useModuleQuery } from '#/lib/modules'
import { monthState } from '#/lib/month-state'
import { coverageQuery } from './coverage'
import { isMonthKey } from './month-keys'

const shortMonth = new Intl.DateTimeFormat('fr-FR', {
  month: 'short',
  timeZone: 'UTC',
})

/** `1` → "janv." */
function monthAbbreviation(monthNumber: number): string {
  return shortMonth.format(new Date(Date.UTC(2000, monthNumber - 1, 1)))
}

/** "nov. 2026" → "Nov. 2026" (the short month on a phone, #505). */
function capitalise(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1)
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

interface MonthGridProps {
  /** The month filled; none when the whole year is shown (Bilan). */
  selected: string | undefined
  max: string
  monthsWithData: ReadonlySet<string>
  firstYear: number
  /** The year shown, browsed with its ‹ › (`MonthPickerPanel` keeps it). */
  year: number
  onYearChange: (year: number) => void
  onSelect: (month: string) => void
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
}: MonthGridProps) {
  const maxYear = Number(max.slice(0, 4))
  const minYear = Math.min(firstYear, year)

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-1">
        <Button
          variant="secondary"
          ghost
          iconOnly
          aria-label="Année précédente"
          disabled={year <= minYear}
          onClick={() => setYear(year - 1)}
        >
          <ChevronLeftIcon />
        </Button>
        <p className="text-base font-semibold" aria-live="polite">
          {year}
        </p>
        <Button
          variant="secondary"
          ghost
          iconOnly
          aria-label="Année suivante"
          disabled={year >= maxYear}
          onClick={() => setYear(year + 1)}
        >
          <ChevronRightIcon />
        </Button>
      </div>
      <div
        className="grid grid-cols-3 gap-1.5"
        role="group"
        aria-label={`Mois de ${year}`}
      >
        {Array.from({ length: 12 }, (_, index) => {
          const value = `${year}-${String(index + 1).padStart(2, '0')}`
          const selected = value === selectedMonth
          const hasData = monthsWithData.has(value)
          const future = value > max
          return (
            <button
              key={value}
              type="button"
              disabled={future}
              aria-pressed={selected}
              aria-label={`${formatMonth(value)}${hasData ? ', avec des opérations' : ''}`}
              onClick={() => onSelect(value)}
              className={cn(
                'relative flex min-h-8 flex-col items-center justify-center rounded-md text-sm capitalize transition-colors outline-none',
                'focus-visible:ring-ring/50 focus-visible:ring-[3px]',
                'disabled:pointer-events-none disabled:opacity-40',
                selected
                  ? 'bg-primary text-primary-foreground font-semibold'
                  : hasData
                    ? 'text-foreground hover:bg-muted font-medium'
                    : 'text-muted-foreground hover:bg-muted',
              )}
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

/**
 * ← / → on a keyboard move the month (one listener per page): to the
 * month before, or after while not past `max`.
 */
export function useMonthKeys({
  month,
  max,
  free = true,
  onMonthChange,
  enabled = true,
}: {
  month: string
  max: string
  free?: boolean
  onMonthChange: (month: string) => void
  enabled?: boolean
}) {
  const latest = useRef({ month, max, free, onMonthChange })
  latest.current = { month, max, free, onMonthChange }
  useEffect(() => {
    if (!enabled) return
    const onKeyDown = (event: KeyboardEvent) => {
      const direction = isMonthKey(event)
      const state = latest.current
      if (direction === null || !state.free) return
      const target = shiftMonth(state.month, direction === 'next' ? 1 : -1)
      if (target > state.max) return
      event.preventDefault()
      state.onMonthChange(target)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [enabled])
}

/** « Toute l’année » in the picker: the year shown in the grid, chosen. */
export interface WholeYearEntry {
  /** The page shows a whole year now (Bilan's year). */
  selected: boolean
  onSelect: (year: number) => void
}

interface MonthPickerPanelProps {
  month: string
  max: string
  /** Reopening starts again from the month shown. */
  open: boolean
  onSelect: (month: string) => void
  allDates?: { selected: boolean; onSelect: () => void }
  /**
   * « Toute l’année 2026 » under the months (Bilan, the owner's « A · Dans
   * le choix du mois », 2026-12-18): the page's one way to its year.
   */
  wholeYear?: WholeYearEntry
}

/**
 * What the month picker shows (`MonthNavigator`, `MonthTitle`): a year of
 * months, those with data marked, « Toute l’année » when the page has a
 * year, the shortcuts, « Toutes les dates » when the page offers it, and
 * the legend.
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
      />
      <div className="grid gap-1.5 pt-2.5">
        {wholeYear && (
          <Button
            outline
            variant="secondary"
            iconStart={<CalendarRangeIcon />}
            aria-pressed={yearChosen}
            data-slot="whole-year"
            className={PRESSED}
            onClick={() => wholeYear.onSelect(year)}
          >
            Toute l’année {year}
          </Button>
        )}
        {shortcuts.map((shortcut) => (
          <Button
            key={shortcut.label}
            outline
            variant="secondary"
            iconStart={<CalendarIcon />}
            onClick={() => onSelect(shortcut.month)}
          >
            {shortcut.label}
          </Button>
        ))}
        {allDates && (
          <Button
            outline
            variant="secondary"
            iconStart={<CalendarRangeIcon />}
            aria-pressed={allDates.selected}
            className={PRESSED}
            onClick={allDates.onSelect}
          >
            Toutes les dates
          </Button>
        )}
      </div>
      {monthsWithData.size > 0 && (
        <p className="text-muted-foreground flex items-center gap-1.5 text-xs">
          <span aria-hidden className="bg-primary size-1 rounded-full" />
          Mois avec des opérations
        </p>
      )}
    </>
  )
}

/** A picker entry that is the page's period now. */
const PRESSED =
  'aria-pressed:border-primary aria-pressed:bg-primary/10 aria-pressed:text-primary'

export interface MonthNavigatorProps {
  /** Month shown (`YYYY-MM`). */
  month: string
  onMonthChange: (month: string) => void
  /** Latest month reachable; the current month (Europe/Paris) by default. */
  max?: string
  /**
   * Shown instead of the month name (e.g. "Toutes les dates"): the arrows
   * are off, the picker still leads back to a month.
   */
  label?: string
  /**
   * A « Toutes les dates » entry in the picker, beside the shortcuts (the
   * transactions page): `selected` while the whole history is shown (pass
   * `label` too), `onSelect` when it is picked.
   */
  allDates?: { selected: boolean; onSelect: () => void }
  /**
   * Whether ← / → on a keyboard move the month (one navigator per page).
   * Default: on. A sideways swipe no longer does (#446): on a phone it opens
   * the sidebar.
   */
  keyboard?: boolean
  className?: string
}

/**
 * The month navigator of every month page (#401, the owner's « B. Barre du
 * mois »): previous / next month, the month's name opening a month picker
 * (months with transactions marked, months after `max` off, shortcuts to the
 * current month and to the month the data stops in) and ← / → on a
 * keyboard. It is part of the app's frame:
 * the bar at the top of the page's column, at the top of the page, scrolling with it (#505), on every
 * width (`MonthBarSlot`, beside the sidebar on a computer); rendered where
 * it stands outside the shell. Place it with `MonthToolbar` (or alone, like the
 * dashboard's review).
 */
export function MonthNavigator({
  month,
  onMonthChange,
  max: maxProp,
  label,
  allDates,
  keyboard = true,
  className,
}: MonthNavigatorProps) {
  const current = currentMonth()
  const max = maxProp ?? current
  const coverage = useQuery(coverageQuery)
  const closedMonths = useModuleQuery('month-close', closedMonthsQuery)
  const [open, setOpen] = useState(false)
  const free = label === undefined
  const canGoBack = free
  const canGoForward = free && month < max

  useMonthKeys({ month, max, free, onMonthChange, enabled: keyboard })

  const select = (target: string) => {
    setOpen(false)
    if (target !== month || !free) onMonthChange(target)
  }

  const inShell = useInShell()
  const slot = usePageMonthSlot()
  const name = label ?? formatMonth(month)
  const yearMonths = Array.from(
    { length: 12 },
    (_, index) => `${month.slice(0, 4)}-${String(index + 1).padStart(2, '0')}`,
  )
  // How far the month's data goes, on a computer only: on a phone it would
  // take too much room (the owner, #505).
  const state =
    free && coverage.data
      ? monthState({
          month,
          dataUntil: coverage.data.dataUntil,
          monthsWithData: coverage.data.months,
          closedAt: closedMonths.data?.closed.find((c) => c.month === month)
            ?.closedAt,
        })
      : null

  const bar = (
    <PeriodBar
      data-slot="month-navigator"
      aria-label="Mois"
      className={className}
      previous={{
        label: 'Mois précédent',
        keyShortcuts: keyboard ? 'ArrowLeft' : undefined,
        disabled: !canGoBack,
        onClick: () => onMonthChange(shiftMonth(month, -1)),
      }}
      next={{
        label: 'Mois suivant',
        keyShortcuts: keyboard ? 'ArrowRight' : undefined,
        disabled: !canGoForward,
        onClick: () => onMonthChange(shiftMonth(month, 1)),
      }}
    >
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <PeriodBarLabel
            aria-label={`${name}, choisir un mois`}
            text={name}
            shortText={label ?? capitalise(formatShortMonth(month))}
            // The room of the year's widest month, so changing month moves
            // neither the arrows nor the state (#591).
            reserve={yearMonths.map(formatMonth)}
            shortReserve={yearMonths.map((m) =>
              capitalise(formatShortMonth(m)),
            )}
            // As wide as its name beside the state on a computer.
            className="md:flex-none"
          />
        </PopoverTrigger>
        <PopoverContent
          align="center"
          className="w-[min(15rem,calc(100vw-2rem))]"
          aria-label="Choisir un mois"
        >
          <MonthPickerPanel
            month={month}
            max={max}
            open={open}
            onSelect={select}
            allDates={
              allDates && {
                selected: allDates.selected,
                onSelect: () => {
                  setOpen(false)
                  if (!allDates.selected) allDates.onSelect()
                },
              }
            }
          />
        </PopoverContent>
      </Popover>
      {state ? (
        <PeriodBarStatus
          tone={state.tone}
          text={state.text}
          shortText={'shortText' in state ? state.shortText : undefined}
          progress={state.tone === 'partial' ? state.progress : undefined}
          className="hidden md:flex"
        />
      ) : (
        <div aria-hidden className="hidden flex-1 md:block" />
      )}
    </PeriodBar>
  )

  // In the month bar once it has mounted (it needs JavaScript anyway, and
  // the bar keeps its room until then).
  if (inShell) return slot === null ? null : createPortal(bar, slot)
  return <div className="@container">{bar}</div>
}
