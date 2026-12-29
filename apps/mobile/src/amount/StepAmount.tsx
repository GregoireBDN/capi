import { centsToInput, parseEurosToCents } from '@capi/shared/amounts'
import { stepEuros, stepWords } from '@capi/shared/step-keys'
import { MoneyFigure } from './MoneyFigure'
import type { TypedAmount } from './MoneyFigure'
import { StepDisc } from '#/ui/StepDisc'

/**
 * The big figure between two keys that move it by one step (#1265, #1691):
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
  const move = (by: number) =>
    amount.onChange(centsToInput(Math.max(minCents, cents + by)))
  return (
    <MoneyFigure
      {...amount}
      ends={[
        <StepDisc
          key="less"
          {...words.less}
          disabled={cents <= minCents}
          onPress={() => move(-stepCents)}
        />,
        <StepDisc key="more" {...words.more} onPress={() => move(stepCents)} />,
      ]}
    />
  )
}
