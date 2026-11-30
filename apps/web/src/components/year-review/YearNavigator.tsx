import {
  PeriodBar,
  PeriodBarLabel,
  Popover,
  PopoverContent,
  PopoverTrigger,
  cn,
} from '@capi/ui'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  useInShell,
  usePageMonthSlot,
} from '#/components/app-shell/page-actions'
import { isMonthKey } from '#/components/month/month-keys'

export interface YearNavigatorProps {
  year: number
  /** Latest year reachable: the current year. */
  max: number
  /** Years with transactions, marked in the picker. */
  years: readonly number[]
  onYearChange: (year: number) => void
}

/**
 * The year of « Bilan de l'année » (#666), in the month bar like every month
 * page's navigator (#401): ‹ · 📅 2026 · ›, ← / → on a keyboard, the year
 * opening a picker of the years with data.
 */
export function YearNavigator({
  year,
  max,
  years,
  onYearChange,
}: YearNavigatorProps) {
  const [open, setOpen] = useState(false)
  const first = Math.min(years[0] ?? max, year)
  const latest = useRef({ year, max, onYearChange })
  latest.current = { year, max, onYearChange }
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const direction = isMonthKey(event)
      if (direction === null) return
      const state = latest.current
      const target = state.year + (direction === 'next' ? 1 : -1)
      if (target > state.max) return
      event.preventDefault()
      state.onYearChange(target)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const offered = Array.from({ length: max - first + 1 }, (_, i) => max - i)
  const withData = new Set(years)

  const bar = (
    <PeriodBar
      data-slot="year-navigator"
      aria-label="Année"
      previous={{
        label: 'Année précédente',
        keyShortcuts: 'ArrowLeft',
        onClick: () => onYearChange(year - 1),
      }}
      next={{
        label: 'Année suivante',
        keyShortcuts: 'ArrowRight',
        disabled: year >= max,
        onClick: () => onYearChange(year + 1),
      }}
    >
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <PeriodBarLabel
            aria-label={`${year}, choisir une année`}
            text={String(year)}
            className="md:flex-none"
          />
        </PopoverTrigger>
        <PopoverContent
          align="center"
          className="w-[min(15rem,calc(100vw-2rem))]"
          aria-label="Choisir une année"
        >
          <div className="grid grid-cols-3 gap-1.5" role="group">
            {offered.map((value) => (
              <button
                key={value}
                type="button"
                aria-pressed={value === year}
                onClick={() => {
                  setOpen(false)
                  if (value !== year) onYearChange(value)
                }}
                className={cn(
                  'relative flex min-h-11 flex-col items-center justify-center rounded-md text-sm tabular-nums outline-none',
                  'focus-visible:ring-ring/50 focus-visible:ring-[3px]',
                  value === year
                    ? 'bg-primary text-primary-foreground font-semibold'
                    : withData.has(value)
                      ? 'text-foreground hover:bg-muted font-medium'
                      : 'text-muted-foreground hover:bg-muted',
                )}
              >
                {value}
                <span
                  aria-hidden
                  className={cn(
                    'mt-0.5 size-1 rounded-full',
                    withData.has(value)
                      ? value === year
                        ? 'bg-primary-foreground'
                        : 'bg-primary'
                      : 'bg-transparent',
                  )}
                />
              </button>
            ))}
          </div>
        </PopoverContent>
      </Popover>
      <div aria-hidden className="hidden flex-1 md:block" />
    </PeriodBar>
  )

  const inShell = useInShell()
  const slot = usePageMonthSlot()
  if (inShell) return slot === null ? null : createPortal(bar, slot)
  return <div className="@container">{bar}</div>
}
