import { welcomeStepBefore } from '@capi/shared/welcome'
import type { WelcomeAccountKind, WelcomeStep } from '@capi/shared/welcome'
import { CoinStep } from '#/welcome/CoinStep'
import { AnotherStep, BalanceStep } from '#/welcome/Steps'

/**
 * One line of « Tu as » being filled in (#1910): the statement or the amount
 * of an account, the coin of a crypto one. « balance » is also a
 * checking account's, which has no kind here.
 */
export function AddStep({
  step,
  kind,
  reading,
  onFile,
  onDone,
  onGo,
}: {
  step: WelcomeStep
  kind: WelcomeAccountKind | undefined
  reading: boolean
  onFile: () => void
  /** An account was made: « Tu as », read afresh. */
  onDone: () => void
  onGo: (step: WelcomeStep) => void
}) {
  const back = () => onGo(welcomeStepBefore(step, kind) ?? 'ways')
  if (step === 'another' && kind) {
    return (
      <AnotherStep
        kind={kind}
        reading={reading}
        onFile={onFile}
        onBalance={() => onGo('balance')}
        onBack={back}
      />
    )
  }
  if (step !== 'balance') return null
  if (kind === 'crypto') return <CoinStep onDone={onDone} onBack={back} />
  return <BalanceStep another={kind} onDone={onDone} onBack={back} />
}
