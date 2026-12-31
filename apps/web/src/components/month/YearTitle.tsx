import { useEffect, useRef } from 'react'
import { isMonthKey } from './month-keys'
import { YearArrows } from './YearTurn'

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
 * the picker's thin arrows. Months have none: their name opens the picker
 * (`MonthTitleLabel`).
 */
export function YearTitleKeys(props: YearKeysProps) {
  useYearKeys(props)
  const { year, min, max, onYearChange } = props
  return (
    <YearArrows
      year={year}
      first={min}
      last={max}
      onYearChange={onYearChange}
      // As high as the line it ends, in reach on 44px all the same; closer
      // at 320px, where « Année 2026 » keeps its one line.
      className="-my-2 max-[340px]:-ml-1 max-[340px]:gap-0.5"
    />
  )
}
