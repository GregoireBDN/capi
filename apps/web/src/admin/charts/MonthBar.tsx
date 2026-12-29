import { cn, PeriodBar } from '@capi/ui'
import { formatMonth, shiftMonth } from '@capi/shared/calendar'

/** ‹ Décembre 2026 ›, from the first month anyone came to this one. */
export function MonthBar({
  month,
  first,
  last,
  onMonth,
  keys = false,
  className,
}: {
  month: string
  first: string
  last: string
  onMonth: (month: string) => void
  /** ← and → do the same on this page. */
  keys?: boolean
  className?: string
}) {
  const arrow = (delta: number, label: string, key: string) => ({
    label,
    keyShortcuts: keys ? key : undefined,
    onClick: () => onMonth(shiftMonth(month, delta)),
  })
  return (
    <PeriodBar
      className={cn('w-[270px] max-w-full', className)}
      previous={{
        ...arrow(-1, 'Mois précédent', 'ArrowLeft'),
        disabled: month <= first,
      }}
      next={{
        ...arrow(1, 'Mois suivant', 'ArrowRight'),
        disabled: month >= last,
      }}
    >
      {/* As wide whatever the month: the arrows never move. */}
      <span
        aria-live="polite"
        className="flex-1 text-center text-base leading-none font-semibold whitespace-nowrap"
      >
        {formatMonth(month)}
      </span>
    </PeriodBar>
  )
}
