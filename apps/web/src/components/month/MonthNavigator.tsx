import {
  PeriodBar,
  PeriodBarLabel,
  PeriodBarStatus,
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  currentMonth,
  formatMonth,
  formatShortMonth,
  shiftMonth,
} from '@capi/shared/calendar'
import { useInShell, usePageMonthSlot } from '#/components/app-shell'
import { closedMonthsQuery } from './closed-months'
import { useModuleQuery } from '#/lib/modules'
import { monthState } from '@capi/shared/month-state'
import { coverageQuery } from './coverage'
import { isMonthKey } from './month-keys'
import { MonthPickerPanel } from './MonthPicker'

/** "nov. 2026" → "Nov. 2026" (the short month on a phone, #505). */
function capitalise(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1)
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
