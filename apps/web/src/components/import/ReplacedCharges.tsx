import { chargeAmount } from '@capi/shared/statement-preview'
import { cn } from '@capi/ui'
import {
  CalendarCheckIcon,
  TrendingDownIcon,
  TrendingUpIcon,
} from 'lucide-react'
import type { ImportPreviewRowDto } from '#/api'

/**
 * « Prévus trouvés »: the subscriptions' charges Capi created ahead (#661)
 * that rows of the file replace, a new price said with both amounts.
 */
export function ReplacedCharges({ rows }: { rows: ImportPreviewRowDto[] }) {
  return (
    <ul className="card-surface rounded-[1.25rem] p-1">
      {rows.map((row) => {
        const charge = row.manualMatch!
        const changed = row.amountCents !== charge.amountCents
        const up = Math.abs(row.amountCents) > Math.abs(charge.amountCents)
        const Icon = !changed
          ? CalendarCheckIcon
          : up
            ? TrendingUpIcon
            : TrendingDownIcon
        return (
          <li
            key={charge.id}
            className="flex min-h-11 items-center gap-3 px-3 py-2"
          >
            <span
              aria-hidden
              className={cn(
                'grid size-8 shrink-0 place-items-center rounded-full',
                changed
                  ? 'bg-warning/15 text-warning-foreground dark:text-warning'
                  : 'bg-success/12 text-success-foreground dark:text-success',
              )}
            >
              <Icon className="size-4" />
            </span>
            <span className="min-w-0 flex-1 truncate text-sm font-medium">
              {charge.expected!.name}
            </span>
            <span className="shrink-0 text-right text-sm tabular-nums">
              <span className="whitespace-nowrap">
                {chargeAmount(row.amountCents)}
              </span>
              {changed && (
                <span className="text-muted-foreground block text-xs whitespace-nowrap line-through">
                  <span className="sr-only">au lieu de </span>
                  {chargeAmount(charge.amountCents)}
                </span>
              )}
            </span>
          </li>
        )
      })}
    </ul>
  )
}
