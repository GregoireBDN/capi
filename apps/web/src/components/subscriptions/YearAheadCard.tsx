import { IconDisc } from '@capi/ui'
import { Link } from '@tanstack/react-router'
import { CalendarRangeIcon, ChevronRightIcon } from 'lucide-react'
import type { RecurringItemDto } from '#/api/types.gen'
import { formatWholeEuros } from '@capi/shared/money'
import { ROUTES } from '#/lib/routes'
import { yearAhead } from '@capi/shared/year-ahead'

/** The lowest bar of a charged month, in percent, so it still shows. */
const MIN_BAR_PERCENT = 18

/**
 * The way into « L'année qui vient » (#1250) under Abonnements' total: the
 * year's quarterly and yearly charges, a small bar per month. Hidden while
 * no such charge is followed.
 */
export function YearAheadCard({
  items,
  today,
}: {
  items: readonly RecurringItemDto[]
  today: string
}) {
  const year = yearAhead(items, today)
  if (year.totalCents === 0) return null
  const max = Math.max(...year.months.map((month) => month.totalCents))
  return (
    <Link
      to={ROUTES.yearAhead}
      aria-label={`L’année qui vient : ${formatWholeEuros(year.totalCents)}`}
      className="card-surface rounded-card focus-visible:ring-ring/50 flex min-h-16 items-center gap-3 p-3 no-underline outline-none focus-visible:ring-[3px] active:scale-[0.99] motion-safe:transition-transform"
    >
      <span className="max-[359px]:hidden">
        <IconDisc color="var(--chart-expense)" size="lg">
          <CalendarRangeIcon aria-hidden />
        </IconDisc>
      </span>
      <span aria-hidden="true" className="min-w-0 flex-1 space-y-2">
        <span className="flex items-baseline justify-between gap-2 whitespace-nowrap">
          <span className="text-sm font-medium max-[359px]:text-xs">
            L’année qui vient
          </span>
          <span className="font-bold tabular-nums max-[359px]:text-sm">
            {formatWholeEuros(year.totalCents)}
          </span>
        </span>
        <span className="flex h-6 items-end gap-1">
          {year.months.map(({ month, totalCents }) => (
            <span
              key={month}
              className={
                totalCents > 0
                  ? 'bg-chart-expense flex-1 rounded-sm'
                  : 'bg-muted h-[3px] flex-1 rounded-sm'
              }
              style={
                totalCents > 0
                  ? {
                      height: `${Math.max(MIN_BAR_PERCENT, (totalCents / max) * 100)}%`,
                    }
                  : undefined
              }
            />
          ))}
        </span>
      </span>
      <ChevronRightIcon
        aria-hidden
        className="text-muted-foreground size-4 shrink-0"
      />
    </Link>
  )
}
