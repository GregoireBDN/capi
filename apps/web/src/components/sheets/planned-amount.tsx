import { centsToInput, parseEurosToCents } from '@capi/shared/amounts'
import type { AmountShortcut } from '@capi/shared/amount-shortcut'
import type { PlanKind } from '@capi/shared/budget-plan'
import { PLAN_BAR, planBar } from '@capi/shared/figure-bar'
import { BarError, FigureBar, StepAmount } from '#/components/amount'
import { WithShortcut } from './amount-shortcut'

/** The white card of a planned amount under a form's own name and icon. */
export const FIGURE_CARD = 'card-surface rounded-card px-3 pt-3 pb-3'

/**
 * An amount planned, in its card (#1265, #1691): the big figure between − and
 * +, one key when a usual amount is known, then a bar of what the month
 * already holds of it. The app's `PlannedAmount`.
 */
export function PlannedAmount({
  id,
  label,
  kind = 'expense',
  doneCents = null,
  color,
  shortcut = null,
  value,
  onChange,
  stepCents,
  minCents,
  error,
}: {
  id: string
  /** « Objectif par mois », for readers. */
  label: string
  kind?: PlanKind
  /** Spent or received so far; null when there is nothing to compare to. */
  doneCents?: number | null
  /** The bar's, the thing's own. */
  color: string
  shortcut?: AmountShortcut | null
  /** As typed. */
  value: string
  onChange: (value: string) => void
  stepCents: number
  /** Where − stops. */
  minCents?: number
  error: string | null
}) {
  const typed = parseEurosToCents(value) ?? 0
  const bar =
    doneCents === null ? null : (
      <FigureBar
        bar={planBar(kind, typed, doneCents)}
        color={color}
        label={PLAN_BAR[kind]}
      />
    )
  return (
    <WithShortcut
      shortcut={shortcut}
      onPress={(cents) => onChange(centsToInput(cents))}
      bar={error ? <BarError id={id}>{error}</BarError> : bar}
    >
      <StepAmount
        id={id}
        label={label}
        stepCents={stepCents}
        minCents={minCents}
        value={value}
        onChange={onChange}
        error={error}
      />
    </WithShortcut>
  )
}
