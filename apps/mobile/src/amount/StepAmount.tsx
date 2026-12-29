import { centsToInput, parseEurosToCents } from '@capi/shared/amounts'
import { formatWholeEuros } from '@capi/shared/money'
import { Minus, Plus } from 'lucide-react-native'
import { haptic } from '#/lib/haptics'
import { RoundKey } from '#/ui/RoundKey'
import { MoneyFigure } from './MoneyFigure'
import type { TypedAmount } from './MoneyFigure'

/**
 * The big figure between − and + keys that move it by one step (#1265,
 * « A · Grand chiffre »): each month's amount, a budget's target. The web's
 * `AmountStepper`.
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
  const step = formatWholeEuros(stepCents)
  const move = (by: number) => {
    haptic.key()
    amount.onChange(centsToInput(Math.max(minCents, cents + by)))
  }
  return (
    <MoneyFigure
      {...amount}
      ends={[
        <RoundKey
          key="less"
          kind="band"
          label={`Moins ${step}`}
          icon={Minus}
          disabled={cents <= minCents}
          onPress={() => move(-stepCents)}
        />,
        <RoundKey
          key="more"
          kind="band"
          label={`Plus ${step}`}
          icon={Plus}
          onPress={() => move(stepCents)}
        />,
      ]}
    />
  )
}
