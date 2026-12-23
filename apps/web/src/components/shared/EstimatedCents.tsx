import { cn } from '@capi/ui'
import { formatCents } from '@capi/shared/money'

/**
 * An amount, marked when it is an estimated month end (#939: no statement
 * came, grown from the last known value): italic, after « ≈ », « estimé »
 * for screen readers. Never shown as a statement.
 */
export function EstimatedCents({
  cents,
  estimated,
  className,
}: {
  cents: number
  estimated: boolean
  className?: string
}) {
  if (!estimated) return <span className={className}>{formatCents(cents)}</span>
  return (
    <span className={cn('italic', className)}>
      <span aria-hidden>≈ </span>
      {formatCents(cents)}
      <span className="sr-only"> (estimé)</span>
    </span>
  )
}
