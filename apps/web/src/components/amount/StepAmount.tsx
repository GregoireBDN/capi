import {
  centsToInput,
  LARGE_AMOUNT_CENTS,
  parseEurosToCents,
} from '@capi/shared/amounts'
import { stepEuros, stepWords } from '@capi/shared/step-keys'
import { BigAmountField } from './BigAmountField'

/**
 * The big figure between − and +, which move it by one step (#1265, #1691):
 * a budget's target, a planned income, an estimate's line. The app's
 * `StepAmount`.
 */
export function StepAmount({
  id,
  label = 'Montant',
  value,
  onChange,
  stepCents,
  minCents = 0,
  error = null,
}: {
  id: string
  /** The amount's name for readers. */
  label?: string
  /** What is typed, as in `AmountField`. */
  value: string
  onChange: (value: string) => void
  stepCents: number
  /** Where − stops. */
  minCents?: number
  /** It is refused as it is: the card says why. */
  error?: string | null
}) {
  const cents = parseEurosToCents(value) ?? 0
  const words = stepWords(stepEuros(stepCents))
  return (
    <BigAmountField
      id={id}
      label={label}
      value={value}
      onValueChange={onChange}
      maxCents={LARGE_AMOUNT_CENTS}
      error={error}
      step={{
        less: { label: words.less, off: cents <= minCents },
        more: { label: words.more, off: false },
        onStep: (by) =>
          onChange(centsToInput(Math.max(minCents, cents + by * stepCents))),
      }}
    />
  )
}
