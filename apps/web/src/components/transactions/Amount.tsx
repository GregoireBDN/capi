import { Amount as AmountText } from '@capi/ui'
import { ArrowLeftRightIcon } from 'lucide-react'

/**
 * Signed amount of an operation (#266), drawn by `@capi/ui`'s `Amount`
 * (#1102): money in green with « + », money out in the text colour, an
 * internal transfer muted after ⇄, since it is neither income nor expense.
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
  if (!transfer || !icon)
    return (
      <AmountText
        cents={cents}
        tone={transfer ? 'muted' : 'auto'}
        className={className}
      />
    )
  return (
    <span className="text-muted-foreground inline-flex items-center gap-1 whitespace-nowrap">
      <ArrowLeftRightIcon
        className="size-[0.7rem] shrink-0"
        aria-label="Virement interne"
      />
      <AmountText cents={cents} tone="muted" className={className} />
    </span>
  )
}
