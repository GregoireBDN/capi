import { centsToInput, parseEurosToCents } from '@capi/shared/amounts'
import { stepEuros, stepWords } from '@capi/shared/step-keys'
import { MoneyFigure } from './MoneyFigure'
import type { TypedAmount } from './MoneyFigure'

/**
 * The big figure between − and +, which move it by one step (#1265, #1691):
 * a budget's target, a planned income, an estimate's line. The web's
 * `StepAmount`.
 */
export function StepAmount({
  stepCents,
  minCents = 0,
  ...amount
}: Omit<TypedAmount, 'exact' | 'sign' | 'onTurn' | 'before'> & {
  stepCents: number
  /** Where − stops. */
  minCents?: number
}) {
  const cents = parseEurosToCents(amount.value) ?? 0
  const words = stepWords(stepEuros(stepCents))
  return (
    <MoneyFigure
      {...amount}
      step={{
        less: { label: words.less, off: cents <= minCents },
        more: { label: words.more, off: false },
        onStep: (by) =>
          amount.onChange(
            centsToInput(Math.max(minCents, cents + by * stepCents)),
          ),
      }}
    />
  )
}
