import type { BudgetPreparedDto } from '#/api/types.gen'
import { formatWholeEuros } from '#/lib/money'
import { FixedChargeDots } from './FixedChargeDots'

/** Diagonal stripes, as on the budget lines' charges still to come. */
const HATCH =
  'repeating-linear-gradient(135deg, currentColor 0 2px, transparent 2px 5px)'

/** Colour of a category without one. */
const NO_COLOR = 'var(--muted-foreground)'

/**
 * What a prepared target is made of (#999): the month's subscriptions and
 * fixed charges hatched, the average of the rest solid, then the charges'
 * monograms and the current target when there is one.
 */
export function PreparedLine({ item }: { item: BudgetPreparedDto }) {
  const color = item.color ?? NO_COLOR
  const words = [
    item.fixedCents > 0 && `${formatWholeEuros(item.fixedCents)} fixes`,
    // Without fixed charges the amount is the average: nothing to add.
    item.fixedCents > 0 &&
      item.restCents > 0 &&
      `${formatWholeEuros(item.restCents)} en moyenne`,
    item.currentTargetCents !== null &&
      `actuel ${formatWholeEuros(item.currentTargetCents)}`,
  ].filter(Boolean)
  return (
    <div className="space-y-1.5 pl-8">
      <span
        aria-hidden="true"
        data-slot="prepared-bar"
        className="bg-muted flex h-2 overflow-hidden rounded-full"
      >
        {item.fixedCents > 0 && (
          <span
            className="h-full opacity-70"
            style={{ flex: item.fixedCents, color, backgroundImage: HATCH }}
          />
        )}
        {item.restCents > 0 && (
          <span
            className="h-full"
            style={{ flex: item.restCents, backgroundColor: color }}
          />
        )}
      </span>
      <span className="flex items-center gap-2">
        <FixedChargeDots charges={item.charges} color={item.color} />
        <span className="text-muted-foreground ml-auto text-xs tabular-nums">
          {words.join(' · ')}
        </span>
      </span>
    </div>
  )
}
