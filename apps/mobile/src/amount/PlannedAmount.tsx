import { parseEurosToCents, centsToInput } from '@capi/shared/amounts'
import type { AmountShortcut } from '@capi/shared/amount-shortcut'
import { PLAN_BAR, planBar } from '@capi/shared/figure-bar'
import type { PlanKind } from '@capi/shared/budget-plan'
import { FigureBar, Wrong } from './FigureBar'
import { StepAmount } from './StepAmount'
import { WithShortcut } from './WithShortcut'

/**
 * An amount planned, in its card (#1265, #1691): the big figure between − and
 * +, a bar of what the month already holds of it, and one key when a usual
 * amount is known. The web's `PlannedAmount`.
 */
export function PlannedAmount({
  kind = 'expense',
  doneCents = null,
  color,
  shortcut = null,
  error,
  ...amount
}: {
  kind?: PlanKind
  /** Spent or received so far; null when there is nothing to compare to. */
  doneCents?: number | null
  /** The bar's, the thing's own. */
  color: string
  shortcut?: AmountShortcut | null
  /** « Objectif par mois », for VoiceOver. */
  label: string
  /** As typed. */
  value: string
  stepCents: number
  error: string | null
  autoFocus: boolean
  onChange: (value: string) => void
}) {
  const typed = parseEurosToCents(amount.value) ?? 0
  const bar =
    doneCents === null ? (
      error && <Wrong>{error}</Wrong>
    ) : (
      <FigureBar
        bar={planBar(kind, typed, doneCents)}
        color={color}
        label={PLAN_BAR[kind]}
        error={error}
      />
    )
  return (
    <WithShortcut
      shortcut={shortcut}
      onPress={(cents) => amount.onChange(centsToInput(cents))}
      bar={bar}
    >
      <StepAmount {...amount} error={error ?? undefined} />
    </WithShortcut>
  )
}
