import type { BudgetPreparedDto } from '#/api/types.gen'
import { formatWholeEuros } from '@capi/shared/money'
import { useModuleOn } from '#/lib/modules'
import { FixedChargeList } from './FixedChargeList'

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
  const subscriptionsOn = useModuleOn('subscriptions')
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
      {/* The subscriptions' monograms, with their module (#982). */}
      {subscriptionsOn && (
        <FixedChargeList charges={item.charges} color={item.color} />
      )}
      {words.length > 0 && (
        <span className="text-muted-foreground block text-right text-xs tabular-nums">
          {words.join(' · ')}
        </span>
      )}
    </div>
  )
}
