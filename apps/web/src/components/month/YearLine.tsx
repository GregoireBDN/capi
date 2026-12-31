import { cn } from '@capi/ui'
import { useLayoutEffect, useRef } from 'react'

interface YearLineProps {
  year: number
  /** The first and the last year one can choose. */
  first: number
  last: number
  onYearChange: (year: number) => void
  /** The phone's sheet, not the computer's popover. */
  large?: boolean
}

/**
 * The years side by side, the one shown big in ink, the others smaller in
 * pale blue (the owner's « Les années en ligne », 2026-12-31, instead of
 * the ‹ › « pas dingues »): one touch goes to any of them. Past what the
 * width holds, the line slides, the year shown in its middle, and fades at
 * its ends.
 */
export function YearLine({
  year,
  first,
  last,
  onYearChange,
  large = false,
}: YearLineProps) {
  const line = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const shown = line.current?.querySelector<HTMLElement>(
      '[aria-pressed=true]',
    )
    if (!line.current || !shown) return
    line.current.scrollLeft =
      shown.offsetLeft - (line.current.clientWidth - shown.offsetWidth) / 2
  }, [year, first])
  return (
    <div
      ref={line}
      role="group"
      aria-label="Année"
      data-slot="year-line"
      className="relative overflow-x-auto overscroll-x-contain [mask-image:linear-gradient(to_right,transparent,black_1rem,black_calc(100%-1rem),transparent)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
    >
      <div className="mx-auto flex w-max items-baseline px-2">
        {Array.from({ length: last - first + 1 }, (_, index) => {
          const one = first + index
          const shown = one === year
          return (
            <button
              key={one}
              type="button"
              aria-pressed={shown}
              onClick={() => onYearChange(one)}
              className={cn(
                'font-figure focus-visible:ring-ring/50 min-h-[2rem] rounded-xl px-[0.5rem] leading-none tabular-nums transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-inset',
                shown
                  ? cn('font-bold', large ? 'text-[1.8rem]' : 'text-[1.5rem]')
                  : cn(
                      'text-primary/70 hover:text-primary font-semibold',
                      large ? 'text-[1.15rem]' : 'text-base',
                    ),
              )}
            >
              {one}
            </button>
          )
        })}
      </div>
    </div>
  )
}
