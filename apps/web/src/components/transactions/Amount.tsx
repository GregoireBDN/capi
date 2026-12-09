import { maskAmount } from '@capi/ui/lib/discreet'
import { cn } from '@capi/ui'
import { ArrowLeftRightIcon } from 'lucide-react'
import { formatCents } from '#/lib/money'

/**
 * Signed amount in euros (#266): money in green with « + », money out in the
 * text colour (red is kept for what is wrong, such as an overspent budget),
 * an internal transfer muted after ⇄, since it is neither income nor expense.
 */
export function Amount({
  cents,
  transfer = false,
  icon = true,
  className,
}: {
  cents: number
  /** A move between the owner's own accounts. */
  transfer?: boolean
  /**
   * The ⇄ before a transfer; a row that says it otherwise leaves it out, so
   * the amount stays narrow (#512).
   */
  icon?: boolean
  className?: string
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 font-medium whitespace-nowrap tabular-nums',
        transfer
          ? 'text-muted-foreground'
          : cents > 0 && 'text-chart-delta-good',
        className,
      )}
    >
      {transfer && icon && (
        <ArrowLeftRightIcon
          className="size-[0.7rem] shrink-0"
          aria-label="Virement interne"
        />
      )}
      {maskAmount(cents > 0 ? `+${formatCents(cents)}` : formatCents(cents))}
    </span>
  )
}
