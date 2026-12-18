import { Button, cn } from '@capi/ui'
import { ChevronLeftIcon, ChevronRightIcon } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { useTrailingUnder } from '#/components/app-shell'
import { isMonthKey } from './month-keys'
import { SMALL_KEY, TITLE_KEY } from './MonthTitle'

/**
 * ‹ › at the end of « Bilan de l'année »'s title row, like the month's
 * (`MonthTitleKeys`, owner 2026-12-18: the same head as « Bilan »): the
 * year before, the year after (off past `max`), and ← / → on a keyboard.
 */
export function YearTitleKeys({
  year,
  min,
  max,
  onYearChange,
}: {
  year: number
  /** Earliest year reachable: the first with data. */
  min: number
  /** Latest year reachable: the current year. */
  max: number
  onYearChange: (year: number) => void
}) {
  const key = useTrailingUnder() ? cn(TITLE_KEY, SMALL_KEY) : TITLE_KEY
  const latest = useRef({ year, min, max, onYearChange })
  latest.current = { year, min, max, onYearChange }
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const direction = isMonthKey(event)
      if (direction === null) return
      const state = latest.current
      const target = state.year + (direction === 'next' ? 1 : -1)
      if (target > state.max || target < state.min) return
      event.preventDefault()
      state.onYearChange(target)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])
  return (
    <div
      role="group"
      aria-label="Année"
      className="flex shrink-0 items-center gap-2 max-[360px]:gap-1"
    >
      <Button
        iconOnly
        aria-label="Année précédente"
        aria-keyshortcuts="ArrowLeft"
        disabled={year <= min}
        className={key}
        onClick={() => onYearChange(year - 1)}
      >
        <ChevronLeftIcon />
      </Button>
      <Button
        iconOnly
        aria-label="Année suivante"
        aria-keyshortcuts="ArrowRight"
        disabled={year >= max}
        className={key}
        onClick={() => onYearChange(year + 1)}
      >
        <ChevronRightIcon />
      </Button>
    </div>
  )
}
