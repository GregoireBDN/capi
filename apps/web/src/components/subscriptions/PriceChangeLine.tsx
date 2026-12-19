import { cn } from '@capi/ui'
import { TrendingDownIcon, TrendingUpIcon } from 'lucide-react'
import type { RecurringItemDto } from '#/api/types.gen'
import { formatPriceChange } from './format'

/**
 * A price change in the editor's summary (#545), what a row shows only as
 * an arrow: orange when it costs more, green when it costs less (the other
 * way round for an income).
 */
export function PriceChangeLine({
  item,
  today,
}: {
  item: RecurringItemDto
  today: string
}) {
  const text = formatPriceChange(item, today)
  if (!text) return null
  const up = (item.priceChangeCents ?? 0) > 0
  return (
    <p
      className={cn(
        'flex items-center gap-1 text-sm font-medium',
        up === (item.direction === 'debit')
          ? 'text-warning-foreground dark:text-warning'
          : 'text-success-foreground dark:text-success',
      )}
    >
      {up ? (
        <TrendingUpIcon aria-hidden="true" className="size-4" />
      ) : (
        <TrendingDownIcon aria-hidden="true" className="size-4" />
      )}
      {text}
    </p>
  )
}
