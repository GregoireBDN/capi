import { cn } from '@capi/ui'
import type { BudgetFixedChargeDto } from '#/api/types.gen'

/** Colour of a category without one. */
const NO_COLOR = 'var(--muted-foreground)'

/** What a screen reader says for one charge: « Musicly, prévu le 20 ». */
function chargeLabel(charge: BudgetFixedChargeDto): string {
  const day = Number(charge.on.slice(8, 10))
  return `${charge.name}, ${charge.charged ? 'payé' : 'prévu'} le ${day === 1 ? '1er' : day}`
}

/**
 * The subscriptions and fixed charges of a budget line (#999, the owner's
 * « A · Dans chaque ligne »): one small monogram each, filled on the
 * category's colour once charged this month, a dotted ring while still to
 * come. The words (name, day) are for screen readers and the tooltip.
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
      {charges.map((charge) => (
        <li
          key={`${charge.recurringItemId}-${charge.on}`}
          aria-label={chargeLabel(charge)}
          title={chargeLabel(charge)}
          data-charged={charge.charged}
          className={cn(
            'grid size-5 shrink-0 place-items-center rounded-full text-[0.55rem] leading-none font-semibold',
            charge.charged
              ? 'text-white'
              : 'border-[1.5px] border-dashed bg-transparent',
          )}
          style={
            charge.charged
              ? { backgroundColor: tint }
              : { borderColor: tint, color: tint }
          }
        >
          <span aria-hidden="true">
            {charge.name.trim().charAt(0).toUpperCase() || '?'}
          </span>
        </li>
      ))}
    </ul>
  )
}
