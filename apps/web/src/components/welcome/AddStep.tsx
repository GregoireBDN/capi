import { holdsTitles } from '@capi/shared/accounts'
import { welcomeStepBefore } from '@capi/shared/welcome'
import type { WelcomeAccountKind, WelcomeStep } from '@capi/shared/welcome'
import { BalanceStep } from './BalanceStep'
import { CoinStep } from './CoinStep'
import { TitlesStep } from './TitlesStep'
import { AnotherStep } from './WaysStep'

/**
 * One line of « Tu as » being filled in (#1910): the statement or the amount
 * of an account, the coin of a crypto one, the titles of a PEA. « balance » is also the first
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
  if (kind === 'crypto') return <CoinStep onDone={onDone} onBack={back} />
  if (holdsTitles(kind))
    return <TitlesStep kind={kind} onDone={onDone} onBack={back} />
  return <BalanceStep another={kind} onDone={onDone} onBack={back} />
}
