import { cn } from '@capi/ui'
import type { TransactionSummaryDto } from '#/api/types.gen'
import { formatCents } from '@capi/shared/money'

/**
 * The sum of what a search or a filter lists (#434): income minus
 * expenses, transfers between the user's own accounts left out. The
 * month's own totals are Mouvements'; the count heads the list.
 */
export function FilterSum({ summary }: { summary: TransactionSummaryDto }) {
  const cents = summary.netCents
  return (
    <p
      data-slot="filter-sum"
      className="flex items-baseline justify-between gap-3 px-1 text-[15px]"
    >
      <span className="text-muted-foreground">Somme</span>
      <span
        className={cn(
          'font-semibold whitespace-nowrap tabular-nums',
          cents > 0 && 'text-chart-delta-good',
        )}
      >
        {cents > 0 ? '+' : ''}
        {formatCents(cents)}
      </span>
    </p>
  )
}
