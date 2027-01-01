import { welcomeStepBefore } from '@capi/shared/welcome'
import type { WelcomeAccountKind, WelcomeStep } from '@capi/shared/welcome'
import { BalanceStep } from './BalanceStep'
import { CryptoStep } from './CryptoStep'
import { AnotherStep } from './WaysStep'

/**
 * One line of « Tu as » being filled in (#1910): the statement or the amount
 * of an account, where one's cryptos are. « balance » is also the first
 * account's, when it has no kind yet.
 */
export function AddStep({
  step,
  kind,
  onFile,
  onDone,
  onGo,
}: {
  step: WelcomeStep
  kind: WelcomeAccountKind | undefined
  onFile: (file: File) => void
  /** An account was made: « Tu as », read afresh. */
  onDone: () => void
  onGo: (step: WelcomeStep) => void
}) {
  const back = () => onGo(welcomeStepBefore(step, kind) ?? 'ways')
  if (step === 'another' && kind) {
    return (
      <AnotherStep
        kind={kind}
        onFile={onFile}
        onBalance={() => onGo('balance')}
        onBack={back}
      />
    )
  }
  if (step !== 'balance') return null
  if (kind === 'crypto') return <CryptoStep onDone={onDone} onBack={back} />
  return <BalanceStep another={kind} onDone={onDone} onBack={back} />
}
