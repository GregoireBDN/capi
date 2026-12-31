import { Button, cn } from '@capi/ui'
import { ChevronLeftIcon, ChevronRightIcon } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { useTrailingUnder } from '#/components/app-shell'
import { isMonthKey } from './month-keys'

/** 26px keys, the touch area stays 44px: under a title that needs the row. */
const SMALL_KEY =
  'size-[1.2rem] max-[360px]:size-[1.2rem] [&_svg]:size-[0.85rem] max-[360px]:[&_svg]:size-[0.85rem]'

/** A round primary key, 44px, faded when off (it keeps its shape). */
const TITLE_KEY = cn(
  'bg-primary text-primary-foreground hover:bg-primary/90 size-[2rem] min-h-0 min-w-0 shrink-0 rounded-full [&_svg]:size-[1.2rem]',
  // 38px on the narrowest phones, the touch area stays 44px (DESIGN.md).
  'max-[360px]:size-[1.75rem] max-[360px]:[&_svg]:size-[1.05rem]',
  'disabled:bg-primary/40 disabled:opacity-100',
)

interface YearKeysProps {
  year: number
  /** Earliest year reachable: the first with data. */
  min: number
  /** Latest year reachable: the current year. */
  max: number
  onYearChange: (year: number) => void
}

/** ← / → on a keyboard: the year before, the year after. */
export function useYearKeys({ year, min, max, onYearChange }: YearKeysProps) {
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
}

/**
 * ‹ › at the end of « Documents »' title row, whose years have no picker:
 * the year before, the year after (off past `max`). Months have none: their
 * name opens the picker (`MonthTitleLabel`).
 */
export function YearTitleKeys({ year, min, max, onYearChange }: YearKeysProps) {
  const key = useTrailingUnder() ? cn(TITLE_KEY, SMALL_KEY) : TITLE_KEY
  useYearKeys({ year, min, max, onYearChange })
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
