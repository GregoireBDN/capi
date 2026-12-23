import { cn } from '@capi/ui'
import { formatCents } from '@capi/shared/money'
import type { DayGroup } from '@capi/shared/transaction-changes'

/** A day above its operations, with the day's net when it has several. */
export function DayHeading({
  group,
  heading,
}: {
  group: Pick<DayGroup, 'date' | 'totalCents' | 'hasTotal'> & {
    items: readonly unknown[]
  }
  /** The day in words (« Mercredi 23 »). */
  heading: string
}) {
  // One row: its amount already says the day's net.
  const showTotal = group.hasTotal && group.items.length > 1
  return (
    <h2 className="text-muted-foreground flex items-baseline justify-between gap-3 px-2 pb-1.5 text-xs font-semibold">
      <time dateTime={group.date}>{heading}</time>
      {showTotal && (
        <span
          className={cn(
            'whitespace-nowrap tabular-nums',
            group.totalCents > 0 && 'text-chart-delta-good',
          )}
          title="Total du jour, mouvements internes exclus"
        >
          {group.totalCents > 0 ? '+' : ''}
          {formatCents(group.totalCents)}
        </span>
      )}
    </h2>
  )
}
