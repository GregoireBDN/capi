import { cn } from '@capi/ui'
import { CheckIcon, ClockIcon } from 'lucide-react'
import type { BudgetFixedChargeDto } from '#/api/types.gen'
import { formatWholeEuros } from '#/lib/money'

/** Colour of a category without one. */
const NO_COLOR = 'var(--muted-foreground)'

/** What a screen reader says for one charge: « Musicly, 8 €, prévu le 20 ». */
function chargeLabel(charge: BudgetFixedChargeDto): string {
  const day = Number(charge.on.slice(8, 10))
  return `${charge.name}, ${formatWholeEuros(charge.amountCents)}, ${charge.charged ? 'payé' : 'prévu'} le ${day === 1 ? '1er' : day}`
}

/**
 * The subscriptions and fixed charges of a budget line (#999, the owner's
 * « A · Dans chaque ligne »): one small label each with its name and
 * amount, ✓ on the category's tint once charged this month, a dotted
 * outline and a clock while still to come. Initials alone were unclear to
 * the owner (2026-12-11): the name is written out.
 */
export function FixedChargeDots({
  charges,
  color,
  className,
}: {
  charges: readonly BudgetFixedChargeDto[]
  color: string | null
  className?: string
}) {
  if (charges.length === 0) return null
  const tint = color ?? NO_COLOR
  return (
    <ul
      aria-label="Abonnements et charges fixes"
      data-slot="fixed-charges"
      className={cn('flex flex-wrap items-center gap-1', className)}
    >
      {charges.map((charge) => {
        const Icon = charge.charged ? CheckIcon : ClockIcon
        return (
          <li
            key={`${charge.recurringItemId}-${charge.on}`}
            aria-label={chargeLabel(charge)}
            title={chargeLabel(charge)}
            data-charged={charge.charged}
            className={cn(
              'flex max-w-full min-w-0 items-center gap-1 rounded-full px-2 py-0.5 text-xs leading-tight',
              charge.charged
                ? 'text-foreground'
                : 'text-muted-foreground border border-dashed',
            )}
            style={
              charge.charged
                ? {
                    backgroundColor: `color-mix(in oklab, ${tint} 16%, transparent)`,
                  }
                : { borderColor: tint }
            }
          >
            <Icon
              aria-hidden="true"
              className="size-3 shrink-0"
              style={{ color: tint }}
            />
            <span aria-hidden="true" className="max-w-[7rem] truncate">
              {charge.name}
            </span>
            <span aria-hidden="true" className="shrink-0 tabular-nums">
              {formatWholeEuros(charge.amountCents)}
            </span>
          </li>
        )
      })}
    </ul>
  )
}
