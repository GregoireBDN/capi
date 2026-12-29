import { cn } from '@capi/ui'
import type { TransactionSummaryDto } from '#/api/types.gen'
import { formatCents } from '@capi/shared/money'

/**
 * The sum of what a search or a filter lists (#434): income minus
 * expenses, transfers between the user's own accounts left out. The
 * month's own totals are Mouvements'. It sits in the list's header, after
 * the count.
 */
export function FilterSum({ summary }: { summary: TransactionSummaryDto }) {
  const cents = summary.netCents
  return (
    <span
      data-slot="filter-sum"
      className="flex items-baseline gap-2 text-[15px] whitespace-nowrap @[672px]:text-sm"
    >
      <span className="text-muted-foreground @[672px]:sr-only">Somme</span>
      <span
        className={cn(
          'font-semibold whitespace-nowrap tabular-nums',
          cents > 0 && 'text-chart-delta-good',
        )}
      >
        {cents > 0 ? '+' : ''}
        {formatCents(cents)}
      </span>
    </span>
  )
}
