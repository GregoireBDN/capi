import { cn } from '@capi/ui'
import { CheckIcon, ClockIcon } from 'lucide-react'
import type { BudgetFixedChargeDto } from '#/api/types.gen'
import { formatWholeEuros } from '@capi/shared/money'

/** Colour of a category without one. */
const NO_COLOR = 'var(--muted-foreground)'

/** « 1er », « 20 »: the day of a charge in its month. */
function dayOf(charge: BudgetFixedChargeDto): string {
  const day = Number(charge.on.slice(8, 10))
  return day === 1 ? '1er' : String(day)
}

/** What a screen reader says for one charge: « Musicly, 8 €, prévu le 20 ». */
function chargeLabel(charge: BudgetFixedChargeDto): string {
  return `${charge.name}, ${formatWholeEuros(charge.amountCents)}, ${charge.charged ? 'payé' : 'prévu'} le ${dayOf(charge)}`
}

/**
 * The subscriptions and fixed charges of a budget line (#999, the owner's
 * « A · Liste dans la carte »): one small row each, ✓ in the category's
 * colour and the amount once charged this month, a clock, the day and the
 * amount, muted, while still to come.
 */
export function FixedChargeList({
  charges,
  color,
  className,
}: {
  charges: readonly BudgetFixedChargeDto[]
  color: string | null
  className?: string
}) {
  if (charges.length === 0) return null
  return (
    <ul
      aria-label="Abonnements et charges fixes"
      data-slot="fixed-charges"
      className={cn('space-y-1', className)}
    >
      {charges.map((charge) => {
        const Icon = charge.charged ? CheckIcon : ClockIcon
        return (
          <li
            key={`${charge.recurringItemId}-${charge.on}`}
            aria-label={chargeLabel(charge)}
            data-charged={charge.charged}
            className={cn(
              'flex items-center gap-2 text-sm',
              !charge.charged && 'text-muted-foreground',
            )}
          >
            <Icon
              aria-hidden="true"
              className="size-3.5 shrink-0"
              style={charge.charged ? { color: color ?? NO_COLOR } : undefined}
            />
            <span aria-hidden="true" className="min-w-0 flex-1 truncate">
              {charge.name}
            </span>
            <span aria-hidden="true" className="shrink-0 tabular-nums">
              {charge.charged
                ? formatWholeEuros(charge.amountCents)
                : `le ${dayOf(charge)} · ${formatWholeEuros(charge.amountCents)}`}
            </span>
          </li>
        )
      })}
    </ul>
  )
}
