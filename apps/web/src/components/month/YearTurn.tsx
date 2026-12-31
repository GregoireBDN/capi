import { cn } from '@capi/ui'
import { ChevronLeftIcon, ChevronRightIcon } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'

interface YearArrowsProps {
  year: number
  /** The first and the last year one can choose. */
  first: number
  last: number
  onYearChange: (year: number) => void
  className?: string
}

/**
 * Thin blue ‹ › in one white pill, 44px to the finger: the year before, the
 * year after (the owner, 2026-12-31: « met leur un fond », never a pale round
 * key each side of the year, « pas dingues »).
 */
export function YearArrows({
  year,
  first,
  last,
  onYearChange,
  className,
}: YearArrowsProps) {
  const arrow = (label: string, Icon: LucideIcon, by: number) => (
    <button
      type="button"
      aria-label={label}
      aria-keyshortcuts={by < 0 ? 'ArrowLeft' : 'ArrowRight'}
      disabled={by < 0 ? year <= first : year >= last}
      onClick={() => onYearChange(year + by)}
      className="text-primary hover:bg-month-band focus-visible:ring-ring/50 grid size-[2rem] shrink-0 place-items-center rounded-full transition outline-none focus-visible:ring-[3px] active:scale-90 disabled:pointer-events-none disabled:[&_svg]:opacity-30"
    >
      <Icon aria-hidden className="size-[1.25rem]" strokeWidth={2.4} />
    </button>
  )
  return (
    <div
      role="group"
      aria-label="Année"
      className={cn(
        'bg-card raised-surface flex shrink-0 items-center rounded-full px-1',
        className,
      )}
    >
      {arrow('Année précédente', ChevronLeftIcon, -1)}
      {arrow('Année suivante', ChevronRightIcon, 1)}
    </div>
  )
}

/** The picker's year, big on the left, its ‹ › on the right. */
export function YearTurn({
  large = false,
  ...arrows
}: Omit<YearArrowsProps, 'className'> & {
  /** The sheet or the dialog, not a small popover. */
  large?: boolean
}) {
  return (
    <div
      data-slot="year-turn"
      className="flex items-center justify-between pl-2"
    >
      <p
        aria-live="polite"
        className={cn(
          'font-figure leading-none font-bold tabular-nums',
          large ? 'text-[1.8rem]' : 'text-[1.5rem]',
        )}
      >
        {arrows.year}
      </p>
      <YearArrows {...arrows} />
    </div>
  )
}
